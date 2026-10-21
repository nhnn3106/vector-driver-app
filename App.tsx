import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { useAuthStore } from './src/store/useAuthStore';
import { AppNavigator } from './src/navigation/AppNavigator';

// Giữ splash cho tới khi đọc xong phiên đăng nhập đã lưu; nếu để splash tự ẩn
// thì frame đầu tiên có token = null và màn Đăng nhập chớp lên trước Trang chủ.
void SplashScreen.preventAutoHideAsync().catch(() => {});

// Phòng khi khôi phục phiên bị treo (refresh token qua mạng chậm): không giữ
// splash quá lâu, cứ hiện app ra rồi navigator tự chuyển khi có token.
const MAX_SPLASH_MS = 6000;

export default function App() {
  const initializeAuth = useAuthStore((state) => state.initializeAuth);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const [splashTimedOut, setSplashTimedOut] = useState(false);
  const ready = isHydrated || splashTimedOut;

  useEffect(() => {
    initializeAuth();
    const timer = setTimeout(() => setSplashTimedOut(true), MAX_SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar style="dark" />
        <AppNavigator />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
