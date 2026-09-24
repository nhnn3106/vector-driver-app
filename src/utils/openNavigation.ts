import { Alert, Linking, Platform } from 'react-native';
import { NavigationApp, useSettingsStore } from '../store/useSettingsStore';

interface NavigationTarget {
  lat?: number | null;
  lng?: number | null;
  address?: string | null;
}

const googleMapsWebUrl = (latLng: string | null, address: string | null) =>
  latLng
    ? `https://www.google.com/maps/dir/?api=1&destination=${latLng}&travelmode=driving`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || '')}`;

function buildUrl(app: NavigationApp, latLng: string | null, address: string | null): string | undefined {
  const label = encodeURIComponent(address || 'Điểm giao nhận');
  switch (app) {
    case 'google':
      // Link universal: mở app Google Maps nếu có cài, không thì mở trên trình duyệt.
      return googleMapsWebUrl(latLng, address);
    case 'waze':
      return latLng
        ? `https://waze.com/ul?ll=${latLng}&navigate=yes`
        : `https://waze.com/ul?q=${encodeURIComponent(address || '')}&navigate=yes`;
    case 'system':
    default:
      if (!latLng) return googleMapsWebUrl(null, address);
      return Platform.select({
        ios: `maps:0,0?q=${label}@${latLng}`,
        android: `geo:0,0?q=${latLng}(${label})`,
      });
  }
}

/** Mở app chỉ đường theo lựa chọn trong Cài đặt; lỗi thì lùi về Google Maps web. */
export function openNavigation(target: NavigationTarget) {
  const hasCoords = Number.isFinite(target.lat) && Number.isFinite(target.lng) && !!target.lat && !!target.lng;
  const latLng = hasCoords ? `${target.lat},${target.lng}` : null;
  const address = target.address || null;
  if (!latLng && !address) {
    Alert.alert('Thông báo', 'Điểm dừng chưa có tọa độ hợp lệ.');
    return;
  }

  const app = useSettingsStore.getState().navigationApp;
  const url = buildUrl(app, latLng, address);
  if (!url) return;
  Linking.openURL(url).catch(() => {
    Linking.openURL(googleMapsWebUrl(latLng, address));
  });
}
