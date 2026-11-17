import React, { useEffect } from 'react';
import { StyleSheet, Text, Vibration, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTaskStore } from '../store/useTaskStore';
import { useSettingsStore } from '../store/useSettingsStore';

const AUTO_DISMISS_MS = 10_000;

/**
 * Báo ngay trên mọi màn hình khi điểm đang đi tới bị đổi (nhận đơn ghép hoặc
 * điều phối lại): rung nhẹ, hiện điểm mới, chạm để đóng, tự ẩn sau 10 giây.
 */
export function RouteChangeBanner() {
  const notice = useTaskStore((state) => state.routeChangeNotice);
  const dismiss = useTaskStore((state) => state.dismissRouteChangeNotice);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!notice) return undefined;
    if (useSettingsStore.getState().vibrateOnRouteChange) {
      Vibration.vibrate([0, 250, 120, 250]);
    }
    const timer = setTimeout(dismiss, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [notice?.at]);

  if (!notice) return null;

  const action = notice.toType === 'PICKUP' ? 'lấy hàng' : notice.toType === 'RETURN' ? 'hoàn hàng' : 'giao hàng';

  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + 68 }]}>
      <PressableScale activeOpacity={0.9} onPress={dismiss} style={styles.banner}>
        <Ionicons name="swap-vertical" size={22} color="#92400E" />
        <View style={styles.body}>
          <Text style={styles.title}>Điểm tiếp theo đã đổi</Text>
          <Text style={styles.text} numberOfLines={2}>
            Đi tới điểm {action} (Trạm #{notice.toSequence})
            {notice.toAddress ? ` — ${notice.toAddress}` : ''}
          </Text>
        </View>
        <Ionicons name="close" size={18} color="#92400E" />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 1000,
    elevation: 20,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  body: { flex: 1 },
  title: { fontSize: 13, fontWeight: '800', color: '#92400E' },
  text: { fontSize: 12, color: '#92400E', marginTop: 2, lineHeight: 17 },
});
