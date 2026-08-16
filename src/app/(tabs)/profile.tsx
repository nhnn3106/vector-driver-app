import React from 'react';
import { View, Text, TouchableOpacity, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';

export default function ProfileScreen() {
  const { user, logout } = useAuthStore();
  const { driverStatus } = useTaskStore();
  const router = useRouter();

  const handleLogout = async () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to log out?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Logout', 
          style: 'destructive',
          onPress: async () => {
            await logout();
            router.replace('/(auth)/login');
          } 
        },
      ]
    );
  };

  return (
    <View className="flex-1 bg-gray-100 p-4">
      <View className="bg-white p-6 rounded-2xl shadow-sm mb-6 items-center">
        <View className="w-24 h-24 bg-blue-100 rounded-full items-center justify-center mb-4">
          <Text className="text-3xl font-bold text-blue-600">
            {user?.fullName?.charAt(0) || 'D'}
          </Text>
        </View>
        <Text className="text-2xl font-bold text-gray-800">{user?.fullName}</Text>
        <Text className="text-gray-500 mb-2">{user?.email}</Text>
        <View className={`px-3 py-1 rounded-full ${driverStatus === 'ONLINE' ? 'bg-green-100' : 'bg-gray-200'}`}>
          <Text className={`font-bold ${driverStatus === 'ONLINE' ? 'text-green-700' : 'text-gray-600'}`}>
            {driverStatus}
          </Text>
        </View>
      </View>

      <TouchableOpacity 
        className="bg-red-50 p-4 rounded-xl items-center border border-red-200"
        onPress={handleLogout}
      >
        <Text className="text-red-600 font-bold text-lg">Log Out</Text>
      </TouchableOpacity>
    </View>
  );
}
