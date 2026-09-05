import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import { useAuthStore } from '../store/useAuthStore';
import { useWalletStore, WalletPulse } from '../store/useWalletStore';
import { DriverColors, DriverRadii } from '../constants/driver-theme';

const POLL_INTERVAL_MS = 20_000;
const FLOAT_DURATION_MS = 1400;
/** Biến động cũ hơn mức này (app vừa mở lại, widget vừa mount) thì không báo nữa. */
const PULSE_MAX_AGE_MS = 15_000;

const CREDIT_COLOR = '#059669';
const DEBIT_COLOR = '#DC2626';

function fmtVnd(amount: number) {
  return `${amount.toLocaleString('vi-VN')} đ`;
}

export function WalletWidget() {
  const navigation = useNavigation<any>();
  const driver = useAuthStore((state) => state.driver);
  const wallet = useWalletStore((state) => state.wallet);
  const pulse = useWalletStore((state) => state.pulse);
  const fetchWallet = useWalletStore((state) => state.fetchWallet);
  const clearPulse = useWalletStore((state) => state.clearPulse);
  const userId = driver?.userId || driver?.id;

  const [shown, setShown] = useState<WalletPulse | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const shakeX = useSharedValue(0);
  const pillScale = useSharedValue(1);
  const floatY = useSharedValue(0);
  const floatOpacity = useSharedValue(0);
  const flashOpacity = useSharedValue(0);

  useEffect(() => {
    if (!userId) return;
    fetchWallet(userId, true);
    const intervalId = setInterval(() => fetchWallet(userId, true), POLL_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [userId, fetchWallet]);

  useEffect(() => {
    if (!pulse) return;

    // Dọn khỏi store ngay để lần fetch kế tiếp không phát lại cùng một biến động.
    clearPulse(pulse.id);
    if (Date.now() - pulse.at > PULSE_MAX_AGE_MS) return;

    const { isCredit } = pulse;
    setShown(pulse);

    flashOpacity.value = withSequence(
      withTiming(1, { duration: 120 }),
      withTiming(0, { duration: 520 }),
    );
    pillScale.value = withSequence(
      withTiming(isCredit ? 1.12 : 0.94, { duration: 140 }),
      withTiming(1, { duration: 240, easing: Easing.out(Easing.quad) }),
    );
    shakeX.value = isCredit
      ? 0
      : withSequence(
          withTiming(-6, { duration: 60 }),
          withTiming(6, { duration: 60 }),
          withTiming(-4, { duration: 60 }),
          withTiming(4, { duration: 60 }),
          withTiming(0, { duration: 60 }),
        );

    // Cả hai chiều đều diễn ra trong khoảng ngay dưới viên pill: cộng thì bay
    // lên chạm pill, trừ thì rơi xuống. Bay lên phía trên pill sẽ lọt ra ngoài
    // vùng nội dung của ScrollView và bị cắt mất trên Android.
    floatY.value = isCredit ? 12 : -4;
    floatY.value = withTiming(isCredit ? -4 : 20, {
      duration: FLOAT_DURATION_MS,
      easing: Easing.out(Easing.quad),
    });
    floatOpacity.value = withSequence(
      withTiming(1, { duration: 150 }),
      withDelay(FLOAT_DURATION_MS - 550, withTiming(0, { duration: 400 })),
    );

    // Hẹn giờ giữ ở ref chứ không dọn trong cleanup của effect: `clearPulse`
    // ngay trên đã đẩy effect chạy lại với pulse = null, cleanup sẽ huỷ đúng
    // cái hẹn giờ vừa đặt và dòng chữ +/- không bao giờ được gỡ đi.
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(
      () => setShown((current) => (current?.id === pulse.id ? null : current)),
      FLOAT_DURATION_MS + 200,
    );
  }, [pulse, clearPulse]);

  useEffect(
    () => () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    },
    [],
  );

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }, { scale: pillScale.value }],
  }));
  const flashStyle = useAnimatedStyle(() => ({
    opacity: flashOpacity.value,
  }));
  const floatStyle = useAnimatedStyle(() => ({
    opacity: floatOpacity.value,
    transform: [{ translateY: floatY.value }],
  }));

  if (!userId) return null;

  const balance = wallet?.balance ?? 0;

  return (
    <View style={styles.wrapper}>
      <TouchableOpacity activeOpacity={0.8} onPress={() => navigation.navigate('Wallet')}>
        <Animated.View style={[styles.pill, pillStyle]}>
          <Animated.View
            style={[
              styles.flashOverlay,
              { backgroundColor: shown?.isCredit ? '#10B981' : '#EF4444' },
              flashStyle,
            ]}
            pointerEvents="none"
          />
          <Ionicons name="wallet" size={14} color="#FFFFFF" />
          <Text style={styles.balanceText} numberOfLines={1}>
            {fmtVnd(balance)}
          </Text>
        </Animated.View>
      </TouchableOpacity>

      {shown && (
        <Animated.Text
          style={[
            styles.floatingText,
            { color: shown.isCredit ? CREDIT_COLOR : DEBIT_COLOR },
            floatStyle,
          ]}
          numberOfLines={1}
          pointerEvents="none"
        >
          {shown.isCredit ? '+' : '-'}
          {fmtVnd(shown.amount)}
          {shown.scope === 'DEPOSIT' ? ' ký quỹ' : ''}
        </Animated.Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'flex-end',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: DriverColors.primary,
    borderRadius: DriverRadii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    overflow: 'hidden',
    shadowColor: DriverColors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  balanceText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  flashOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: DriverRadii.pill,
  },
  floatingText: {
    position: 'absolute',
    top: '100%',
    right: 2,
    marginTop: 2,
    fontSize: 12,
    fontWeight: '800',
    zIndex: 20,
    elevation: 8,
  },
});
