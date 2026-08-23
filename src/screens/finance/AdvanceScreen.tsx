import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DriverColors, DriverRadii } from '../../constants/driver-theme';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function AdvanceScreen() {
  const navigation = useNavigation<any>();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={DriverColors.heading} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Ứng tiền cước T+0</Text>
        <View style={styles.placeholder} />
      </View>

      <View style={styles.content}>
        <View style={styles.banner}>
          <View style={styles.bannerHeader}>
            <Ionicons name="flash" size={20} color="#FFF" />
            <Text style={styles.bannerTitle}>Nhận cước ngay lập tức!</Text>
          </View>
          <Text style={styles.bannerDesc}>
            Ứng trước cước phí của các chuyến hàng đã hoàn thành. Phí dịch vụ chỉ 1.5%. Tiền sẽ được cộng trực tiếp vào Số dư ví.
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Chuyến hàng chờ đối soát</Text>
        
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>HOÀN THÀNH</Text>
              </View>
              <Text style={styles.cardTitle}>Chuyến đi HN - HP (Mã: #MF-9281)</Text>
              <Text style={styles.cardSubtitle}>23 thg 8, 2026 • 120km</Text>
            </View>
          </View>
          
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Cước gộp</Text>
            <Text style={styles.rowValue}>1.250.000 đ</Text>
          </View>
          <View style={styles.row}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={styles.rowLabel}>Phí ứng nhanh (1.5%)</Text>
              <Ionicons name="information-circle-outline" size={14} color={DriverColors.muted} />
            </View>
            <Text style={[styles.rowValue, { color: '#EF4444' }]}>-18.750 đ</Text>
          </View>
          <View style={[styles.row, styles.divider]}>
            <Text style={[styles.rowLabel, { fontWeight: 'bold', color: DriverColors.heading }]}>Thực nhận</Text>
            <Text style={styles.finalAmount}>1.231.250 đ</Text>
          </View>
          
          <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.primaryBtnText}>Ứng ngay 1.231.250 đ</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DriverColors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: DriverColors.background,
    borderBottomWidth: 1,
    borderBottomColor: DriverColors.border,
  },
  backBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: DriverColors.heading,
  },
  placeholder: {
    width: 32,
  },
  content: {
    padding: 16,
  },
  banner: {
    backgroundColor: '#F59E0B',
    borderRadius: DriverRadii.large,
    padding: 16,
    marginBottom: 24,
  },
  bannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  bannerTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  bannerDesc: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 13,
    lineHeight: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: DriverColors.heading,
    marginBottom: 12,
  },
  card: {
    backgroundColor: DriverColors.background,
    borderRadius: DriverRadii.large,
    padding: 16,
    borderWidth: 1,
    borderColor: DriverColors.border,
  },
  cardHeader: {
    borderBottomWidth: 1,
    borderBottomColor: DriverColors.border,
    paddingBottom: 12,
    marginBottom: 12,
  },
  badge: {
    backgroundColor: '#EFF6FF',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    marginBottom: 8,
  },
  badgeText: {
    color: '#2563EB',
    fontSize: 10,
    fontWeight: 'bold',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: DriverColors.heading,
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: 12,
    color: DriverColors.muted,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  rowLabel: {
    fontSize: 14,
    color: DriverColors.body,
  },
  rowValue: {
    fontSize: 14,
    fontWeight: '600',
    color: DriverColors.heading,
  },
  divider: {
    borderTopWidth: 1,
    borderTopColor: DriverColors.border,
    paddingTop: 12,
    marginTop: 4,
  },
  finalAmount: {
    fontSize: 18,
    fontWeight: '900',
    color: '#059669',
  },
  primaryBtn: {
    backgroundColor: DriverColors.heading,
    paddingVertical: 14,
    borderRadius: DriverRadii.medium,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
});
