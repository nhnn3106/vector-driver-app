// Cấu hình gốc nằm ở app.json; file này chỉ ghi đè cho bản test vị trí giả lập
// (EAS profile `preview-sim`, APP_VARIANT=sim): package riêng để cài song song
// với bản GPS thật trên cùng một máy, tên riêng để phân biệt ngoài launcher.
// google-services.json phải có client cho package `_sim`, nếu không Gradle báo
// "No matching client found for package name" khi build.
const IS_SIM = process.env.APP_VARIANT === 'sim';

module.exports = ({ config }) => {
  if (!IS_SIM) {
    return config;
  }

  return {
    ...config,
    name: 'Vector Driver (Sim)',
    android: {
      ...config.android,
      package: 'com.nhann.vectordriverapp_sim',
    },
  };
};
