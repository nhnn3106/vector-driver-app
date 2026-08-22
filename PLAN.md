# Redesign UI Driver App theo luồng Nhận đơn

## Summary

Thiết kế lại toàn bộ UI hiện có bằng React Native `StyleSheet`, lấy cảm hứng từ luồng nhận đơn Lalamove: trạng thái làm việc, tab đơn, chip lọc, thẻ đơn nổi bật và empty state. Giữ nguyên Expo Router với 3 tab; đổi nhãn hiển thị `Tasks` thành `Nhận đơn`. Không thay API/backend; màn nhận đơn dùng fixture demo. Mẫu tham khảo thể hiện rõ tab “Trên 50 km”, bộ lọc và luồng đơn thay thế. [Nguồn tham khảo](https://www.lalamove.com/vi-vn/newsroom/post/cap-nhat-loc-va-tim-don-tai-xe)

## Key changes

- Giữ palette Vector: `#0056D2`, `#00D26A`, `#FFFFFF`, `#F4F7FA`, `#E2E8F0`, `#0F172A`; không dùng màu cam Lalamove và không thêm Tailwind/dependency mới.
- Làm lại Dashboard, Nhận đơn, chi tiết đơn, Profile và auth theo cùng hệ thống khoảng cách, typography, bo góc và shadow nhẹ; giữ hành vi đăng nhập, trạng thái tài xế và điều hướng hiện tại.
- Xây `src/features/order-discovery/`:
  - `types.ts` định nghĩa `DemoOrder`.
  - `data/demoOrders.ts` cung cấp đơn demo có pickup/dropoff, quãng đường, loại xe, dịch vụ, tiền công, bucket và trạng thái.
  - `components/OrderCard.tsx`, `OrderTabs.tsx`, `OrderFilterSheet.tsx`, `OrderEmptyState.tsx` tách UI dùng lại.
- Màn `tasks.tsx` chỉ điều phối state UI: ba tab `Trang chủ` / `Trên 50 km` / `Khác`; lọc cục bộ theo loại dịch vụ và loại xe; chip filter có thể xóa; modal filter có Apply và Reset.
- Card đơn nhấn mạnh khoảng cách nhận đơn, pickup/dropoff, loại dịch vụ/xe và tiền công; dùng `Pressable` với phản hồi chạm nhẹ. Không sao chép ảnh hoặc nhận diện thương hiệu Lalamove.
- Detail screen đọc fixture theo `id`, hiển thị trạng thái demo và mô phỏng cập nhật trạng thái trong phiên UI; không gọi endpoint task.
- Router vẫn chỉ có Dashboard, Nhận đơn và Profile; không thêm tab Ví/Nhiệm vụ hoặc thay đổi backend/store hiện hữu.

## Test plan

- Kiểm tra tab, filter, xoá chip, reset filter, danh sách rỗng và mở detail từ từng card.
- Kiểm tra layout Android ở màn hẹp: không tràn ngang, text địa chỉ giới hạn dòng, bottom tab không che CTA.
- Kiểm tra Dashboard online/offline và Profile/auth vẫn render đúng với StyleSheet.
- Chạy `npx expo export --platform android`; xác nhận không còn import/config/package NativeWind hoặc Tailwind.
- Không đưa các lỗi TypeScript sẵn có ở component mẫu chưa được dùng vào phạm vi refactor này.

## Assumptions

- Ngôn ngữ UI là tiếng Việt.
- “Chỉ làm giao diện” nghĩa là không thay API, backend, schema hay cấu trúc điều hướng hiện tại.
- Fixture demo là nguồn dữ liệu duy nhất cho luồng Nhận đơn; dữ liệu task thực sẽ được tích hợp sau khi backend có feed theo tài xế, giá và quãng đường.
