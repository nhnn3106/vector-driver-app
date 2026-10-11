import { Alert, Platform } from 'react-native';
import { AlertButton, showAlert } from '../utils/crossAlert';

/** Alert một nút dùng được cả bản web (xem utils/crossAlert). */
export function notify(title: string, message: string, buttons?: AlertButton[]) {
  showAlert(
    {
      platform: Platform.OS,
      nativeAlert: (t, m, b, options) => Alert.alert(t, m, b, options),
      webAlert: typeof window !== 'undefined' && typeof window.alert === 'function' ? (text) => window.alert(text) : undefined,
    },
    title,
    message,
    buttons,
  );
}
