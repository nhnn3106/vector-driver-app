import React, { useEffect } from 'react';
import { Alert } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { TabIcon } from '../components/motion/TabIcon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '../store/useAuthStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useLocationTracking } from '../hooks/useLocationTracking';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { OrderAlertListener } from '../components/OrderAlertListener';
import { AccidentCheckPrompt } from '../components/AccidentCheckPrompt';
import { RouteChangeBanner } from '../components/RouteChangeBanner';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { ForgotPasswordScreen } from '../screens/auth/ForgotPasswordScreen';
import { VerificationPendingScreen } from '../screens/auth/VerificationPendingScreen';
import { ResubmitDocumentsScreen } from '../screens/auth/ResubmitDocumentsScreen';
import { HomeScreen } from '../screens/home/HomeScreen';
import { DemandScreen } from '../screens/demand/DemandScreen';
import { ManifestDetailScreen } from '../screens/manifest/ManifestDetailScreen';
import { StopDetailScreen } from '../screens/manifest/StopDetailScreen';
import { ProofOfDeliveryScreen } from '../screens/manifest/ProofOfDeliveryScreen';
import { FailedDeliveryScreen } from '../screens/manifest/FailedDeliveryScreen';
import { ReportIncidentScreen } from '../screens/incident/ReportIncidentScreen';
import { HistoryScreen } from '../screens/history/HistoryScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import RouteScreen from '../screens/manifest/RouteScreen';
import { WalletScreen } from '../screens/finance/WalletScreen';
import { WalletDepositScreen } from '../screens/finance/WalletDepositScreen';
import { WithdrawScreen } from '../screens/finance/WithdrawScreen';
import { BankAccountsScreen } from '../screens/finance/BankAccountsScreen';
import { NotificationsScreen } from '../screens/notifications/NotificationsScreen';
import { NotificationDetailScreen } from '../screens/notifications/NotificationDetailScreen';
import { PricingScreen } from '../screens/pricing/PricingScreen';
import { SettingsScreen } from '../screens/settings/SettingsScreen';
import { PhoneVerificationScreen } from '../screens/profile/PhoneVerificationScreen';
import { ChatScreen } from '../screens/chat/ChatScreen';
import { ClaimsScreen } from '../screens/claims/ClaimsScreen';
import { ClaimDetailScreen } from '../screens/claims/ClaimDetailScreen';
import { OutboxCoordinator } from '../outbox/OutboxCoordinator';
import { OutboxSyncLabScreen } from '../screens/dev/OutboxSyncLabScreen';
import { CallManager } from '../call/CallManager';

const SHEET_SCREEN = { animation: 'slide_from_bottom' } as const;

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function HomeTabs() {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        // Đổi tab: nội dung trượt nhẹ sang ngang thay vì bật ra tức thì.
        animation: 'shift',
        tabBarActiveTintColor: '#2563EB',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarStyle: {
          height: 60 + insets.bottom,
          paddingBottom: 8 + insets.bottom,
          paddingTop: 8,
          backgroundColor: '#FFFFFF',
          borderTopColor: '#E2E8F0',
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
        },
        tabBarIcon: ({ focused, color }) => {
          let iconName: keyof typeof Ionicons.glyphMap = 'home';
          if (route.name === 'Home') {
            iconName = focused ? 'home' : 'home-outline';
          } else if (route.name === 'Discovery') {
            iconName = focused ? 'list' : 'list-outline';
          } else if (route.name === 'Demand') {
            iconName = focused ? 'flame' : 'flame-outline';
          } else if (route.name === 'Wallet') {
            iconName = focused ? 'wallet' : 'wallet-outline';
          } else if (route.name === 'History') {
            iconName = focused ? 'time' : 'time-outline';
          } else if (route.name === 'Profile') {
            iconName = focused ? 'person' : 'person-outline';
          }
          return <TabIcon name={iconName} color={color} focused={focused} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: 'Trang chủ' }} />
      <Tab.Screen name="Demand" component={DemandScreen} options={{ tabBarLabel: 'Nhu cầu' }} />
      <Tab.Screen name="Wallet" component={WalletScreen} options={{ tabBarLabel: 'Ví' }} />
      <Tab.Screen name="History" component={HistoryScreen} options={{ tabBarLabel: 'Lịch sử' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: 'Hồ sơ' }} />
    </Tab.Navigator>
  );
}

export function AppNavigator() {
  const token = useAuthStore((state) => state.token);
  const verifyStatus = useAuthStore((state) => state.verifyStatus);
  const forcedLogoutMessage = useAuthStore((state) => state.forcedLogoutMessage);
  const clearForcedLogoutMessage = useAuthStore((state) => state.clearForcedLogoutMessage);
  // Tài xế đã đăng nhập nhưng iam-service chưa duyệt KYC (PENDING/REJECTED,
  // hoặc chưa biết = null) thì chặn ở màn hình chờ xác minh thay vì vào HomeTabs.
  const needsVerification = !!token && verifyStatus !== 'APPROVED';

  // Cài đặt thiết bị (âm thanh, rung, app chỉ đường) — không phụ thuộc đăng nhập.
  useEffect(() => {
    void useSettingsStore.getState().hydrate();
  }, []);

  // Kích hoạt theo dõi vị trí toàn cục khi có token
  useLocationTracking();
  // Đăng ký Expo push token và điều hướng khi bấm vào thông báo
  usePushNotifications();

  // Đã bị đăng xuất do session bị thu hồi (đăng nhập ở thiết bị khác) — token
  // đã null nên navigator ở trên đã tự về Login, chỉ cần báo lý do.
  useEffect(() => {
    if (!forcedLogoutMessage) return;
    Alert.alert('Đã đăng xuất', forcedLogoutMessage, [{ text: 'OK', onPress: clearForcedLogoutMessage }]);
  }, [forcedLogoutMessage, clearForcedLogoutMessage]);

  return (
    <>
    <OutboxCoordinator />
    {/* Màn hình thường trượt từ phải; màn hình là một việc làm xong rồi đóng (báo sự cố,
        nạp / rút tiền) trượt từ dưới lên như một tấm phủ. */}
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      {!token ? (
        <>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        </>
      ) : needsVerification ? (
        <>
          <Stack.Screen name="VerificationPending" component={VerificationPendingScreen} />
          <Stack.Screen name="ResubmitDocuments" component={ResubmitDocumentsScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name="HomeTabs" component={HomeTabs} />
          <Stack.Screen name="ManifestDetail" component={ManifestDetailScreen} />
          <Stack.Screen name="StopDetail" component={StopDetailScreen} />
          <Stack.Screen name="ProofOfDelivery" component={ProofOfDeliveryScreen} />
          <Stack.Screen name="FailedDelivery" component={FailedDeliveryScreen} />
          <Stack.Screen name="ReportIncident" component={ReportIncidentScreen} options={SHEET_SCREEN} />
          <Stack.Screen name="Route" component={RouteScreen} />
          <Stack.Screen name="WalletDeposit" component={WalletDepositScreen} options={SHEET_SCREEN} />
          <Stack.Screen name="Withdraw" component={WithdrawScreen} options={SHEET_SCREEN} />
          <Stack.Screen name="BankAccounts" component={BankAccountsScreen} />
          <Stack.Screen name="Notifications" component={NotificationsScreen} />
          <Stack.Screen name="NotificationDetail" component={NotificationDetailScreen} />
          <Stack.Screen name="Pricing" component={PricingScreen} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="PhoneVerification" component={PhoneVerificationScreen} />
          <Stack.Screen name="Chat" component={ChatScreen} />
          <Stack.Screen name="Claims" component={ClaimsScreen} />
          <Stack.Screen name="ClaimDetail" component={ClaimDetailScreen} />
          {__DEV__ && <Stack.Screen name="OutboxSyncLab" component={OutboxSyncLabScreen} />}
        </>
      )}
    </Stack.Navigator>
    {token && !needsVerification && <OrderAlertListener />}
    {token && !needsVerification && <AccidentCheckPrompt />}
    {token && !needsVerification && <RouteChangeBanner />}
    {token && !needsVerification && <CallManager />}
    </>
  );
}
