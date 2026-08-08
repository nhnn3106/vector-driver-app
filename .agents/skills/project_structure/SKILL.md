---
name: "Configure Project Structure"
description: "Sắp xếp, tổ chức và duy trì cấu trúc thư mục chuẩn cho dự án React Native (Expo) Vector Driver App"
---

# Hướng dẫn cấu trúc dự án React Native (Vector Driver App)

Skill này sẽ được sử dụng để tự động hóa hoặc hướng dẫn việc tạo mới các file, component và các module trong dự án để đảm bảo một kiến trúc đồng nhất.

## 1. Cấu trúc thư mục tiêu chuẩn
- `src/app/`: (Nếu dùng Expo Router) Chứa các màn hình (screens) và navigation dựa trên file-based routing.
- `src/features/`: Chứa các tính năng chính của ứng dụng, mỗi tính năng gom nhóm các components, hooks, api, và utils riêng biệt (Feature-Based Architecture).
- `src/components/`: Chứa các UI Components dùng chung (Button, Card, Modal,...).
  - `src/components/ui/`: Các component độc lập, stateless (nhỏ, dùng lại nhiều).
  - `src/components/layout/`: Các component bố cục (ví dụ: Container, ScreenWrapper).
- `src/hooks/`: Chứa các custom hooks React dùng chung ở cấp độ toàn cục.
- `src/store/`: Chứa các store toàn cục sử dụng Zustand.
- `src/config/`: Chứa các cấu hình toàn cục (như API Client, TanStack Query client, các key lưu trữ).
- `src/constants/`: Chứa các hằng số cấu hình, colors, theme, font sizes, API endpoints.
- `src/utils/`: Chứa các hàm helpers/logic dùng chung (ví dụ: format date, currency).
- `src/types/`: Chứa định nghĩa các Type, Interface của TypeScript.
- `assets/`: Chứa hình ảnh, font chữ tĩnh của dự án Expo.

## 2. Quy tắc đặt tên (Naming Conventions)
- **Màn hình (Screens)**: Viết hoa chữ cái đầu (PascalCase), hậu tố `Screen` hoặc dùng cơ chế route của Expo Router.
- **Component**: Viết hoa chữ cái đầu (PascalCase), ví dụ: `CustomButton.tsx`.
- **Tên file Hook**: Bắt đầu bằng `use`, camelCase, ví dụ: `useLocation.ts`.
- **Tên file logic**: camelCase, ví dụ: `formatDistance.ts`.
- **API Services / Queries**: Theo quy chuẩn camelCase, ví dụ: `useGetDriverProfile.ts` hoặc `authService.ts`.

## 3. Quy trình tạo mới một Component/Tính năng
1. Xác định component/logic là dùng chung hay thuộc một tính năng cụ thể.
2. Nếu là Component dùng chung: Tạo trong `src/components/...` với 1 file `.tsx`.
3. Nếu thuộc về một tính năng (ví dụ `orders`, `profile`): Tạo bên trong thư mục tương ứng trong `src/features/[feature_name]/components/`.
4. Nếu là logic gọi API: Định nghĩa bằng TanStack Query bên trong `src/features/[feature_name]/api/`.
