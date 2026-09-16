import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../store/useAuthStore';
import { dispatchSocketService } from '../services/DispatchSocketService';
import { incidentApi } from '../api/incidentApi';

/**
 * Fleet-service opens this 30s window when a driver has been silent for 5
 * minutes while BUSY (see location.cron.ts's hard timeout). Silence past the
 * deadline is treated as a confirmed accident on the backend — this modal
 * only gives the driver a chance to cancel that before it happens. There is
 * no "no, I'm not OK" button: the only useful action here is confirming
 * safety, since the backend already assumes the worst by default.
 */
export function AccidentCheckPrompt() {
  const { driver, driverStatus, token } = useAuthStore();
  const [pending, setPending] = useState<{ incidentId: string; deadline: string } | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    if (!driver?.id || driverStatus === 'OFFLINE') {
      setPending(null);
      return undefined;
    }

    dispatchSocketService.connect(driver.id, token);
    const unsubscribe = dispatchSocketService.onAccidentCheckRequired((payload) => {
      setPending(payload);
    });

    return () => {
      unsubscribe();
    };
  }, [driver?.id, driverStatus, token]);

  useEffect(() => {
    if (!pending?.deadline) {
      setSecondsRemaining(0);
      return undefined;
    }

    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((new Date(pending.deadline).getTime() - Date.now()) / 1000));
      setSecondsRemaining(remaining);
      // Không tự đóng khi hết giờ: backend sẽ tự xác nhận tai nạn và xử lý —
      // để modal mở cho tài xế thấy rõ họ đã lỡ cửa sổ xác nhận, thay vì biến
      // mất im lặng như chưa có chuyện gì.
    };

    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);
    return () => clearInterval(timer);
  }, [pending?.deadline]);

  const handleConfirmSafe = async () => {
    if (!pending || !driver?.id) return;
    setIsConfirming(true);
    try {
      await incidentApi.confirmSafe(pending.incidentId, driver.id);
      setPending(null);
    } catch (error) {
      console.error('Confirm safe error', error);
    } finally {
      setIsConfirming(false);
    }
  };

  if (!pending) return null;

  const timedOut = secondsRemaining === 0;

  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.container}>
          <Ionicons name="warning" size={48} color="#DC2626" style={{ alignSelf: 'center' }} />
          <Text style={styles.title}>BẠN CÓ ĐANG GẶP TAI NẠN KHÔNG?</Text>
          <Text style={styles.text}>
            Hệ thống không nhận được tín hiệu từ bạn trong 5 phút khi đang giao hàng.
          </Text>
          {timedOut ? (
            <Text style={styles.timedOutText}>
              Đã hết thời gian xác nhận. Hệ thống đang ghi nhận sự cố và điều phối lại đơn hàng của bạn.
            </Text>
          ) : (
            <Text style={styles.countdown}>Còn {secondsRemaining}s để xác nhận</Text>
          )}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleConfirmSafe}
            disabled={isConfirming || timedOut}
            style={[styles.confirmButton, timedOut && styles.confirmButtonDisabled]}
          >
            {isConfirming ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.confirmButtonText}>TÔI VẪN AN TOÀN</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    width: '88%',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    gap: 12,
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginTop: 8,
  },
  text: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
  },
  countdown: {
    fontSize: 18,
    color: '#DC2626',
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 4,
  },
  timedOutText: {
    fontSize: 14,
    color: '#DC2626',
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  confirmButton: {
    backgroundColor: '#16A34A',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  confirmButtonDisabled: {
    backgroundColor: '#94A3B8',
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});
