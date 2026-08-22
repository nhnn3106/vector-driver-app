import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { DriverColors, DriverRadii, DriverShadow } from '@/constants/driver-theme';
import { DeliveryService, OrderFilters, VehicleType } from '../types';

interface OrderFilterSheetProps {
  visible: boolean;
  filters: OrderFilters;
  onClose: () => void;
  onApply: (filters: OrderFilters) => void;
  onReset: () => void;
}

const services: DeliveryService[] = ['Giao hàng', 'Chở khách'];
const vehicles: VehicleType[] = ['Xe máy', 'Xe bán tải', 'Xe tải nhẹ'];

export function OrderFilterSheet({ visible, filters, onClose, onApply, onReset }: OrderFilterSheetProps) {
  const [draft, setDraft] = useState<OrderFilters>(filters);

  useEffect(() => {
    if (visible) {
      setDraft(filters);
    }
  }, [filters, visible]);

  const selectService = (service: DeliveryService) => {
    setDraft((current) => ({
      ...current,
      service: current.service === service ? undefined : service,
    }));
  };

  const selectVehicle = (vehicle: VehicleType) => {
    setDraft((current) => ({
      ...current,
      vehicle: current.vehicle === vehicle ? undefined : vehicle,
    }));
  };

  const apply = () => {
    onApply(draft);
    onClose();
  };

  const reset = () => {
    setDraft({});
    onReset();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng bộ lọc" onPress={onClose} style={styles.backdrop} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Lọc đơn hàng</Text>
              <Text style={styles.subtitle}>Chọn chuyến phù hợp với ca làm việc của bạn.</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={22} color={DriverColors.heading} />
            </Pressable>
          </View>

          <FilterSection title="Loại đơn hàng">
            {services.map((service) => (
              <FilterOption
                key={service}
                label={service}
                selected={draft.service === service}
                onPress={() => selectService(service)}
              />
            ))}
          </FilterSection>

          <FilterSection title="Phương tiện">
            {vehicles.map((vehicle) => (
              <FilterOption
                key={vehicle}
                label={vehicle}
                selected={draft.vehicle === vehicle}
                onPress={() => selectVehicle(vehicle)}
              />
            ))}
          </FilterSection>

          <View style={styles.actions}>
            <Pressable onPress={reset} style={({ pressed }) => [styles.resetButton, pressed && styles.buttonPressed]}>
              <Text style={styles.resetText}>Đặt lại</Text>
            </Pressable>
            <Pressable onPress={apply} style={({ pressed }) => [styles.applyButton, pressed && styles.buttonPressed]}>
              <Text style={styles.applyText}>Áp dụng</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.options}>{children}</View>
    </View>
  );
}

function FilterOption({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && styles.buttonPressed]}
    >
      <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{label}</Text>
      {selected && <Ionicons name="checkmark" size={17} color={DriverColors.primary} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
  },
  sheet: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
    borderTopLeftRadius: DriverRadii.large,
    borderTopRightRadius: DriverRadii.large,
    backgroundColor: DriverColors.background,
    ...DriverShadow,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    marginBottom: 18,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  title: {
    color: DriverColors.heading,
    fontSize: 22,
    fontWeight: '800',
  },
  subtitle: {
    maxWidth: 280,
    marginTop: 5,
    color: DriverColors.body,
    fontSize: 14,
    lineHeight: 20,
  },
  closeButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 38,
    height: 38,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.surface,
  },
  section: {
    marginTop: 24,
  },
  sectionTitle: {
    marginBottom: 10,
    color: DriverColors.heading,
    fontSize: 15,
    fontWeight: '800',
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: DriverColors.border,
    borderRadius: DriverRadii.small,
    backgroundColor: DriverColors.background,
  },
  optionSelected: {
    borderColor: DriverColors.primary,
    backgroundColor: DriverColors.surface,
  },
  optionText: {
    color: DriverColors.body,
    fontSize: 14,
    fontWeight: '700',
  },
  optionTextSelected: {
    marginRight: 5,
    color: DriverColors.primary,
  },
  actions: {
    flexDirection: 'row',
    marginTop: 26,
  },
  resetButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    marginRight: 10,
    borderWidth: 1,
    borderColor: DriverColors.border,
    borderRadius: DriverRadii.small,
  },
  resetText: {
    color: DriverColors.body,
    fontSize: 16,
    fontWeight: '800',
  },
  applyButton: {
    flex: 1.35,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: DriverRadii.small,
    backgroundColor: DriverColors.primary,
  },
  applyText: {
    color: DriverColors.background,
    fontSize: 16,
    fontWeight: '800',
  },
  buttonPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.98 }],
  },
});
