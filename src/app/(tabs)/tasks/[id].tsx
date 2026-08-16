import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTaskStore } from '../../../store/useTaskStore';
import { api } from '../../../lib/api';

export default function TaskDetailsScreen() {
  const { id } = useLocalSearchParams();
  const { updateTaskStatus, isLoading } = useTaskStore();
  const router = useRouter();
  
  const [taskDetail, setTaskDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTaskDetails();
  }, [id]);

  const fetchTaskDetails = async () => {
    try {
      const res = await api.get(`/api/v1/tasks/${id}`);
      setTaskDetail(res.data);
    } catch (error) {
      console.log('Fetch task details failed:', error);
      Alert.alert('Error', 'Could not load task details');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (newStatus: string) => {
    await updateTaskStatus(Number(id), newStatus);
    fetchTaskDetails(); // Refresh details
  };

  if (loading) {
    return (
      <View className="flex-1 justify-center items-center">
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  if (!taskDetail) {
    return (
      <View className="flex-1 justify-center items-center">
        <Text>Task not found.</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-gray-100 p-4">
      <View className="bg-white p-6 rounded-2xl shadow-sm mb-6">
        <Text className="text-2xl font-bold text-gray-800 mb-2">Task #{taskDetail.id}</Text>
        
        <View className="flex-row justify-between mb-4">
          <Text className="text-gray-600">Status</Text>
          <Text className="font-bold text-blue-600">{taskDetail.status}</Text>
        </View>

        <View className="flex-row justify-between mb-2">
          <Text className="text-gray-600">Order ID</Text>
          <Text className="font-bold">{taskDetail.orderId}</Text>
        </View>
        
        {taskDetail.manifestId && (
          <View className="flex-row justify-between mb-2">
            <Text className="text-gray-600">Manifest ID</Text>
            <Text className="font-bold">{taskDetail.manifestId}</Text>
          </View>
        )}
      </View>

      <View className="bg-white p-6 rounded-2xl shadow-sm">
        <Text className="text-lg font-bold text-gray-800 mb-4">Update Status</Text>
        
        <View className="flex-row justify-around">
          <TouchableOpacity 
            className="bg-yellow-500 rounded-xl p-3 flex-1 mr-2 items-center"
            onPress={() => handleUpdateStatus('IN_TRANSIT')}
            disabled={isLoading || taskDetail.status === 'IN_TRANSIT'}
          >
            <Text className="text-white font-bold">Pick Up</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            className="bg-green-600 rounded-xl p-3 flex-1 ml-2 items-center"
            onPress={() => handleUpdateStatus('DELIVERED')}
            disabled={isLoading || taskDetail.status === 'DELIVERED'}
          >
            <Text className="text-white font-bold">Deliver</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
