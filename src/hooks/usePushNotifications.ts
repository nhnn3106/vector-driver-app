import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useAuthStore } from '../store/useAuthStore';
import { useNotificationStore } from '../store/useNotificationStore';
import { useWalletStore } from '../store/useWalletStore';
import {
  registerForPushNotificationsAsync,
  subscribeNotificationReceived,
  subscribeNotificationResponse,
} from '../services/pushNotificationService';
import { notificationSocketService } from '../services/NotificationSocketService';

/** Lam moi unread count, va so du vi neu day la thong bao bien dong vi. */
function handleIncomingNotification(
  data: Record<string, unknown> | undefined,
  fetchUnreadCount: () => Promise<void>,
  fetchWallet: (userId: string | number, silent?: boolean) => Promise<void>,
) {
  void fetchUnreadCount();
  if (data?.transactionType) {
    const userId = useAuthStore.getState().driver?.userId || useAuthStore.getState().driver?.id;
    if (!userId) return;
    void fetchWallet(userId, true);
    // payment-service ban su kien tu @PostUpdate, tuc luc flush chu chua commit:
    // lan GET dau tien co the van doc duoc so du cu. Doc lai mot nhip nua de
    // hoat anh +/- cua WalletWidget khong phai cho toi vong poll 20s.
    setTimeout(() => void fetchWallet(userId, true), 1200);
  }
}

/**
 * Dang ky Expo push token khi tai xe dang nhap va dieu huong khi bam vao
 * thong bao. Dong thoi mo mot ket noi socket rieng toi notification-service
 * (NotificationSocketService) vi Expo push KHONG hoat dong trong Expo Go tu
 * SDK 53 (xem pushNotificationService.ts) — thieu no thi vi/thong bao chi con
 * cap nhat qua vong poll 20s cua WalletScreen/WalletWidget khi chay Expo Go.
 */
export function usePushNotifications() {
  const token = useAuthStore((state) => state.token);
  const fetchUnreadCount = useNotificationStore((state) => state.fetchUnreadCount);
  const fetchWallet = useWalletStore((state) => state.fetchWallet);
  const navigation = useNavigation<any>();

  useEffect(() => {
    if (!token) {
      notificationSocketService.disconnect();
      return undefined;
    }

    void registerForPushNotificationsAsync();

    const unsubscribeResponse = subscribeNotificationResponse((data) => {
      if (data?.orderId || data?.manifestId) {
        navigation.navigate('ManifestDetail');
      } else {
        navigation.navigate('Notifications');
      }
    });

    // App dang foreground khi push den: setNotificationHandler da lo hien
    // banner, o day chi can xu ly du lieu (unread count, vi neu bien dong).
    const unsubscribeReceived = subscribeNotificationReceived((data) => {
      handleIncomingNotification(data, fetchUnreadCount, fetchWallet);
    });

    // Kenh du phong hoat dong ca trong Expo Go: chi realtime khi app dang mo,
    // khong thay push luc app o nen/da tat, nhung du de dev/test tren Expo Go.
    notificationSocketService.connect(token);
    const unsubscribeSocket = notificationSocketService.onNotification((notification) => {
      handleIncomingNotification(notification?.data, fetchUnreadCount, fetchWallet);
    });

    return () => {
      unsubscribeResponse();
      unsubscribeReceived();
      unsubscribeSocket();
      notificationSocketService.disconnect();
    };
  }, [token]);
}
