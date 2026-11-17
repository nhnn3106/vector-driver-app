import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import { io } from 'socket.io-client';

import { CONFIG } from '../constants/config';
import { useAuthStore } from '../store/useAuthStore';
import { CallClient, CallState } from './callClient';
import { createCallMedia } from './callMedia';
import { IDLE_CALL_STATE, useCallStore } from './useCallStore';

/**
 * Giữ một socket chat-service suốt phiên đăng nhập để đổ chuông khi doanh
 * nghiệp (theo đơn) hoặc quản trị viên (theo sự cố) gọi tới ở bất kỳ màn hình
 * nào, và hiện màn hình cuộc gọi toàn màn.
 * App ở nền/đã tắt thì không đổ chuông được (không có VoIP push) — chat-service
 * gửi push "Cuộc gọi nhỡ" thay thế.
 */
export function CallManager() {
  const isLoggedIn = useAuthStore((state) => !!state.token);

  useEffect(() => {
    if (!isLoggedIn) return undefined;

    const socket = io(CONFIG.CHAT_SERVICE_URL, {
      path: CONFIG.CHAT_SOCKET_PATH,
      transports: ['websocket'],
      // Mỗi lần (re)connect lấy token còn hạn, không giữ token cũ đã hết hạn.
      auth: (callback) => {
        void useAuthStore
          .getState()
          .ensureValidAccessToken()
          .then((token) => callback({ token }));
      },
    });
    const client = new CallClient(socket, createCallMedia());
    const unsubscribe = client.subscribe(() => useCallStore.setState({ state: client.getState() }));
    useCallStore.setState({ client, state: client.getState() });

    return () => {
      unsubscribe();
      client.dispose();
      socket.disconnect();
      useCallStore.setState({ client: null, state: IDLE_CALL_STATE });
    };
  }, [isLoggedIn]);

  const client = useCallStore((store) => store.client);
  const state = useCallStore((store) => store.state);
  if (!client || state.phase === 'idle') return null;

  return (
    <Modal visible animationType="fade" onRequestClose={() => undefined}>
      <CallScreen client={client} state={state} />
    </Modal>
  );
}

function useElapsed(connectedAt: number | null): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!connectedAt) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [connectedAt]);
  if (!connectedAt) return null;
  const seconds = Math.max(0, Math.floor((now - connectedAt) / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function CallScreen({ client, state }: { client: CallClient; state: CallState }) {
  const elapsed = useElapsed(state.connectedAt);
  // Cuộc gọi theo sự cố thì bên kia luôn là quản trị viên.
  const isAdminCall = !!state.incidentId;

  let status: string;
  switch (state.phase) {
    case 'incoming':
      status = 'Đang gọi cho bạn...';
      break;
    case 'outgoing':
      status = state.callId ? 'Đang đổ chuông...' : 'Đang gọi...';
      break;
    case 'connecting':
      status = 'Đang kết nối âm thanh...';
      break;
    case 'active':
      status = elapsed ?? '00:00';
      break;
    default:
      status = state.endMessage ?? 'Cuộc gọi đã kết thúc.';
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Ionicons name={isAdminCall ? 'shield-checkmark' : 'business'} size={44} color="#FFFFFF" />
        </View>
        <Text style={styles.partyLabel}>{isAdminCall ? 'Hỗ trợ sự cố' : 'Doanh nghiệp'}</Text>
        <Text style={styles.peerName} numberOfLines={2}>
          {isAdminCall ? 'Quản trị viên' : state.peerName || 'Chủ đơn hàng'}
        </Text>
        {state.orderCode ? <Text style={styles.orderCode}>Đơn {state.orderCode}</Text> : null}
        {state.incidentCode ? <Text style={styles.orderCode}>Sự cố {state.incidentCode}</Text> : null}
        <Text style={[styles.status, state.phase === 'ended' && styles.statusEnded]}>{status}</Text>
      </View>

      {state.phase === 'incoming' ? (
        <View style={styles.actions}>
          <CallButton icon="close" label="Từ chối" color="#EF4444" onPress={() => client.reject()} />
          <CallButton icon="call" label="Nghe máy" color="#10B981" onPress={() => void client.accept()} />
        </View>
      ) : state.phase === 'ended' ? (
        <View style={styles.actions} />
      ) : (
        <View style={styles.actions}>
          {(state.phase === 'connecting' || state.phase === 'active') && (
            <CallButton
              icon={state.muted ? 'mic-off' : 'mic'}
              label={state.muted ? 'Bật micro' : 'Tắt micro'}
              color={state.muted ? '#FFFFFF' : 'rgba(255,255,255,0.15)'}
              iconColor={state.muted ? '#0F172A' : '#FFFFFF'}
              onPress={() => client.toggleMute()}
            />
          )}
          <CallButton icon="call" label="Kết thúc" color="#EF4444" rotateIcon onPress={() => client.hangup()} />
          {client.canToggleSpeaker() && (
            <CallButton
              icon={state.speakerOn ? 'volume-high' : 'volume-low'}
              label={state.speakerOn ? 'Loa ngoài' : 'Loa trong'}
              color={state.speakerOn ? '#FFFFFF' : 'rgba(255,255,255,0.15)'}
              iconColor={state.speakerOn ? '#0F172A' : '#FFFFFF'}
              onPress={() => client.toggleSpeaker()}
            />
          )}
        </View>
      )}
    </View>
  );
}

function CallButton({
  icon,
  label,
  color,
  iconColor = '#FFFFFF',
  rotateIcon,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  color: string;
  iconColor?: string;
  rotateIcon?: boolean;
  onPress: () => void;
}) {
  return (
    <View style={styles.buttonWrap}>
      <PressableScale
        style={[styles.button, { backgroundColor: color }]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Ionicons name={icon} size={30} color={iconColor} style={rotateIcon ? styles.hangupIcon : undefined} />
      </PressableScale>
      <Text style={styles.buttonLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1F3A',
    justifyContent: 'space-between',
    paddingTop: 96,
    paddingBottom: 72,
    paddingHorizontal: 24,
  },
  header: {
    alignItems: 'center',
  },
  avatar: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  partyLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.6)',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  peerName: {
    marginTop: 6,
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  orderCode: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.7)',
  },
  status: {
    marginTop: 16,
    fontSize: 16,
    fontWeight: '700',
    color: '#6EE7B7',
    textAlign: 'center',
  },
  statusEnded: {
    color: '#FCA5A5',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'flex-start',
    minHeight: 100,
  },
  buttonWrap: {
    alignItems: 'center',
    width: 96,
  },
  button: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hangupIcon: {
    transform: [{ rotate: '135deg' }],
  },
  buttonLabel: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.8)',
  },
});
