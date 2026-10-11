import { Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import * as Device from 'expo-device';
import type { Subscription } from 'expo-notifications';
import Constants from 'expo-constants';
import { notificationApi } from '../api/notificationApi';
import { useSettingsStore } from '../store/useSettingsStore';

/**
 * Tu SDK 53, chi IMPORT expo-notifications thoi (chua goi ham nao) da throw
 * Error ngay lap tuc tren Android khi chay trong Expo Go (xem
 * warnOfExpoGoPushUsage trong node_modules/expo-notifications/build/
 * DevicePushTokenAutoRegistration.fx.js — mot side-effect file tu dang ky push
 * token listener luc module duoc load). Vi vay KHONG duoc `import` tinh o dau
 * file nhu truoc, ma phai require() lazy va chi khi chac chan khong chay Expo Go.
 */
const isExpoGo = isRunningInExpoGo();

function loadNotifications(): typeof import('expo-notifications') | null {
  if (isExpoGo) return null;
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require('expo-notifications');
}

const Notifications = loadNotifications();

Notifications?.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    // Chỉ áp dụng khi app đang mở; lúc app ở nền thì âm thanh do kênh
    // thông báo của hệ điều hành quyết định.
    shouldPlaySound: useSettingsStore.getState().notificationSound,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

let responseListenerSubscription: Subscription | null = null;
let receivedListenerSubscription: Subscription | null = null;
let lastRegisteredToken: string | null = null;

/** Xin quyen, lay Expo push token va dang ky voi notification-service. */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  // Từ SDK 53, Expo Go không còn hỗ trợ push notification từ xa (chỉ dev build/production
  // build mới có). Cần development build để nhận push.
  if (!Notifications) {
    console.log('Đang chạy trong Expo Go: bỏ qua đăng ký push token (cần development build để nhận push).');
    return null;
  }

  if (!Device.isDevice) {
    console.warn('Push notification chi hoat dong tren thiet bi that.');
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.HIGH,
    });
    // notification-service gửi offer đơn (hạn ~60 giây) vào kênh này: cần mức ưu
    // tiên cao nhất để chuông/rung ngay cả khi máy đang ngủ.
    await Notifications.setNotificationChannelAsync('dispatch-offers', {
      name: 'Đơn mới cần nhận',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 400, 200, 400],
      // Không đặt `sound`: bỏ trống là dùng chuông mặc định của hệ thống. Giá trị
      // 'default' bị expo-notifications hiểu là tên file âm thanh riêng (không tồn tại).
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
  if (!Notifications) {
    return () => {};
  }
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
  if (!Notifications) {
    return () => {};
  }
  receivedListenerSubscription?.remove();
  receivedListenerSubscription = Notifications.addNotificationReceivedListener((notification) => {
    onReceived((notification.request.content.data as Record<string, unknown>) || {});
  });
  return () => {
    receivedListenerSubscription?.remove();
    receivedListenerSubscription = null;
  };
}

/** Trạng thái quyền thông báo cho màn Cài đặt; null = không hỗ trợ (Expo Go / web). */
export async function getNotificationPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined' | null> {
  if (!Notifications || Platform.OS === 'web') return null;
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status as 'granted' | 'denied' | 'undetermined';
  } catch {
    return null;
  }
}
