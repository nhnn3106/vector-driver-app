import React from 'react';
import { View, Text, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';
import { DriverColors, DriverRadii, DriverShadow } from '@/constants/driver-theme';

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
    <SafeAreaView style={styles.screen}>
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {user?.fullName?.charAt(0) || 'D'}
          </Text>
        </View>
        <Text style={styles.fullName}>{user?.fullName}</Text>
        <Text style={styles.email}>{user?.email}</Text>
        <View style={[styles.statusPill, driverStatus === 'ONLINE' ? styles.onlinePill : styles.offlinePill]}>
          <Text style={[styles.statusText, driverStatus === 'ONLINE' ? styles.onlineText : styles.offlineText]}>
            {driverStatus}
          </Text>
        </View>
      </View>

      <TouchableOpacity 
        style={styles.logoutButton}
        onPress={handleLogout}
      >
        <Text style={styles.logoutText}>Log Out</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16, backgroundColor: DriverColors.surface },
  profileCard: { alignItems: 'center', marginBottom: 24, padding: 24, borderRadius: DriverRadii.medium, backgroundColor: DriverColors.background, ...DriverShadow },
  avatar: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center', marginBottom: 16, borderRadius: DriverRadii.pill, backgroundColor: 'rgba(0,86,210,0.1)' },
  avatarText: { color: DriverColors.primary, fontSize: 30, fontWeight: '700' },
  fullName: { color: DriverColors.heading, fontSize: 24, fontWeight: '700' },
  email: { marginBottom: 8, color: DriverColors.body },
  statusPill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: DriverRadii.pill },
  onlinePill: { backgroundColor: 'rgba(0,210,106,0.1)' },
  offlinePill: { backgroundColor: DriverColors.border },
  statusText: { fontWeight: '700' },
  onlineText: { color: DriverColors.success },
  offlineText: { color: DriverColors.muted },
  logoutButton: { alignItems: 'center', padding: 16, borderWidth: 1, borderColor: '#FECACA', borderRadius: DriverRadii.small, backgroundColor: '#FEF2F2' },
  logoutText: { color: '#DC2626', fontSize: 18, fontWeight: '700' },
});
