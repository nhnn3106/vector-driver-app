# 🚀 Hướng Dẫn Chạy App Bằng 4G (Thực Địa)

Để chạy app ngoài đường bằng mạng 4G (không dùng chung WiFi với máy tính), hãy làm đúng theo checklist sau:

### Bước 1: Mở Port cho API Gateway (Backend)
1. Đảm bảo API Gateway của backend đang chạy (ví dụ cổng `8080`).
2. Mở một terminal mới, chạy lệnh sau để expose cổng 8080 ra internet:
   ```bash
   npx localtunnel --port 8080
   ```
   *(Khuyên dùng `localtunnel` cho backend để nhường `ngrok` cho Expo ở Bước 2)*
3. Copy link localtunnel vừa tạo (Ví dụ: `https://...loca.lt`).
4. Mở file `.env.local`, cập nhật biến môi trường:
   `EXPO_PUBLIC_API_GATEWAY_URL=https://...loca.lt`

### Bước 2: Khởi động App (Frontend)
1. Ở terminal của thư mục `vector-driver-app`, **tắt app đang chạy (nếu có)** bằng `Ctrl+C`.
2. Chạy lệnh sau (Bắt buộc có `--clear` để app nạp lại link backend mới ở Bước 1, và `--tunnel` để tạo link cho điện thoại):
   ```bash
   npx expo start --dev-client --port 3000 --clear --tunnel
   ```
3. Đợi một lát, trên màn hình Terminal sẽ hiện ra mã QR và 1 dòng link Tunnel có đuôi `.exp.direct` (Ví dụ: `exp://tjw9n78-nhann-3000.exp.direct`).

### Bước 3: Mở App trên điện thoại
1. Tắt WiFi trên điện thoại, bật 4G.
2. Mở ứng dụng **dev-client riêng của Vector Driver** đã cài trên máy (icon "vector-driver-app", KHÔNG PHẢI app Expo Go tải từ Play Store — Expo Go không hỗ trợ push notification và các native module tự build của app này).
   - Nếu chưa cài dev-client, xem [Bước 0: Build dev-client](#bước-0-build-dev-client-chỉ-cần-làm-1-lần-hoặc-khi-thêm-native-module-mới) bên dưới.
3. Trong dev-client, chọn **Enter URL manually** và nhập chính xác đường link `.exp.direct` ở Bước 2 vào (Hoặc đơn giản nhất là dùng camera quét mã QR).

### Bước 0: Build dev-client (chỉ cần làm 1 lần, hoặc khi thêm native module mới)
Dev-client là bản build riêng của app (khác Expo Go), bắt buộc phải build lại mỗi khi bạn thêm/nâng cấp một package có native code (vd `expo-notifications`, `expo-location`...), hoặc khi bản cài trên máy bị lệch SDK so với `node_modules/expo` hiện tại.
```bash
npx expo run:android   # cắm điện thoại qua USB, bật USB debugging, rồi chạy lệnh này
```
Lệnh này tự build APK bằng Gradle và cài thẳng vào điện thoại đang cắm — không liên quan gì tới app Expo Go. Nếu không có cáp USB/không cài được Android Studio, dùng bản build trên cloud thay thế:
```bash
eas build --profile development --platform android
```
rồi tải file APK về và cài thủ công (`adb install ten-file.apk`).

> **Lưu ý quan trọng**: Tuyệt đối không dùng 2 tiến trình ngrok cùng lúc (vì tài khoản free sẽ bị lỗi `timeout`). Luôn tuân thủ nguyên tắc: Backend dùng `localtunnel`, Frontend dùng Expo `--tunnel` (Ngrok).

---


# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
# Offline Outbox QA

In a development build, open **Profile → Developer · Outbox Sync Lab**. The lab shows the real network state, current IAM user/driver, queue records, retry times, upload progress, and last HTTP error. Use **Retry now** after restoring connectivity. ARRIVED stays online-only and requires the server's fresh GPS decision. POD photos are copied into durable app storage and retained until the status request receives server confirmation.

To inspect the backend contract in a development stack, set `SWAGGER_ENABLED=true` and open Gateway `/swagger`; Storage's OpenAPI document is at Gateway `/dev/storage/v3/api-docs`. Reuse the same `Idempotency-Key` UUID for duplicate status PATCH requests. Adding `expo-network`, `expo-crypto`, or `expo-clipboard` requires rebuilding the native development client.

The lab is compiled behind `__DEV__`; production drivers see only concise pending/sync attention states. Use device airplane mode or emulator network controls to test disconnect and reconnect. Do not infer server success from a local pending record.
