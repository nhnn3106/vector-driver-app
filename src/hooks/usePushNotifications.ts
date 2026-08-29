import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useAuthStore } from '../store/useAuthStore';
import { useNotificationStore } from '../store/useNotificationStore';
import {
  registerForPushNotificationsAsync,
  subscribeNotificationReceived,
  subscribeNotificationResponse,
} from '../services/pushNotificationService';

/** Dang ky Expo push token khi tai xe dang nhap va dieu huong khi bam vao thong bao. */
export function usePushNotifications() {
  const token = useAuthStore((state) => state.token);
  const fetchUnreadCount = useNotificationStore((state) => state.fetchUnreadCount);
  const navigation = useNavigation<any>();

  useEffect(() => {
    if (!token) return;

    void registerForPushNotificationsAsync();

    const unsubscribeResponse = subscribeNotificationResponse((data) => {
      if (data?.orderId || data?.manifestId) {
        navigation.navigate('ManifestDetail');
      } else {
        navigation.navigate('Notifications');
      }
    });

    // App dang foreground khi push den: setNotificationHandler da lo hien
    // banner, o day chi can lam moi unread count ngay, khong phai doi tai
    // lai man hinh Profile.
    const unsubscribeReceived = subscribeNotificationReceived(() => {
      void fetchUnreadCount();
    });

    return () => {
      unsubscribeResponse();
      unsubscribeReceived();
    };
  }, [token]);
}
