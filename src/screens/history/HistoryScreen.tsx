import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTaskStore } from '../../store/useTaskStore';
import { useAuthStore } from '../../store/useAuthStore';
import { Manifest } from '../../types';

export const HistoryScreen = ({ navigation }: any) => {
  const driver = useAuthStore((state) => state.driver);
  const { manifests, isLoading, fetchDriverManifests } = useTaskStore();

  useEffect(() => {
    fetchDriverManifests(driver?.id);
  }, [driver]);

  const renderManifestItem = ({ item }: { item: Manifest }) => {
    const isDone = item.status === 'COMPLETED';
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => navigation.navigate('ManifestDetail', { manifestId: item.id })}
        style={styles.card}
      >
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.codeText}>{item.manifestCode}</Text>
            <Text style={styles.dateText}>
              {item.createdAt ? new Date(item.createdAt).toLocaleDateString('vi-VN') : 'Hôm nay'}
            </Text>
          </View>
          <View style={[styles.badge, isDone ? styles.badgeDone : styles.badgeProgress]}>
            <Text style={[styles.badgeText, isDone ? styles.badgeTextDone : styles.badgeTextProgress]}>
              {item.status}
            </Text>
          </View>
        </View>

        <View style={styles.metricsRow}>
          <View style={styles.metric}>
            <Text style={styles.metricLabel}>Đơn hàng</Text>
            <Text style={styles.metricValue}>{item.totalOrders} đơn</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricLabel}>Quãng đường</Text>
            <Text style={styles.metricValue}>{item.totalDistanceKm?.toFixed(1) || 0} km</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricLabel}>Khối lượng</Text>
            <Text style={styles.metricValue}>{item.totalWeight?.toFixed(1) || 0} kg</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Lịch Sử Chuyến Hàng</Text>
      </View>

      <FlatList
        data={manifests}
        keyExtractor={(item) => item.id}
        renderItem={renderManifestItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={() => fetchDriverManifests(driver?.id)} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="document-text-outline" size={48} color="#94A3B8" />
            <Text style={styles.emptyText}>Chưa có lịch sử chuyến hàng nào.</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  list: {
    padding: 16,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 10,
  },
  codeText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  dateText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeDone: {
    backgroundColor: '#D1FAE5',
  },
  badgeProgress: {
    backgroundColor: '#DBEAFE',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  badgeTextDone: {
    color: '#065F46',
  },
  badgeTextProgress: {
    color: '#1E40AF',
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 10,
  },
  metric: {
    alignItems: 'center',
    flex: 1,
  },
  metricLabel: {
    fontSize: 10,
    color: '#94A3B8',
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginTop: 2,
  },
  empty: {
    padding: 48,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: '#94A3B8',
  },
});
