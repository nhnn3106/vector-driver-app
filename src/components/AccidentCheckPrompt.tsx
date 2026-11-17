import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, StyleSheet, Text, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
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
  const { driver, driverStatus, token, refreshDriverStatus } = useAuthStore();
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
    // Socket.IO never replays events missed while disconnected (see the
    // comment on DispatchSocketService's own 'connect' handler) — the same
    // reason callers reload pending manifest offers on reconnect. A brief
    // drop is exactly when this driver's accident.check_required push (or
    // the backend's own auto-confirm right after it) can be missed entirely,
    // silently leaving the home screen on the stale green "online" banner
    // with no modal ever shown to trigger the expiry-poll below (OBS-10).
    // Refreshing here catches that up as soon as the socket comes back,
    // independently of whether the modal itself ever appeared.
    const unsubscribeConnected = dispatchSocketService.onConnected(() => {
      refreshDriverStatus();
    });

    return () => {
      unsubscribe();
      unsubscribeConnected();
    };
  }, [driver?.id, driverStatus, token, refreshDriverStatus]);

  useEffect(() => {
    if (!pending?.deadline) {
      setSecondsRemaining(0);
      return undefined;
    }

    const updateRemaining = () => {
      const deadlineMs = new Date(pending.deadline).getTime();
      // A malformed/unparseable deadline (e.g. a backend serialization bug) must
      // read as "already expired", not NaN — NaN would leave secondsRemaining
      // stuck at NaN forever: the countdown text shows "NaN", and since
      // `timedOut = secondsRemaining === 0` is false for NaN, the confirm
      // button would never lock even though the server-side window is gone.
      const remaining = Number.isFinite(deadlineMs)
        ? Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000))
        : 0;
      setSecondsRemaining(remaining);
      // Không tự đóng khi hết giờ: backend sẽ tự xác nhận tai nạn và xử lý —
      // để modal mở cho tài xế thấy rõ họ đã lỡ cửa sổ xác nhận, thay vì biến
      // mất im lặng như chưa có chuyện gì.
    };

    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);
    return () => clearInterval(timer);
  }, [pending?.deadline]);

  // The backend auto-confirms the accident (driver -> INCIDENT, vehicle ->
  // BROKEN) around this same deadline, independently of whatever the driver
  // does with this modal. Without this, the home screen kept showing the
  // green "online" banner until the driver force-closed and reopened the app
  // (initializeAuth is the only other place that re-reads driver.status) — a
  // driver who just backgrounds/foregrounds, or never looks at this modal
  // again, would believe they are still online and eligible for new orders
  // while the backend has already locked them out (OBS-10).
  //
  // Polls every 5s instead of a single one-shot call: fleet-service's own
  // `expireUnansweredAccidentChecks` sweep runs on a 5s fixedDelay, so a
  // refresh fired right as the client-side countdown hits 0 can easily race
  // ahead of the backend and read the still-BUSY status. Stops as soon as the
  // store actually observes INCIDENT (refreshDriverStatus's own guard is a
  // no-op once driverStatus is already INCIDENT).
  useEffect(() => {
    if (secondsRemaining !== 0 || !pending?.incidentId || driverStatus === 'INCIDENT') {
      return undefined;
    }
    refreshDriverStatus();
    const poll = setInterval(refreshDriverStatus, 5000);
    return () => clearInterval(poll);
  }, [secondsRemaining, pending?.incidentId, driverStatus, refreshDriverStatus]);

  const handleConfirmSafe = async () => {
    if (!pending || !driver?.id) return;
    setIsConfirming(true);
    try {
      await incidentApi.confirmSafe(pending.incidentId, driver.id);
      setPending(null);
    } catch (error: any) {
      console.error('Confirm safe error', error);
      // 409 = the backend already auto-confirmed the accident (deadline passed
      // server-side, possibly before the client even noticed — e.g. the NaN
      // countdown bug this modal used to hit). Tapping again cannot help, and
      // silently doing nothing left the driver staring at a dead dialog with
      // no explanation.
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        setPending(null);
        // Same reason as the polling effect above (OBS-10): the tap can land
        // before this driver's own countdown reached 0 (clock skew) but after
        // the backend already auto-confirmed, so the home screen's banner
        // needs the same catch-up refresh here, not just from the poll.
        refreshDriverStatus();
        Alert.alert(
          'Đã hết thời gian xác nhận',
          'Hệ thống đã ghi nhận sự cố và đang điều phối lại đơn hàng của bạn. Vui lòng liên hệ tổng đài nếu bạn vẫn an toàn.'
        );
      } else {
        Alert.alert('Không thể xác nhận', 'Vui lòng kiểm tra kết nối mạng và thử lại.');
      }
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
          <PressableScale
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
          </PressableScale>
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
