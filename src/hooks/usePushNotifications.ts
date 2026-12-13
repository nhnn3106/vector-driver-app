import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useAuthStore } from '../store/useAuthStore';
import { useNotificationStore } from '../store/useNotificationStore';
import { useWalletStore } from '../store/useWalletStore';
import { useTaskStore } from '../store/useTaskStore';
import {
  registerForPushNotificationsAsync,
  subscribeNotificationReceived,
  subscribeNotificationResponse,
} from '../services/pushNotificationService';
import { notificationSocketService } from '../services/NotificationSocketService';

/** Push do notification-service gửi lúc dispatcher tạo offer (chuyến mới hoặc đơn ghép). */
function isDispatchOffer(data: Record<string, unknown> | undefined): boolean {
  return data?.kind === 'MANIFEST' || data?.kind === 'ADDON';
}

/** Nạp lại offer từ server để hộp thoại hiện đúng dù socket không kịp nhận sự kiện. */
function recoverOffers() {
  const driverId = useAuthStore.getState().driver?.id;
  if (driverId) void useTaskStore.getState().recoverPendingOffers(driverId);
}

/** Lam moi unread count, va so du vi neu day la thong bao bien dong vi. */
function handleIncomingNotification(
  data: Record<string, unknown> | undefined,
  fetchUnreadCount: () => Promise<void>,
  fetchWallet: (userId: string | number, silent?: boolean) => Promise<void>,
) {
  void fetchUnreadCount();
  // Admin vừa duyệt/từ chối hồ sơ: nạp lại trạng thái để màn chờ duyệt tự chuyển.
  if (data?.subject === 'DRIVER' && data?.verifyStatus) {
    void useAuthStore.getState().refreshVerifyStatus();
  }
  if (isDispatchOffer(data)) {
    recoverOffers();
  }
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
      if (isDispatchOffer(data)) {
        // Bấm vào push offer: nạp offer rồi về Home — hộp thoại nhận đơn hiện ở
        // trên cùng. Trước đây đi tới ManifestDetail không kèm gì cả.
        recoverOffers();
        navigation.navigate('HomeTabs', { screen: 'Home' });
      } else if (data?.kind === 'PARCEL_CLAIM' && typeof data?.claimId === 'string') {
        // Hồ sơ khiếu nại thiếu kiện: mở chi tiết để xem kết quả / gửi giải trình.
        navigation.navigate('ClaimDetail', { claimId: data.claimId });
      } else if (data?.incidentId) {
        // Quản trị viên nhắn/gọi nhỡ về sự cố: mở hội thoại sự cố để trả lời hoặc gọi lại.
        navigation.navigate('Chat', { incidentId: data.incidentId, incidentCode: data.incidentCode ?? null });
      } else if (data?.kind === 'MISSED_CALL' && data?.orderId) {
        // Push "Cuộc gọi nhỡ": mở khung chat của đơn để thấy nhật ký và gọi lại.
        navigation.navigate('Chat', { orderId: data.orderId, orderCode: data.orderCode ?? null });
      } else if (data?.kind === 'PRICING_CHANGE' && typeof data?.notificationId === 'string') {
        // Push đổi bảng giá: nội dung dài, mở thẳng màn chi tiết để đọc hết.
        navigation.navigate('NotificationDetail', { notificationId: data.notificationId });
      } else if (data?.orderId || data?.manifestId) {
        navigation.navigate('ManifestDetail');
      } else if (typeof data?.notificationId === 'string') {
        navigation.navigate('NotificationDetail', { notificationId: data.notificationId });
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
