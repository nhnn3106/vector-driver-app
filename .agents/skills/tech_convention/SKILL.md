---
name: "Tech Conventions"
description: "Các quy ước về công nghệ, kiến trúc, và code conventions cho dự án React Native Vector Driver App"
---

# Tech Conventions & Best Practices

Skill này quy định các chuẩn mực về mặt công nghệ, cách viết code và các thư viện được sử dụng trong dự án **Vector Driver App** để đảm bảo tính đồng nhất.

## 1. Stack công nghệ chính
- **Framework**: React Native (Sử dụng Expo / Expo Router).
- **Ngôn ngữ**: TypeScript (`.ts`, `.tsx`). Luôn sử dụng TypeScript thay vì JavaScript. Hạn chế tối đa dùng `any`. Định nghĩa Interface/Type rõ ràng.
- **State Management & Data Fetching**: Redux Toolkit, React-Redux & RTK Query. 
  - (Custom hooks `useAppDispatch`, `useAppSelector` nằm trong `src/store/hooks.ts`).
  - Sử dụng **RTK Query** làm phương pháp mặc định để gọi API, quản lý bộ nhớ đệm (caching) và server state.
- **Styling**: Tùy thuộc vào thiết lập cụ thể (mặc định sử dụng `StyleSheet.create` hoặc NativeWind). 

## 2. Quy chuẩn viết Code (Code Conventions)
- **Component**: Sử dụng Functional Components (Arrow Functions).
- **Hooks**: Tuân thủ luật của React Hooks (không gọi hook trong vòng lặp, điều kiện).
- **Import/Export**: 
  - Ưu tiên Named Exports hơn Default Exports.
- **Xử lý Bất đồng bộ (Async/Await)**:
  - Luôn sử dụng `async/await` thay cho `.then().catch()`.
  - Bọc các call API bằng khối `try...catch`.
- **Naming**:
  - Components, Interfaces, Types: `PascalCase`.
  - Biến, Functions, Hooks: `camelCase`.
  - Hằng số (Constants), Biến môi trường: `UPPER_SNAKE_CASE`.

## 3. Xử lý API & Dữ liệu
- BẮT BUỘC sử dụng **RTK Query** (`createApi`) cho tất cả các tác vụ fetch data từ server (GET, POST, PUT, DELETE).
- Định nghĩa các file api slice trong `src/store/api/`.
- Hạn chế sử dụng `createAsyncThunk` trừ khi có logic cực kỳ phức tạp không phù hợp với RTK Query.
- Tận dụng cơ chế tự động tạo hook của RTK Query (ví dụ: `useGetDriversQuery`, `useUpdateLocationMutation`).
