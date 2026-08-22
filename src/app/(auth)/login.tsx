import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../store/useAuthStore';
import { api } from '../../lib/api';
import { DriverColors, DriverRadii } from '@/constants/driver-theme';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  
  const router = useRouter();
  const { login } = useAuthStore();

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please enter email and password');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/v1/auth/login', { email, password });
      // Depending on backend response, we extract token and user
      const { token, user } = res.data;
      
      await login(token, user);
      
      router.replace('/(tabs)');
    } catch (error) {
      console.log('Login failed:', error);
      Alert.alert('Error', 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <Text style={styles.title}>Vector Driver</Text>
      
      <View style={styles.field}>
        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          placeholder="driver@example.com"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
      </View>
      
      <View style={styles.passwordField}>
        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          placeholder="********"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
      </View>
      
      <TouchableOpacity
        style={styles.submitButton}
        onPress={handleLogin}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={styles.submitButtonText}>Login</Text>
        )}
      </TouchableOpacity>
      
      <View style={styles.footer}>
        <Text style={styles.footerText}>Don't have an account? </Text>
        <TouchableOpacity onPress={() => router.push('/(auth)/register')}>
          <Text style={styles.link}>Register</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: DriverColors.background },
  title: { marginBottom: 32, color: DriverColors.primary, fontSize: 30, fontWeight: '700', textAlign: 'center' },
  field: { marginBottom: 16 },
  passwordField: { marginBottom: 24 },
  label: { marginBottom: 8, color: DriverColors.body },
  input: { padding: 12, borderWidth: 1, borderColor: DriverColors.border, borderRadius: DriverRadii.small, backgroundColor: DriverColors.surface },
  submitButton: { alignItems: 'center', padding: 16, borderRadius: DriverRadii.small, backgroundColor: DriverColors.primary },
  submitButtonText: { color: DriverColors.background, fontSize: 18, fontWeight: '700' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
  footerText: { color: DriverColors.muted },
  link: { color: DriverColors.primary, fontWeight: '700' },
});
