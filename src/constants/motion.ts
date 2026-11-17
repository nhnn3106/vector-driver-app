import { Easing, ReduceMotion, type WithSpringConfig, type WithTimingConfig } from 'react-native-reanimated';

/**
 * Bộ chuyển động dùng chung của app tài xế (Reanimated — chạy trên UI thread).
 *
 * Quy ước để chuyển động không giẫm lên nhau:
 * - Mỗi thuộc tính của một view chỉ có MỘT chủ. View do Reanimated điều khiển
 *   `transform`/`opacity` thì không đặt thêm `transform`/`opacity` trong StyleSheet
 *   của chính view đó (bọc thêm một View con nếu cần).
 * - Chỉ animate `transform` và `opacity`; không animate width/height/margin.
 * - Nút bấm dùng `PressableScale` thay cho `TouchableOpacity`.
 * - Phần tử mới xuất hiện bọc trong `Reveal` (không dùng `entering` của Reanimated:
 *   bản web của nó làm vỡ bố cục); không tự viết số.
 * - Mọi preset đều `ReduceMotion.System`: máy bật "giảm chuyển động" thì bỏ qua.
 * - Chuyển màn hình do native-stack lo (AppNavigator), không tự animate cả màn hình.
 */

export const Duration = {
  fast: 150,
  base: 220,
  slow: 320,
} as const;

/** Ra nhanh, hãm êm — cho mọi thứ đi vào màn hình. */
export const EaseOut = Easing.bezier(0.22, 1, 0.36, 1);

export const timing = (duration: number = Duration.base): WithTimingConfig => ({
  duration,
  easing: EaseOut,
  reduceMotion: ReduceMotion.System,
});

/** Lò xo cho phản hồi khi nhấn nút. */
export const SpringPress: WithSpringConfig = {
  damping: 20,
  stiffness: 380,
  mass: 0.6,
  reduceMotion: ReduceMotion.System,
};

/** Lò xo cho phần tử trượt giữa hai vị trí (viên chỉ báo tab, icon tab). */
export const SpringSlide: WithSpringConfig = {
  damping: 26,
  stiffness: 320,
  mass: 0.8,
  reduceMotion: ReduceMotion.System,
};

/** Chỉ vài phần tử đầu được xếp trễ; dòng sau đó (cuộn tới mới gắn vào) vào ngay, không chờ. */
const MAX_STAGGER = 6;
const STAGGER_MS = 45;

/** Độ trễ của phần tử thứ `index` khi một nhóm thẻ / dòng danh sách cùng xuất hiện. */
export const staggerDelay = (index = 0) => (index <= MAX_STAGGER ? index * STAGGER_MS : 0);

/** Phần tử mới vào nhích lên từ vị trí thấp hơn bấy nhiêu điểm (xem `Reveal`). */
export const REVEAL_OFFSET = 12;
