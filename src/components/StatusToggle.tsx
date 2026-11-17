import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { DriverStatus } from '../types';
import { timing } from '@/constants/motion';

/** Vòng sóng toả ra quanh chấm xanh khi đang trực tuyến — báo "đang nhận đơn" mà không cần đọc chữ. */
function OnlinePulse() {
  const progress = useSharedValue(0);

  useEffect(() => {
    // Mỗi vòng tự đặt lại về 0 rồi mới toả ra: withRepeat không đảo chiều chỉ lặp lại đoạn
    // "từ giá trị hiện tại tới 1", nên thiếu bước này vòng thứ hai trở đi đứng yên.
    progress.value = withRepeat(
      withSequence(withTiming(0, { duration: 0 }), withTiming(1, timing(1600))),
      -1,
      false,
    );
    return () => cancelAnimation(progress);
  }, [progress]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.45 * (1 - progress.value),
    transform: [{ scale: 1 + progress.value * 1.6 }],
  }));

  return <Animated.View pointerEvents="none" style={[styles.dot, styles.dotOnline, styles.pulseRing, ringStyle]} />;
}

interface StatusToggleProps {
  status: DriverStatus;
  onStatusChange: (status: DriverStatus) => void;
}

export const StatusToggle: React.FC<StatusToggleProps> = ({ status, onStatusChange }) => {
  const isOnline = status === 'AVAILABLE';
  // fleet-service rejects any status change while INCIDENT is open (only ops
  // resolving the incident can clear it) — the toggle must not invite a tap
  // that will just fail, right after a driver has had an accident.
  const isLockedByIncident = status === 'INCIDENT';
  // fleet-service đặt BUSY khi tài xế nhận chuyến. App mở lại lấy đúng trạng
  // thái này từ server; trước đây BUSY rơi vào nhánh "không phải AVAILABLE" nên
  // hiện "ĐANG NGHỈ" giữa chuyến, và chạm vào còn gửi AVAILABLE lên server.
  // Trạng thái tự về AVAILABLE khi chuyến kết thúc, tài xế không tự đổi được.
  const isOnTrip = status === 'BUSY';

  if (isOnTrip) {
    return (
      <View style={styles.container}>
        <View style={[styles.button, styles.buttonBusy]}>
          <View style={[styles.dot, styles.dotStatic, styles.dotBusy]} />
          <Text style={[styles.text, styles.textBusy]}>Đang chạy chuyến · tạm ngưng nhận đơn mới</Text>
        </View>
      </View>
    );
  }

  if (isLockedByIncident) {
    return (
      <View style={styles.container}>
        <View style={[styles.button, styles.buttonIncident]}>
          <View style={[styles.dot, styles.dotStatic, styles.dotIncident]} />
          <Text style={[styles.text, styles.textIncident]}>
            Đang xử lý sự cố — liên hệ tổng đài để mở lại
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <PressableScale
        activeOpacity={0.8}
        onPress={() => onStatusChange(isOnline ? 'OFFLINE' : 'AVAILABLE')}
        style={[styles.button, isOnline ? styles.buttonOnline : styles.buttonOffline]}
      >
        <View style={styles.dotWrap}>
          {isOnline && <OnlinePulse />}
          <View style={[styles.dot, isOnline ? styles.dotOnline : styles.dotOffline]} />
        </View>
        <Text style={[styles.text, isOnline ? styles.textOnline : styles.textOffline]}>
          {isOnline ? 'Đang trực tuyến · sẵn sàng nhận đơn' : 'Đang nghỉ · chưa nhận đơn'}
        </Text>
      </PressableScale>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 8,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  buttonOnline: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
  },
  buttonOffline: {
    backgroundColor: '#F3F4F6',
    borderColor: '#D1D5DB',
  },
  buttonBusy: {
    backgroundColor: '#EFF6FF',
    borderColor: '#3B82F6',
  },
  buttonIncident: {
    backgroundColor: '#FEF2F2',
    borderColor: '#EF4444',
  },
  dotWrap: {
    width: 10,
    height: 10,
    marginRight: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dotStatic: {
    marginRight: 8,
  },
  pulseRing: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  dotOnline: {
    backgroundColor: '#10B981',
  },
  dotOffline: {
    backgroundColor: '#9CA3AF',
  },
  dotBusy: {
    backgroundColor: '#3B82F6',
  },
  dotIncident: {
    backgroundColor: '#EF4444',
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
  },
  textOnline: {
    color: '#065F46',
  },
  textOffline: {
    color: '#4B5563',
  },
  textBusy: {
    color: '#1E40AF',
  },
  textIncident: {
    color: '#B91C1C',
  },
});
