import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useTaskStore } from '../../store/useTaskStore';
import { ManifestStop } from '../../types';
import { openNavigation } from '../../utils/openNavigation';
import { summarizePackageNames } from '../../utils/packageNames';
import { dispatchApi } from '../../api/dispatchApi';
import { ArrivalExceptionRequest } from '../../types';
import { ArrivalExceptionModal } from './ArrivalExceptionModal';
import { startOrderCall } from '../../call/useCallStore';

const VND_FORMATTER = new Intl.NumberFormat('vi-VN');

const OPEN_STOP_STATUSES = ['PENDING', 'IN_PROGRESS', 'ARRIVED'];

export const StopDetailScreen = ({ route, navigation }: any) => {
  // route.params.stop chỉ là ảnh chụp lúc mở màn hình. Trạng thái và thứ tự thật
  // nằm trong store: đơn ghép có thể đổi thứ tự điểm dừng ngay lúc tài xế đang
  // xem, nên luôn ưu tiên bản trong store.
  const { stop: routeStop } = route.params as { stop: ManifestStop };
  const liveStop = useTaskStore((state) => state.activeManifest?.stops?.find((item) => item.id === routeStop.id));
  const currentTarget = useTaskStore((state) => state.currentStop);
  const manifestLoaded = useTaskStore((state) => !!state.activeManifest);
  const stop: ManifestStop = liveStop ?? routeStop;
  const updateStopStatus = useTaskStore((state) => state.updateStopStatus);
  const location = useTaskStore((state) => state.location);
  const [isLoading, setIsLoading] = useState(false);

  const packageSummary = summarizePackageNames(stop.packageNames);
  const isPickup = stop.stopType === 'PICKUP';
  const isReturn = stop.stopType === 'RETURN';
  const isDelivery = !isPickup && !isReturn;
  const isCompleted = stop.status === 'COMPLETED';
  const isFailed = stop.status === 'FAILED';
  const hasArrived = stop.status === 'ARRIVED';

  const [isOutsideGeofence, setIsOutsideGeofence] = useState(false);
  const [activeException, setActiveException] = useState<ArrivalExceptionRequest | null>(null);
  const [isExceptionModalVisible, setIsExceptionModalVisible] = useState(false);
  const [isRequestingException, setIsRequestingException] = useState(false);

  useEffect(() => {
    dispatchApi.getActiveArrivalException(stop.id)
      .then(req => {
        setActiveException(req || null);
        if (req?.status && req.status !== 'REJECTED' && req.status !== 'SUPERSEDED' as any) {
          setIsOutsideGeofence(true);
        }
      })
      .catch(console.warn);
  }, [stop.id]);

  const declaredValue = Number(stop.declaredValue) || 0;
  const isCod = stop.paymentMethod === 'COD';
  // Đơn COD: tài xế thu tiền mặt cả tiền hàng (= declaredValue) lẫn phí ship
  // trực tiếp từ khách nhận hàng (đơn PREPAID thì shop đã trả phí ship trước,
  // stop.shippingFee = 0, và không có tiền hàng phải thu).
  const codAmount = isCod ? declaredValue : 0;
  // Chỉ đơn COD mới thu phí ship từ người nhận; đơn PREPAID (trả ví) thì shop đã trả phí
  // qua ví, dù order-service vẫn gửi kèm shippingFee trong stop.
  const shippingFee = isCod ? Number(stop.shippingFee) || 0 : 0;
  const totalToCollect = codAmount + shippingFee;

  // Không kiểm số dư ví ở đây: ký quỹ tiền hàng đã bị giữ (balance -> holdBalance)
  // ngay lúc nhận chuyến (order-service holdForAssignment khi đơn ASSIGNED), và
  // dispatcher đã chặn nhận chuyến nếu không đủ. So balance còn lại với
  // declaredValue lần nữa sẽ tính trùng và khoá nhầm tài xế ở điểm lấy hàng.

  // Khoảng cách tới điểm đến (mét)
  const distanceToStop = React.useMemo(() => {
    if (!location || !stop.lat || !stop.lng) return null;
    return getDistanceFromLatLonInM(location.latitude, location.longitude, stop.lat, stop.lng);
  }, [location, stop.lat, stop.lng]);

  const isNearStop = distanceToStop !== null && distanceToStop < 20;

  // Điểm này còn mở nhưng tuyến vừa đổi nên đã có điểm khác đứng trước nó.
  const isStale = OPEN_STOP_STATUSES.includes(stop.status) && !!currentTarget && currentTarget.id !== stop.id;
  const stopRemoved = manifestLoaded && !liveStop;

  useEffect(() => {
    if (!stopRemoved) return;
    Alert.alert('Đơn hàng đã thay đổi', 'Điểm dừng này không còn trong lộ trình. Vui lòng quay về trang chủ để xem công việc mới nhất.', [
      {
        text: 'Đã hiểu',
        onPress: () => navigation.reset({ index: 0, routes: [{ name: 'HomeTabs', params: { screen: 'Home' } }] }),
      },
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopRemoved]);

  // Mở app chỉ đường theo lựa chọn ở màn Cài đặt
  const handleOpenMaps = () => {
    openNavigation({ lat: stop.lat, lng: stop.lng, address: stop.address });
  };

  // Chỉ điền sẵn số vào ứng dụng Điện thoại, tài xế tự bấm gọi. Số lưu trong đơn
  // có thể chứa khoảng trắng/dấu chấm/gạch ngang, làm URI tel: hỏng hoặc bị cắt
  // nên chỉ giữ lại chữ số và dấu + ở đầu.
  const handleCall = async () => {
    const dialNumber = (stop.customerPhone ?? '').trim().replace(/(?!^\+)[^\d]/g, '');
    if (!dialNumber) {
      Alert.alert('Thông báo', 'Đơn này chưa có số điện thoại liên hệ.');
      return;
    }
    try {
      await Linking.openURL(`tel:${dialNumber}`);
    } catch {
      // Máy không có ứng dụng gọi điện (máy tính bảng chỉ Wi-Fi...): chép số để tài xế tự dán.
      await Clipboard.setStringAsync(dialNumber);
      Alert.alert('Không mở được ứng dụng gọi điện', `Đã sao chép số ${dialNumber}, bạn có thể dán vào ứng dụng gọi điện.`);
    }
  };

  const handleGoToCurrentTarget = () => {
    navigation.navigate('Route');
  };

  const handleConfirmArrival = async () => {
    setIsLoading(true);
    try {
      // Kiểm tra lại ngay trước khi gọi API: tuyến có thể vừa đổi sau lần render cuối.
      const latestTarget = useTaskStore.getState().currentStop;
      if (latestTarget && latestTarget.id !== stop.id) {
        Alert.alert(
          'Điểm này không còn là điểm tiếp theo',
          `Lộ trình vừa thay đổi. Hãy đi tới Trạm #${latestTarget.sequenceOrder}${latestTarget.address ? ` — ${latestTarget.address}` : ''}.`,
        );
        return;
      }
      await updateStopStatus(stop.id, 'ARRIVED', { notes: 'Driver confirmed arrival at the stop.' });
      navigation.navigate('ProofOfDelivery', { stop: { ...stop, status: 'ARRIVED' } });
      setIsOutsideGeofence(false);
    } catch (e: any) {
      if (e.code === 'OUTSIDE_ARRIVAL_GEOFENCE') {
        setIsOutsideGeofence(true);
      }
      Alert.alert('Lỗi', e.message || 'Không thể cập nhật trạng thái.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleProceedToPOD = () => {
    navigation.navigate('ProofOfDelivery', { stop });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Chi Tiết Điểm Dừng #{stop.sequenceOrder}</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        {isStale && currentTarget && (
          <View style={styles.staleCard}>
            <Ionicons name="swap-vertical" size={22} color="#92400E" />
            <View style={{ flex: 1 }}>
              <Text style={styles.warningTitle}>Điểm này không còn là điểm tiếp theo</Text>
              <Text style={styles.warningText}>
                Lộ trình vừa thay đổi. Hãy đi tới Trạm #{currentTarget.sequenceOrder}
                {currentTarget.address ? ` — ${currentTarget.address}` : ''} trước.
              </Text>
              <TouchableOpacity onPress={handleGoToCurrentTarget} style={styles.warningButton}>
                <Text style={styles.warningButtonText}>Đi tới điểm hiện tại</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Main Badge Card */}
        <View style={[styles.mainCard, isPickup ? styles.mainCardPickup : styles.mainCardDelivery]}>
          <View style={styles.badgeRow}>
            <View
              style={[
                styles.typeBadge,
                isPickup ? { backgroundColor: '#10B981' } : isReturn ? { backgroundColor: '#7C3AED' } : { backgroundColor: '#F97316' },
              ]}
            >
              <Text style={styles.typeBadgeText}>
                {isPickup ? '📦 ĐIỂM LẤY HÀNG (PICKUP)' : isReturn ? '↩️ ĐIỂM HOÀN HÀNG (RETURN)' : '🏠 ĐIỂM GIAO HÀNG (DELIVERY)'}
              </Text>
            </View>
            <Text style={styles.sequenceTag}>Thứ tự: Stop #{stop.sequenceOrder}</Text>
          </View>

          {stop.orderCode && (
            <Text style={styles.orderCodeText}>Mã vận đơn: {stop.orderCode}</Text>
          )}

          <Text style={styles.addressText}>{stop.address || 'Không có địa chỉ cụ thể'}</Text>

          {distanceToStop !== null && (
            <Text style={{ marginTop: 8, fontSize: 13, color: '#475569', fontWeight: '600' }}>
              📍 Cách bạn: {distanceToStop < 1000 ? `${Math.round(distanceToStop)}m` : `${(distanceToStop / 1000).toFixed(1)}km`}
            </Text>
          )}

          {/* Map Navigate Button */}
          <TouchableOpacity activeOpacity={0.85} onPress={handleOpenMaps} style={styles.navButton}>
            <Ionicons name="navigate" size={18} color="#2563EB" />
            <Text style={styles.navButtonText}>Mở Bản Đồ Chỉ Đường (GPS Navigation)</Text>
          </TouchableOpacity>
        </View>

        {/* Tổng tiền cần thu — hiện xuyên suốt, kể cả sau khi đã giao xong để đối chiếu;
            giao không thành công thì không thu gì (hàng được hoàn về điểm lấy) */}
        {!isPickup && !isReturn && !isFailed && totalToCollect > 0 && (
          <View style={styles.codCard}>
            <Ionicons name="cash-outline" size={22} color="#EA580C" />
            <View style={{ flex: 1 }}>
              <Text style={styles.codLabel}>Tổng tiền cần thu</Text>
              <Text style={styles.codAmount}>{VND_FORMATTER.format(totalToCollect)}đ</Text>
              {shippingFee > 0 && (
                <Text style={styles.codBreakdown}>
                  Gồm {VND_FORMATTER.format(codAmount)}đ tiền hàng + {VND_FORMATTER.format(shippingFee)}đ phí ship
                </Text>
              )}
            </View>
          </View>
        )}

        {packageSummary && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              {isPickup ? 'KIỆN CẦN LẤY' : isReturn ? 'KIỆN CẦN HOÀN' : 'KIỆN CẦN GIAO'}
            </Text>
            <View style={styles.contactRow}>
              <View style={styles.avatar}>
                <Ionicons name="cube" size={20} color="#64748B" />
              </View>
              <Text style={[styles.contactName, { flex: 1 }]}>{packageSummary}</Text>
            </View>
          </View>
        )}

        {/* Contact Info Card */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>THÔNG TIN LIÊN HỆ</Text>
          <View style={styles.contactRow}>
            <View style={styles.avatar}>
              <Ionicons name="person" size={20} color="#64748B" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.contactName}>
                {stop.customerName || (isPickup ? 'Người Gửi Hàng' : 'Người Nhận Hàng')}
              </Text>
              <Text style={styles.contactPhone}>{stop.customerPhone || 'Chưa có số điện thoại'}</Text>
            </View>
            <TouchableOpacity
              onPress={handleCall}
              style={[styles.callButton, !stop.customerPhone && styles.callButtonDisabled]}
              disabled={!stop.customerPhone}
            >
              <Ionicons name="call" size={18} color={stop.customerPhone ? '#10B981' : '#94A3B8'} />
            </TouchableOpacity>
          </View>
          {/* Liên hệ doanh nghiệp đặt đơn trong app (không lộ số/alias riêng của doanh nghiệp). */}
          {stop.orderId ? (
            <View style={styles.businessRow}>
              <Text style={styles.businessLabel}>Doanh nghiệp đặt đơn</Text>
              <TouchableOpacity
                onPress={() => navigation.navigate('Chat', { orderId: stop.orderId, orderCode: stop.orderCode ?? null })}
                style={styles.businessButton}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={16} color="#2563EB" />
                <Text style={styles.businessButtonText}>Nhắn tin</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => startOrderCall(stop.orderId, stop.orderCode)}
                style={[styles.businessButton, styles.businessCallButton]}
                accessibilityLabel="Gọi thoại cho doanh nghiệp"
              >
                <Ionicons name="call" size={16} color="#FFFFFF" />
                <Text style={[styles.businessButtonText, styles.businessCallText]}>Gọi thoại</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {/* Action Buttons */}
        <View style={styles.actionsContainer}>
          {isCompleted ? (
            <View style={styles.completedBanner}>
              <Ionicons name="checkmark-circle" size={24} color="#10B981" />
              <Text style={styles.completedBannerText}>Chặng này đã được hoàn thành!</Text>
            </View>
          ) : isFailed ? (
            <View style={styles.failedBanner}>
              <Ionicons name="return-down-back" size={22} color="#B91C1C" />
              <Text style={styles.failedBannerText}>Giao không thành công — hàng đang được hoàn về điểm lấy.</Text>
            </View>
          ) : hasArrived ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleProceedToPOD}
              style={styles.primaryActionButton}
            >
              <Ionicons name="camera-sharp" size={20} color="#FFFFFF" />
              <Text style={styles.primaryActionText}>
                {isPickup
                  ? 'CHỤP ẢNH BẰNG CHỨNG & XÁC NHẬN LẤY HÀNG'
                  : isReturn
                    ? 'CHỤP ẢNH BẰNG CHỨNG & XÁC NHẬN HOÀN HÀNG'
                    : 'CHỤP ẢNH BẰNG CHỨNG & XÁC NHẬN GIAO HÀNG'}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleConfirmArrival}
              disabled={isLoading || isStale}
              style={[styles.primaryActionButton, (isLoading || isStale) && styles.actionButtonDisabled]}
            >
              <Ionicons name="location-sharp" size={20} color="#FFFFFF" />
              <Text style={styles.primaryActionText}>
                {isPickup ? 'XÁC NHẬN ĐÃ ĐẾN ĐIỂM LẤY' : isReturn ? 'XÁC NHẬN ĐÃ ĐẾN ĐIỂM HOÀN HÀNG' : 'XÁC NHẬN ĐÃ ĐẾN ĐIỂM GIAO'}
              </Text>
            </TouchableOpacity>
          )}

          {isOutsideGeofence && !hasArrived && !isCompleted && !isFailed && (
            <View style={styles.exceptionContainer}>
              {activeException?.status === 'PENDING' && (
                <Text style={styles.exceptionStatusText}>Đang chờ điều phối viên xem xét</Text>
              )}
              {activeException?.status === 'APPROVED' && (
                <Text style={styles.exceptionStatusText}>Đã được chấp thuận. Hãy thử xác nhận Đã đến lại.</Text>
              )}
              {activeException?.status === 'REJECTED' && (
                <Text style={styles.exceptionStatusText}>Từ chối: {activeException.decisionNote || ''}</Text>
              )}
              {(activeException?.status as any) === 'SUPERSEDED' && (
                <Text style={styles.exceptionStatusText}>Yêu cầu không còn hợp lệ.</Text>
              )}
              
              {(!activeException || activeException.status === 'REJECTED' || (activeException.status as any) === 'SUPERSEDED') && (
                <TouchableOpacity style={styles.exceptionButton} onPress={() => setIsExceptionModalVisible(true)}>
                  <Text style={styles.exceptionButtonText}>Yêu cầu ngoại lệ vị trí</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {isDelivery && hasArrived && (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => navigation.navigate('FailedDelivery', { stop })}
              style={styles.failedActionButton}
            >
              <Ionicons name="close-circle-outline" size={18} color="#B91C1C" />
              <Text style={styles.failedActionText}>KHÔNG GIAO ĐƯỢC (KHÔNG CÓ NGƯỜI NHẬN...)</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigation.navigate('ReportIncident', { stop })}
            style={styles.incidentLinkButton}
          >
            <Ionicons name="alert-circle-outline" size={16} color="#DC2626" />
            <Text style={styles.incidentLinkText}>Báo tai nạn / hỏng xe</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <ArrivalExceptionModal
        visible={isExceptionModalVisible}
        onClose={() => setIsExceptionModalVisible(false)}
        isLoading={isRequestingException}
        onSubmit={async (reason, note) => {
          setIsRequestingException(true);
          try {
            const req = await dispatchApi.requestArrivalException(stop.id, reason, note);
            setActiveException(req);
            setIsExceptionModalVisible(false);
            Alert.alert('Thành công', 'Yêu cầu ngoại lệ đã được gửi.');
          } catch (error: any) {
            Alert.alert('Lỗi', error.response?.data?.message || error.message || 'Không thể gửi yêu cầu.');
          } finally {
            setIsRequestingException(false);
          }
        }}
      />
    </SafeAreaView>
  );
};

const getDistanceFromLatLonInM = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371000; // Bán kính trái đất tính bằng mét
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  container: {
    padding: 16,
    gap: 14,
  },
  mainCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  mainCardPickup: {
    borderLeftWidth: 6,
    borderLeftColor: '#10B981',
  },
  mainCardDelivery: {
    borderLeftWidth: 6,
    borderLeftColor: '#F97316',
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  typeBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  sequenceTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  orderCodeText: {
    fontSize: 12,
    color: '#475569',
    marginTop: 8,
    fontWeight: '600',
  },
  addressText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 6,
    lineHeight: 22,
  },
  navButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  navButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  businessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  businessLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  businessButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2563EB',
  },
  businessCallButton: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  businessButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
  },
  businessCallText: {
    color: '#FFFFFF',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  contactPhone: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  callButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  callButtonDisabled: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  actionsContainer: {
    marginTop: 8,
    gap: 10,
  },
  primaryActionButton: {
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 16,
    gap: 8,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  completedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  completedBannerText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#065F46',
  },
  failedActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    backgroundColor: '#FFFFFF',
  },
  failedActionText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  failedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  failedBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#991B1B',
  },
  incidentLinkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  incidentLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
  },
  actionButtonDisabled: {
    backgroundColor: '#94A3B8',
    shadowOpacity: 0,
    elevation: 0,
  },
  codCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFF7ED',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  codLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#C2410C',
    textTransform: 'uppercase',
  },
  codAmount: {
    fontSize: 22,
    fontWeight: '800',
    color: '#9A3412',
    marginTop: 2,
  },
  codBreakdown: {
    fontSize: 11,
    fontWeight: '600',
    color: '#C2410C',
    marginTop: 2,
  },
  staleCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  warningTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#92400E',
  },
  warningText: {
    fontSize: 12,
    color: '#92400E',
    marginTop: 4,
    lineHeight: 18,
  },
  warningButton: {
    marginTop: 10,
    alignSelf: 'flex-start',
    backgroundColor: '#B45309',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  warningButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  exceptionContainer: {
    marginTop: 16,
    padding: 12,
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  exceptionStatusText: {
    color: '#991B1B',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  exceptionButton: {
    backgroundColor: '#EF4444',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  exceptionButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
