import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { PressableScale } from '../../components/motion/PressableScale';
import { CLAIM_SOURCE_LABEL, CLAIM_STATUS_LABEL, DriverClaim, canExplain, claimApi, claimTone } from '../../api/claimApi';

const vnd = (value: number | null | undefined) => `${Number(value ?? 0).toLocaleString('vi-VN')}đ`;

/** Danh sách hồ sơ khiếu nại thiếu/mất kiện có kiện của tài xế. */
export const ClaimsScreen = ({ navigation }: any) => {
  const [claims, setClaims] = useState<DriverClaim[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setClaims(await claimApi.list());
      setError(null);
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Không tải được danh sách khiếu nại.');
      setClaims((current) => current ?? []);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </PressableScale>
        <Text style={styles.headerTitle}>Khiếu nại thiếu kiện</Text>
        <View style={{ width: 30 }} />
      </View>
      {claims === null ? (
        <View style={styles.center}>
          <ActivityIndicator color="#2563EB" />
        </View>
      ) : (
        <FlatList
          data={claims}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
          ListHeaderComponent={error ? <Text style={styles.error}>{error}</Text> : null}
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="shield-checkmark-outline" size={40} color="#94A3B8" />
              <Text style={styles.empty}>Bạn chưa có hồ sơ khiếu nại nào.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const tone = claimTone(item.status);
            return (
              <PressableScale style={styles.card} onPress={() => navigation.navigate('ClaimDetail', { claimId: item.id })}>
                <View style={styles.row}>
                  <Text style={styles.code}>{item.claimCode}</Text>
                  <View style={[styles.badge, { backgroundColor: tone.bg }]}>
                    <Text style={[styles.badgeText, { color: tone.fg }]}>{CLAIM_STATUS_LABEL[item.status]}</Text>
                  </View>
                </View>
                <Text style={styles.meta}>
                  Đơn {item.orderCode} · {CLAIM_SOURCE_LABEL[item.source]}
                </Text>
                <Text style={styles.meta}>
                  {item.units.length} kiện · giá khai {vnd(item.requestedAmount)}
                </Text>
                {canExplain(item) && !item.driverExplanation && (
                  <Text style={styles.cta}>Chưa giải trình · bấm để gửi</Text>
                )}
              </PressableScale>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },
  list: { padding: 16, gap: 12, flexGrow: 1 },
  error: { color: '#B91C1C', fontSize: 13, marginBottom: 8 },
  empty: { color: '#64748B', fontSize: 14 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 4,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  meta: { fontSize: 13, color: '#475569' },
  cta: { marginTop: 4, fontSize: 12, fontWeight: '700', color: '#D97706' },
});
