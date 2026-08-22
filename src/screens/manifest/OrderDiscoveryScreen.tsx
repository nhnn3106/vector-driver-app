import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  Text
} from 'react-native';
import { DriverColors } from '../../constants/driver-theme';
import { DiscoveryTab, DemoOrder } from '../../features/order-discovery/types';
import { OrderTabs } from '../../features/order-discovery/components/OrderTabs';
import { OrderCard } from '../../features/order-discovery/components/OrderCard';
import { OrderEmptyState } from '../../features/order-discovery/components/OrderEmptyState';
import { demoOrders } from '../../features/order-discovery/data/demoOrders';

export const OrderDiscoveryScreen = () => {
  const [activeTab, setActiveTab] = useState<DiscoveryTab>('home');
  const [orders, setOrders] = useState<DemoOrder[]>(demoOrders);

  const filteredOrders = orders.filter((order) => {
    if (activeTab === 'home') {
      return order.distanceToPickupKm <= 50; // Giả sử Trang chủ hiện đơn gần
    } else if (activeTab === 'long-haul') {
      return order.distanceToPickupKm > 50;
    }
    return true; // Khác
  });

  const handleAcceptOrder = (orderId: string) => {
    // In demo mode, just remove the order from the list
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Chợ Đơn</Text>
      </View>
      <OrderTabs activeTab={activeTab} onChange={setActiveTab} />
      
      <View style={styles.container}>
        <FlatList
          data={filteredOrders}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <OrderCard order={item} onPress={() => handleAcceptOrder(item.id)} />
          )}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <OrderEmptyState onReset={() => setActiveTab('home')} />
          }
        />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: DriverColors.background,
  },
  header: {
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: DriverColors.border,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: DriverColors.heading,
  },
  container: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
});
