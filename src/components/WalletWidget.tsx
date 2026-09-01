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
import { useWalletStore } from '../store/useWalletStore';
import { DriverColors, DriverRadii } from '../constants/driver-theme';

const POLL_INTERVAL_MS = 20_000;

function fmtVnd(amount: number) {
  return `${amount.toLocaleString('vi-VN')} đ`;
}

export function WalletWidget() {
  const navigation = useNavigation<any>();
  const driver = useAuthStore((state) => state.driver);
  const { wallet, fetchWallet } = useWalletStore();
  const userId = driver?.userId || driver?.id;

  const prevBalanceRef = useRef<number | null>(null);
  const [deductAmount, setDeductAmount] = useState<number | null>(null);

  const shakeX = useSharedValue(0);
  const floatY = useSharedValue(0);
  const floatOpacity = useSharedValue(0);
  const flashOpacity = useSharedValue(0);

  useEffect(() => {
    if (!userId) return;
    fetchWallet(userId, true);
    const intervalId = setInterval(() => fetchWallet(userId, true), POLL_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [userId]);

  useEffect(() => {
    if (!wallet) return;
    const prev = prevBalanceRef.current;
    if (prev != null && wallet.balance < prev) {
      const amount = prev - wallet.balance;
      setDeductAmount(amount);

      shakeX.value = withSequence(
        withTiming(-6, { duration: 60 }),
        withTiming(6, { duration: 60 }),
        withTiming(-4, { duration: 60 }),
        withTiming(4, { duration: 60 }),
        withTiming(0, { duration: 60 }),
      );
      flashOpacity.value = withSequence(withTiming(1, { duration: 120 }), withTiming(0, { duration: 500 }));
      floatY.value = 0;
      floatY.value = withTiming(-26, { duration: 1200, easing: Easing.out(Easing.quad) });
      floatOpacity.value = withSequence(
        withTiming(1, { duration: 150 }),
        withDelay(650, withTiming(0, { duration: 400 })),
      );
    }
    prevBalanceRef.current = wallet.balance;
  }, [wallet]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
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
      {deductAmount != null && (
        <Animated.Text style={[styles.floatingText, floatStyle]} pointerEvents="none">
          -{fmtVnd(deductAmount)}
        </Animated.Text>
      )}

      <TouchableOpacity activeOpacity={0.8} onPress={() => navigation.navigate('Wallet')}>
        <Animated.View style={[styles.pill, pillStyle]}>
          <Ionicons name="wallet" size={14} color="#FFFFFF" />
          <Text style={styles.balanceText} numberOfLines={1}>
            {fmtVnd(balance)}
          </Text>
          <Animated.View style={[styles.flashOverlay, flashStyle]} pointerEvents="none" />
        </Animated.View>
      </TouchableOpacity>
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
    backgroundColor: '#FEE2E2',
    borderRadius: DriverRadii.pill,
  },
  floatingText: {
    position: 'absolute',
    top: -6,
    right: 4,
    fontSize: 12,
    fontWeight: '800',
    color: '#DC2626',
    zIndex: 10,
  },
});
