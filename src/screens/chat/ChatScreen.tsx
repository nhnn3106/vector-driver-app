import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { io, Socket } from 'socket.io-client';

import { chatApi, ChatMessage } from '../../api/chatApi';
import { CONFIG } from '../../constants/config';
import { DriverColors } from '../../constants/driver-theme';
import { useAuthStore } from '../../store/useAuthStore';
import { isCallBusy, startIncidentCall, startOrderCall, useCallStore } from '../../call/useCallStore';

type ConnectionState = 'connecting' | 'joined' | 'error';

function formatDuration(seconds = 0): string {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function callLogLabel(call: NonNullable<ChatMessage['call']>, isMine: boolean, peer: string): string {
  if (call.status === 'COMPLETED') return `${isMine ? 'Cuộc gọi đi' : 'Cuộc gọi đến'} · ${formatDuration(call.durationSec)}`;
  if (call.status === 'REJECTED') return isMine ? `${peer} đã từ chối cuộc gọi` : 'Bạn đã từ chối cuộc gọi';
  return isMine ? `${peer} không nghe máy` : 'Cuộc gọi nhỡ';
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

// Tin do chính mình gửi về lại qua cả ack lẫn 'receive_message' (server phát
// cho cả phòng), nên gộp theo _id để không hiện trùng.
function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(current.map((message) => [message._id, message]));
  incoming.forEach((message) => byId.set(message._id, message));
  return [...byId.values()].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

/**
 * Chat qua chat-service, một trong hai loại hội thoại:
 * - theo đơn (orderId): với doanh nghiệp đặt đơn; chat-service kiểm tra tài xế
 *   có đúng là người đang nhận đơn này không trước khi cho join.
 * - theo sự cố (incidentId): với quản trị viên; doanh nghiệp không thấy, sự cố
 *   xử lý xong thì chỉ còn để đọc lại.
 */
export const ChatScreen = ({ navigation, route }: any) => {
  const { orderId, orderCode, incidentId, incidentCode } = route.params as {
    orderId?: string;
    orderCode?: string | null;
    incidentId?: string;
    incidentCode?: string | null;
  };
  const isIncident = !!incidentId;
  const peer = isIncident ? 'Quản trị viên' : 'Doanh nghiệp';
  const myUserId = useAuthStore((state) => state.driver?.userId);
  const ensureValidAccessToken = useAuthStore((state) => state.ensureValidAccessToken);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [closed, setClosed] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const isInCall = useCallStore((store) => isCallBusy(store.state));
  const canCall = useCallStore((store) => !!store.client);

  const markThreadRead = useCallback(
    () =>
      (isIncident ? chatApi.markIncidentRead(incidentId as string) : chatApi.markRead(orderId as string)).catch(
        () => undefined,
      ),
    [isIncident, incidentId, orderId],
  );

  const loadHistory = useCallback(async () => {
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const result = isIncident
        ? await chatApi.getIncidentMessages(incidentId as string)
        : await chatApi.getMessages(orderId as string);
      setMessages((current) => mergeMessages(current, result.items ?? []));
      if (result.closed) setClosed(true);
      void markThreadRead();
    } catch (error: any) {
      const status = error?.response?.status;
      setHistoryError(
        status === 403
          ? isIncident
            ? 'Bạn không có quyền xem hội thoại của sự cố này.'
            : 'Bạn không còn được nhận đơn này nên không thể nhắn tin.'
          : 'Không tải được tin nhắn. Kéo xuống hoặc thử lại sau.',
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }, [isIncident, incidentId, orderId, markThreadRead]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const threadKey = useMemo(() => (isIncident ? { incidentId } : { orderId }), [isIncident, incidentId, orderId]);

  useEffect(() => {
    let cancelled = false;

    const connect = async () => {
      const token = await ensureValidAccessToken();
      if (cancelled || !token) {
        if (!cancelled) setConnection('error');
        return;
      }

      const socket = io(CONFIG.CHAT_SERVICE_URL, {
        path: CONFIG.CHAT_SOCKET_PATH,
        transports: ['websocket'],
        auth: { token },
        reconnectionAttempts: 5,
      });
      socketRef.current = socket;

      // Phòng socket.io không tồn tại qua reconnect, nên mỗi lần connect lại
      // phải join lại, và tải lại lịch sử để bù tin đến trong lúc mất kết nối.
      socket.on('connect', () => {
        setConnection('connecting');
        socket.emit('join_room', threadKey, (ack: { joined: boolean; closed?: boolean }) => {
          if (cancelled) return;
          setConnection(ack?.joined ? 'joined' : 'error');
          if (ack?.closed && isIncident) setClosed(true);
        });
      });
      socket.io.on('reconnect', () => {
        void loadHistory();
      });
      socket.on('connect_error', () => {
        if (!cancelled) setConnection('error');
      });
      socket.on('receive_message', (message: ChatMessage) => {
        if (isIncident ? message.incidentId !== incidentId : message.orderId !== orderId) return;
        setMessages((current) => mergeMessages(current, [message]));
        if (message.senderId !== myUserId) void markThreadRead();
      });
    };

    void connect();

    return () => {
      cancelled = true;
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, [threadKey, isIncident, incidentId, orderId, myUserId, ensureValidAccessToken, loadHistory, markThreadRead]);

  const handleSend = () => {
    const content = draft.trim();
    const socket = socketRef.current;
    if (!content || !socket || connection !== 'joined' || isSending || closed) return;

    setIsSending(true);
    socket.timeout(10_000).emit(
      'send_message',
      { ...threadKey, content },
      (timeoutError: Error | null, saved: ChatMessage | { error: string }) => {
        setIsSending(false);
        if (!timeoutError && saved && 'error' in saved && saved.error === 'CLOSED') {
          setClosed(true);
          return;
        }
        if (timeoutError || !saved || 'error' in saved) {
          setConnection('error');
          return;
        }
        setDraft('');
        setMessages((current) => mergeMessages(current, [saved]));
      },
    );
  };

  // FlatList inverted để tin mới nhất nằm sát ô nhập và tự bám đáy khi có tin mới.
  const invertedMessages = useMemo(() => [...messages].reverse(), [messages]);

  const renderItem = ({ item }: { item: ChatMessage }) => {
    const isMine = item.senderId === myUserId;
    if (item.kind === 'CALL' && item.call) {
      const isMissed = item.call.status !== 'COMPLETED';
      return (
        <View style={[styles.bubbleRow, isMine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
          <View style={styles.callLog}>
            <View style={[styles.callLogIcon, isMissed ? styles.callLogIconMissed : styles.callLogIconDone]}>
              <Ionicons name={isMissed ? 'call-outline' : 'call'} size={14} color={isMissed ? '#EF4444' : '#059669'} />
            </View>
            <Text style={styles.callLogText}>{callLogLabel(item.call, isMine, peer)}</Text>
            <Text style={styles.bubbleTime}>{formatTime(item.createdAt)}</Text>
          </View>
        </View>
      );
    }
    return (
      <View style={[styles.bubbleRow, isMine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
        <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs]}>
          {!isMine && <Text style={styles.senderLabel}>{senderLabel(item.senderRole)}</Text>}
          <Text style={[styles.bubbleText, isMine && styles.bubbleTextMine]}>{item.content}</Text>
          <Text style={[styles.bubbleTime, isMine && styles.bubbleTimeMine]}>{formatTime(item.createdAt)}</Text>
        </View>
      </View>
    );
  };

  const canSend = !closed && connection === 'joined' && draft.trim().length > 0 && !isSending;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </PressableScale>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>{isIncident ? 'Nhắn quản trị viên' : 'Nhắn tin doanh nghiệp'}</Text>
          {orderCode ? <Text style={styles.headerSubtitle}>Đơn {orderCode}</Text> : null}
          {incidentCode ? <Text style={styles.headerSubtitle}>Sự cố {incidentCode}</Text> : null}
        </View>
        <View style={[styles.statusDot, connection === 'joined' ? styles.statusOnline : styles.statusOffline]} />
        {canCall && !closed && (
          <PressableScale
            onPress={() =>
              isIncident
                ? startIncidentCall(incidentId as string, incidentCode)
                : startOrderCall(orderId as string, orderCode)
            }
            disabled={isInCall}
            style={[styles.callButton, isInCall && styles.sendButtonDisabled]}
            accessibilityLabel={isIncident ? 'Gọi thoại cho quản trị viên' : 'Gọi thoại cho doanh nghiệp'}
          >
            <Ionicons name="call" size={18} color="#FFFFFF" />
          </PressableScale>
        )}
      </View>

      {connection === 'error' && !closed && (
        <View style={styles.banner}>
          <Ionicons name="cloud-offline-outline" size={16} color="#B45309" />
          <Text style={styles.bannerText}>Mất kết nối chat. Tin nhắn chưa gửi được.</Text>
        </View>
      )}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {isLoadingHistory && messages.length === 0 ? (
          <View style={styles.centered}>
            <ActivityIndicator color={DriverColors.primary} />
          </View>
        ) : (
          <FlatList
            data={invertedMessages}
            inverted
            keyExtractor={(item) => item._id}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Ionicons name="chatbubbles-outline" size={40} color="#94A3B8" />
                <Text style={styles.emptyText}>
                  {historyError ??
                    (isIncident
                      ? 'Chưa có tin nhắn. Hãy nhắn quản trị viên để được hỗ trợ xử lý sự cố.'
                      : 'Chưa có tin nhắn. Hãy nhắn cho doanh nghiệp nếu cần hỏi về đơn này.')}
                </Text>
              </View>
            }
          />
        )}

        {closed ? (
          <View style={styles.closedNotice}>
            <Ionicons name="lock-closed-outline" size={14} color="#64748B" />
            <Text style={styles.closedNoticeText}>Sự cố đã xử lý xong — hội thoại chỉ còn để xem lại.</Text>
          </View>
        ) : (
        <View style={styles.composer}>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder="Nhập tin nhắn..."
            placeholderTextColor="#94A3B8"
            multiline
            maxLength={1000}
          />
          <PressableScale
            style={[styles.sendButton, !canSend && styles.sendButtonDisabled]}
            onPress={handleSend}
            disabled={!canSend}
          >
            {isSending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="send" size={18} color="#FFFFFF" />
            )}
          </PressableScale>
        </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

function senderLabel(role: string): string {
  const normalized = role.replace(/^ROLE_/, '');
  if (normalized === 'SUPER_ADMIN' || normalized === 'DISPATCHER') return 'Quản trị viên';
  return 'Doanh nghiệp';
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  closedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#F1F5F9',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  closedNoticeText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  callButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  callLog: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  callLogIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callLogIconDone: {
    backgroundColor: '#ECFDF5',
  },
  callLogIconMissed: {
    backgroundColor: '#FEF2F2',
  },
  callLogText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusOnline: {
    backgroundColor: '#10B981',
  },
  statusOffline: {
    backgroundColor: '#CBD5E1',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  bannerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B45309',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    flexGrow: 1,
    padding: 16,
    gap: 8,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    // FlatList inverted lật cả ListEmptyComponent, lật lại cho đúng chiều.
    transform: [{ scaleY: -1 }],
  },
  emptyText: {
    marginTop: 12,
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
  },
  bubbleRow: {
    flexDirection: 'row',
  },
  bubbleRowMine: {
    justifyContent: 'flex-end',
  },
  bubbleRowTheirs: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  bubbleMine: {
    backgroundColor: DriverColors.primary,
    borderBottomRightRadius: 4,
  },
  bubbleTheirs: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  senderLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 2,
  },
  bubbleText: {
    fontSize: 15,
    color: '#0F172A',
    lineHeight: 20,
  },
  bubbleTextMine: {
    color: '#FFFFFF',
  },
  bubbleTime: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  bubbleTimeMine: {
    color: 'rgba(255,255,255,0.75)',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    fontSize: 15,
    color: '#0F172A',
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: DriverColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.4,
  },
});
