export type AlertButton = { text: string; onPress?: () => void };

export type AlertEnv = {
  platform: string;
  /** Alert.alert của React Native — trên react-native-web là hàm rỗng, không hiện gì. */
  nativeAlert: (title: string, message?: string, buttons?: AlertButton[], options?: { cancelable?: boolean }) => void;
  /** window.alert của trình duyệt (chặn tới khi người dùng bấm OK). */
  webAlert?: (message: string) => void;
};

/**
 * Thông báo một nút chạy được cả bản native lẫn bản web. Trên web, `Alert` của
 * React Native không hiện gì nên tài xế gửi báo tai nạn xong không thấy phản
 * hồi và nút "Đã hiểu" (điều hướng về trang chủ) không bao giờ chạy — dùng
 * hộp thoại của trình duyệt rồi tự chạy hành động của nút cuối (nút xác nhận).
 */
export function showAlert(env: AlertEnv, title: string, message: string, buttons?: AlertButton[]) {
  if (env.platform !== 'web') {
    env.nativeAlert(title, message, buttons, buttons?.length ? { cancelable: false } : undefined);
    return;
  }
  env.webAlert?.(`${title}\n\n${message}`);
  const action = buttons?.length ? buttons[buttons.length - 1] : undefined;
  action?.onPress?.();
}
