# Vector Driver App

App di động cho tài xế của **Vector**, nền tảng điều phối vận tải hàng hoá nội thành. Tài xế đăng ký và nộp giấy tờ, bật trạng thái nhận chuyến, nhận chuyến do hệ thống chào, đi theo tuyến đã tối ưu, chụp ảnh giao hàng và thu COD.

Đây là một trong ba repo của dự án:

| Repo | Vai trò |
| :--- | :--- |
| [vector-backend](https://github.com/nhnn3106/vector-backend) | Microservice, API Gateway, hạ tầng |
| [vector-admin-web](https://github.com/nhnn3106/vector-admin-web) | Web cho doanh nghiệp và quản trị viên |
| **vector-driver-app** (repo này) | App tài xế |

## Chức năng chính

- **Tài khoản:** đăng ký, chụp CCCD 2 mặt, GPLX, giấy tờ xe; chờ duyệt KYC, nộp lại khi bị từ chối; xác minh SĐT qua Firebase.
- **Nhận chuyến:** nhận lời chào chuyến realtime, xem trước tuyến và đơn ghép thêm, từ chối kèm lý do.
- **Giao hàng:** danh sách điểm dừng, bản đồ tuyến, chụp ảnh POD, thu COD (tiền mặt hoặc QR), giao thất bại khi không có người nhận.
- **Sự cố:** báo hỏng xe hoặc tai nạn, chat và gọi với quản trị viên.
- **Ví:** số dư, nạp tiền, rút về tài khoản ngân hàng, ký quỹ theo đơn.
- **Khác:** bản đồ nhiệt nhu cầu, bảng giá, lịch sử chuyến, thông báo push, chat và gọi thoại với doanh nghiệp, hạng thành viên và điểm đánh giá.
- **Offline outbox:** cập nhật trạng thái và ảnh POD được xếp hàng khi mất mạng, gửi lại khi có mạng.

## Công nghệ

- Expo SDK 57, React Native 0.86, React 19, TypeScript
- React Navigation (bottom tabs + native stack)
- Redux Toolkit và Zustand cho state, Axios cho HTTP, Socket.IO cho realtime
- Mapbox GL qua WebView để hiển thị bản đồ và tuyến
- `expo-location` + `expo-task-manager` gửi GPS nền
- `react-native-webrtc` cho gọi thoại, `expo-notifications` cho push
- `@react-native-firebase/auth` để xác minh số điện thoại

## Cấu trúc thư mục

```text
src/
  api/          gọi API qua gateway (auth, manifest, wallet, chat…)
  screens/      màn hình theo nhóm: auth, home, manifest, finance, incident, chat…
  components/   component dùng chung (bản đồ có bản .native / .web)
  navigation/   cấu hình điều hướng
  call/         gọi thoại WebRTC
  outbox/       hàng đợi offline và test
  services/  store/  hooks/  lib/  utils/  constants/  types/
App.tsx  index.ts  app.config.js  eas.json
```

## Chạy local

Yêu cầu: Node.js 22, backend đang chạy (xem repo vector-backend).

```powershell
npm install
Copy-Item .env.example .env
```

Biến môi trường (`.env`, chỉ biến có tiền tố `EXPO_PUBLIC_` mới được Expo đọc):

| Biến | Ý nghĩa |
| :--- | :--- |
| `EXPO_PUBLIC_API_GATEWAY_URL` | Địa chỉ gateway. Máy thật cần IP LAN hoặc URL HTTPS tunnel |
| `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN` | Mapbox public token |
| `EXPO_PUBLIC_SIMULATED_LOCATION` | `true` để lấy vị trí từ driver-simulator thay vì GPS máy |

Cần thêm `google-services.json` (Firebase) ở thư mục gốc khi build Android.

### Bản web (nhanh nhất để thử)

```powershell
npm run web
```

Chạy ở `http://localhost:9090`. Phải giữ cổng 9090 vì backend chỉ cho phép CORS từ cổng này. Bản web không gửi GPS; dùng driver-simulator để giả lập vị trí.

### Trên điện thoại Android

App dùng native module riêng (WebRTC, Firebase, push) nên **không chạy được trên Expo Go**, phải dùng development build:

```powershell
npx expo run:android
```

Lệnh này build và cài APK lên máy đang cắm USB. Không có Android Studio thì build trên cloud:

```powershell
eas build --profile development --platform android
```

Sau đó chạy Metro bằng `npm start` và mở app dev-client vừa cài. Khi thêm hoặc nâng thư viện có native code phải build lại dev-client.

Thử ngoài đường bằng 4G (điện thoại và máy tính khác mạng): xem [docs/ngrok-mobile-test.md](docs/ngrok-mobile-test.md).

## Kiểm thử

```powershell
npx tsc --noEmit
npm run test:outbox
```

Trong development build, màn **Profile → Developer · Outbox Sync Lab** hiển thị trạng thái mạng, hàng đợi outbox, lần thử lại và lỗi HTTP gần nhất. Dùng chế độ máy bay để thử mất mạng rồi có mạng lại.

## Build và phát hành

Các profile trong `eas.json`:

| Profile | Dùng cho |
| :--- | :--- |
| `development` | Dev-client để code |
| `preview` | APK test, GPS thật, app "Vector Driver" |
| `preview-sim` | APK test, vị trí từ driver-simulator, app "Vector Driver (Sim)" cài song song |
| `production` | Bản phát hành |

GitHub Actions (`.github/workflows/eas-deploy.yml`) chạy khi merge vào `main`: kiểm kiểu, chạy test, rồi với cả hai bản `preview` và `preview-sim`:

- phần native không đổi → phát hành OTA (`eas update`), app tự tải ở lần mở sau;
- phần native đổi → build APK mới trên EAS, cài lại bằng link trên expo.dev.

Workflow cần secret `EXPO_TOKEN` trên GitHub.

## Tài liệu thêm

- [docs/auth_api.md](docs/auth_api.md): API xác thực
- [docs/ngrok-mobile-test.md](docs/ngrok-mobile-test.md): thử app qua tunnel
