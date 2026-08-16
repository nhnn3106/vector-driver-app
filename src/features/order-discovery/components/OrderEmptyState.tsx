import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DriverColors, DriverRadii } from '@/constants/driver-theme';

interface OrderEmptyStateProps {
  onReset: () => void;
}

export function OrderEmptyState({ onReset }: OrderEmptyStateProps) {
  return (
    <View style={styles.container}>
      <View style={styles.illustration}>
        <Ionicons name="map-outline" size={46} color={DriverColors.primary} />
        <View style={styles.marker}>
          <Ionicons name="location" size={16} color={DriverColors.background} />
        </View>
      </View>
      <Text style={styles.title}>Chưa có đơn phù hợp</Text>
      <Text style={styles.description}>Hãy nới bộ lọc hoặc quay lại Trang chủ để xem các đơn đang sẵn sàng.</Text>
      <Pressable onPress={onReset} style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}>
        <Text style={styles.buttonText}>Xóa bộ lọc</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingTop: 78,
  },
  illustration: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    width: 112,
    height: 112,
    marginBottom: 24,
    borderRadius: DriverRadii.large,
    backgroundColor: DriverColors.surface,
  },
  marker: {
    position: 'absolute',
    right: 18,
    top: 18,
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 28,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.success,
  },
  title: {
    color: DriverColors.heading,
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
  },
  description: {
    marginTop: 10,
    color: DriverColors.body,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  button: {
    marginTop: 24,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: DriverRadii.small,
    backgroundColor: DriverColors.primary,
  },
  buttonPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.98 }],
  },
  buttonText: {
    color: DriverColors.background,
    fontSize: 15,
    fontWeight: '800',
  },
});
