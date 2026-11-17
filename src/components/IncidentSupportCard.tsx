import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';

import { incidentApi } from '../api/incidentApi';
import { isCallBusy, startIncidentCall, useCallStore } from '../call/useCallStore';

const incidentCode = (incidentId: string) => `INC-${incidentId.substring(0, 6)}`;

/**
 * Hiện ở trang chủ khi tài xế đang bị khoá vì sự cố (INCIDENT): cho nhắn tin
 * hoặc gọi quản trị viên về sự cố còn mở gần nhất. Không có sự cố mở (vd. sự cố
 * cũ đã xử lý nhưng trạng thái chưa đọc lại) thì không hiện gì.
 */
export function IncidentSupportCard({ driverId, onOpenChat }: {
  driverId: string;
  onOpenChat: (params: { incidentId: string; incidentCode: string }) => void;
}) {
  const [incidentId, setIncidentId] = useState<string | null>(null);
  const isInCall = useCallStore((store) => isCallBusy(store.state));
  const canCall = useCallStore((store) => !!store.client);

  useEffect(() => {
    let cancelled = false;
    incidentApi
      .getMyOpenIncident(driverId)
      .then((incident) => {
        if (!cancelled) setIncidentId(incident?.id ?? null);
      })
      .catch(() => {
        if (!cancelled) setIncidentId(null);
      });
    return () => {
      cancelled = true;
    };
  }, [driverId]);

  if (!incidentId) return null;
  const code = incidentCode(incidentId);

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Ionicons name="shield-checkmark" size={18} color="#1D4ED8" />
        <Text style={styles.title}>Liên hệ quản trị viên</Text>
        <Text style={styles.code}>{code}</Text>
      </View>
      <Text style={styles.body}>
        Giữ hàng tại chỗ tới khi tài xế mới tới lấy. Cần hỗ trợ thì nhắn hoặc gọi quản trị viên.
      </Text>
      <View style={styles.actions}>
        <PressableScale
          style={[styles.button, styles.chatButton]}
          activeOpacity={0.8}
          onPress={() => onOpenChat({ incidentId, incidentCode: code })}
        >
          <Ionicons name="chatbubbles" size={16} color="#1D4ED8" />
          <Text style={[styles.buttonText, styles.chatButtonText]}>Nhắn tin</Text>
        </PressableScale>
        {canCall && (
          <PressableScale
            style={[styles.button, styles.callButton, isInCall && styles.disabled]}
            activeOpacity={0.8}
            disabled={isInCall}
            onPress={() => startIncidentCall(incidentId, code)}
          >
            <Ionicons name="call" size={16} color="#FFFFFF" />
            <Text style={[styles.buttonText, styles.callButtonText]}>Gọi</Text>
          </PressableScale>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  code: {
    fontSize: 12,
    fontWeight: '700',
    color: '#3B82F6',
  },
  body: {
    fontSize: 12,
    color: '#1E40AF',
    lineHeight: 17,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 10,
  },
  chatButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
  },
  callButton: {
    backgroundColor: '#10B981',
  },
  disabled: {
    opacity: 0.5,
  },
  buttonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  chatButtonText: {
    color: '#1D4ED8',
  },
  callButtonText: {
    color: '#FFFFFF',
  },
});
