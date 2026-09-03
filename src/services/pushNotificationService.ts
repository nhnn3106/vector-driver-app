import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { notificationApi } from '../api/notificationApi';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

let responseListenerSubscription: Notifications.Subscription | null = null;
let receivedListenerSubscription: Notifications.Subscription | null = null;
let lastRegisteredToken: string | null = null;

/** Xin quyen, lay Expo push token va dang ky voi notification-service. */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (!Device.isDevice) {
    console.warn('Push notification chi hoat dong tren thiet bi that.');
    return null;
  }

  // Từ SDK 53, Expo Go không còn hỗ trợ push notification từ xa (chỉ dev build/production
  // build mới có). Cố gọi API trong Expo Go sẽ ném lỗi native khó hiểu (vd SERVICE_NOT_AVAILABLE
  // trên Android) dù đã bắt lỗi, nên bỏ qua sớm thay vì thử rồi cảnh báo mỗi lần mở app.
  if (Constants.appOwnership === 'expo') {
    console.log('Đang chạy trong Expo Go: bỏ qua đăng ký push token (cần development build để nhận push).');
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    console.warn('Quyền thông báo bị từ chối.');
    return null;
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) {
    console.warn('Thiếu extra.eas.projectId trong app.json, không thể lấy Expo push token.');
    return null;
  }

  try {
    const { data: expoPushToken } = await Notifications.getExpoPushTokenAsync({ projectId });
    await notificationApi.registerDeviceToken(expoPushToken, Platform.OS);
    lastRegisteredToken = expoPushToken;
    return expoPushToken;
  } catch (error) {
    console.warn('Không thể đăng ký push token:', error);
    return null;
  }
}

/** Goi luc dang xuat de token khong con gan voi tai khoan da roi di. */
export async function unregisterPushNotificationsAsync(): Promise<void> {
  if (!lastRegisteredToken) {
    return;
  }
  try {
    await notificationApi.unregisterDeviceToken(lastRegisteredToken);
  } catch (error) {
    console.warn('Không thể huỷ đăng ký push token:', error);
  } finally {
    lastRegisteredToken = null;
  }
}

/** Goi khi bam vao thong bao push, dieu huong theo payload data. */
export function subscribeNotificationResponse(
  onResponse: (data: Record<string, unknown>) => void,
): () => void {
  responseListenerSubscription?.remove();
  responseListenerSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
    onResponse(response.notification.request.content.data as Record<string, unknown>);
  });
  return () => {
    responseListenerSubscription?.remove();
    responseListenerSubscription = null;
  };
}

/**
 * Goi khi push den luc app dang foreground. Chi de cap nhat store (unread
 * count/list, va vi neu la bien dong so du) ngay lap tuc — hien thi banner da
 * do setNotificationHandler lo.
 */
export function subscribeNotificationReceived(
  onReceived: (data: Record<string, unknown>) => void,
): () => void {
  receivedListenerSubscription?.remove();
  receivedListenerSubscription = Notifications.addNotificationReceivedListener((notification) => {
    onReceived((notification.request.content.data as Record<string, unknown>) || {});
  });
  return () => {
    receivedListenerSubscription?.remove();
    receivedListenerSubscription = null;
  };
}
