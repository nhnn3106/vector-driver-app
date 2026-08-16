import React, { useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { useTaskStore } from '../../store/useTaskStore';

export default function TasksScreen() {
  const { tasks, isLoading, fetchTasks } = useTaskStore();
  const router = useRouter();

  useEffect(() => {
    fetchTasks();
  }, []);

  const renderItem = ({ item }: { item: any }) => (
    <TouchableOpacity 
      className="bg-white p-4 rounded-xl shadow-sm mb-3 border-l-4 border-blue-500"
      onPress={() => router.push(`/(tabs)/tasks/${item.id}` as any)}
    >
      <View className="flex-row justify-between items-center mb-2">
        <Text className="font-bold text-gray-800 text-lg">Task #{item.id}</Text>
        <View className={`px-2 py-1 rounded ${item.status === 'DELIVERED' ? 'bg-green-100' : 'bg-yellow-100'}`}>
          <Text className={`text-xs font-bold ${item.status === 'DELIVERED' ? 'text-green-800' : 'text-yellow-800'}`}>
            {item.status}
          </Text>
        </View>
      </View>
      <Text className="text-gray-600 text-sm">Order ID: {item.orderId}</Text>
      {item.manifestId && <Text className="text-gray-500 text-xs mt-1">Manifest: #{item.manifestId}</Text>}
    </TouchableOpacity>
  );

  return (
    <View className="flex-1 bg-gray-100 p-4">
      <FlatList
        data={tasks}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 20 }}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={fetchTasks} />
        }
        ListEmptyComponent={
          !isLoading ? (
            <View className="items-center justify-center py-10">
              <Text className="text-gray-500 text-lg">No tasks assigned yet.</Text>
            </View>
          ) : null
        }
      />
    </View>
  );
}
