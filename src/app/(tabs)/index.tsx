import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';
import { MetricCard } from '../../components/MetricCard';

export default function DashboardScreen() {
  const { user } = useAuthStore();
  const { 
    driverStatus, 
    toggleDriverStatus, 
    activeTask, 
    fetchTasks, 
    isLoading 
  } = useTaskStore();
  
  const router = useRouter();

  // Basic mock metrics
  const mockMetrics = {
    earnings: '$145.50',
    deliveries: '8',
    rating: '4.9',
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  const handleToggleStatus = () => {
    if (user) {
      const newStatus = driverStatus === 'ONLINE' ? 'OFFLINE' : 'ONLINE';
      toggleDriverStatus(user.id, newStatus);
    }
  };

  const isOnline = driverStatus === 'ONLINE';

  return (
    <View className="flex-1 bg-background-surface relative">
      {/* Background Pattern / Gradient Fallback */}
      <View className="absolute inset-0 bg-[#e2e8f0]">
        <View className="absolute inset-0 opacity-20">
           {/* Mock Map Image or Pattern Grid */}
           <View className="w-full h-full flex-row flex-wrap">
              {Array.from({ length: 40 }).map((_, i) => (
                <View key={i} className="w-1/4 h-32 border border-white/40" />
              ))}
           </View>
        </View>
        
        {/* Dark overlay when offline */}
        {!isOnline && (
          <View className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
        )}
      </View>

      {/* Top Header Overlay */}
      <View className="absolute top-0 left-0 right-0 pt-14 pb-6 px-4 bg-gradient-to-b from-black/60 to-transparent">
        <View className="flex-row justify-between items-center mb-6">
          <View className="flex-row items-center space-x-3">
            <View className="w-12 h-12 bg-white rounded-full items-center justify-center shadow-lg border-2 border-border">
              <Text className="text-xl font-bold text-primary-blue">
                {user?.fullName?.charAt(0) || 'D'}
              </Text>
            </View>
            <View>
              <Text className="text-white text-sm opacity-90 drop-shadow-md">Good morning,</Text>
              <Text className="text-xl font-bold text-white drop-shadow-lg">{user?.fullName || 'Driver'}</Text>
            </View>
          </View>
          <TouchableOpacity className="w-10 h-10 bg-white/20 rounded-full items-center justify-center backdrop-blur-md">
            <Ionicons name="notifications-outline" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Quick Metrics */}
        <View className="flex-row justify-between">
          <MetricCard title="Earnings" value={mockMetrics.earnings} iconName="cash-outline" iconColor="#00D26A" />
          <MetricCard title="Completed" value={mockMetrics.deliveries} iconName="cube-outline" />
          <MetricCard title="Rating" value={mockMetrics.rating} iconName="star-outline" iconColor="#F59E0B" />
        </View>
      </View>

      {/* Bottom Floating Action Area */}
      <View className="absolute bottom-6 left-4 right-4">
        
        {/* Active Task Card */}
        {activeTask && isOnline && (
          <View className="bg-background-main rounded-3xl p-5 mb-4 shadow-xl border border-border">
            <View className="flex-row justify-between items-start mb-4">
              <View>
                <Text className="text-text-muted text-xs font-bold uppercase tracking-wider mb-1">Current Assignment</Text>
                <Text className="text-text-heading font-bold text-xl">Order #{activeTask.orderId}</Text>
              </View>
              <View className="bg-primary-blue/10 px-3 py-1.5 rounded-full">
                <Text className="text-primary-blue font-bold text-xs">{activeTask.status}</Text>
              </View>
            </View>

            <View className="flex-row items-center mb-4">
              <View className="items-center mr-3">
                <View className="w-3 h-3 rounded-full bg-primary-blue" />
                <View className="w-0.5 h-6 bg-border my-1" />
                <View className="w-3 h-3 rounded-full bg-primary-green" />
              </View>
              <View className="flex-1">
                <Text className="text-text-heading text-sm font-medium mb-3" numberOfLines={1}>Warehouse (Pickup)</Text>
                <Text className="text-text-heading text-sm font-medium mt-1" numberOfLines={1}>Customer Address (Dropoff)</Text>
              </View>
            </View>

            <TouchableOpacity 
              className="bg-text-heading py-4 rounded-xl items-center flex-row justify-center space-x-2"
              onPress={() => router.push(`/(tabs)/tasks/${activeTask.id}` as any)}
            >
              <Text className="text-white font-bold text-base">View Details</Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}

        {/* Big Status Toggle Button */}
        <TouchableOpacity
          className={`py-5 rounded-full shadow-lg items-center flex-row justify-center space-x-3 transition-all duration-300 ${
            isOnline ? 'bg-primary-green' : 'bg-text-heading'
          }`}
          onPress={handleToggleStatus}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name={isOnline ? 'power' : 'power-outline'} size={24} color="#FFFFFF" />
              <Text className="text-white font-bold text-xl tracking-wide">
                {isOnline ? 'GO OFFLINE' : 'GO ONLINE'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}
