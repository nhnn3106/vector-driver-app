import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TextInput,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import axios from 'axios';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useTaskStore } from '../../store/useTaskStore';
import { useAuthStore } from '../../store/useAuthStore';
import { PhotoUnavailableError, persistPickedPhoto } from '../../utils/pickedPhoto';
import { useOutboxStore } from '../../outbox/outboxStore';
import { walletApi } from '../../api/walletApi';
import { ManifestStop, DeliveryCollectionQrDto, DeliveryCollectionStatusDto } from '../../types';
import { useCountdown, formatCountdown } from '../../hooks/useCountdown';
import { dispatchSocketService } from '../../services/DispatchSocketService';
import { SaveQrButton } from '../../components/SaveQrButton';
import { notify } from '../../lib/notify';
import { closedStopMessage, closedStopReason } from '../../utils/stopState';
import { EvidencePhotoPreview } from '../../components/EvidencePhotoPreview';
import { recordCapture } from '../../services/evidenceCapture';
import { buildStampLines, CaptureMeta } from '../../utils/evidenceStamp';
import { goodsToCollect } from '../../utils/goodsCollection';

const QR_POLL_INTERVAL_MS = 4000;

const VND_FORMATTER = new Intl.NumberFormat('vi-VN');

export const ProofOfDeliveryScreen = ({ route, navigation }: any) => {
  const { stop } = route.params as { stop: ManifestStop };
  const updateStopStatus = useTaskStore((state) => state.updateStopStatus);
  const driver = useAuthStore((state) => state.driver);
  const vehicle = useAuthStore((state) => state.vehicle);
  const isPickup = stop.stopType === 'PICKUP';
  const isReturn = stop.stopType === 'RETURN';
  const isCodEligible = !isPickup && !isReturn;
  const declaredValue = Number(stop.declaredValue) || 0;
  const isCod = stop.paymentMethod === 'COD';
  // Tiền hàng = giá khai các kiện chưa "Đã thanh toán", ở cả đơn COD lẫn PREPAID
  // (server tính sẵn ở stop.codAmount). Điểm dừng cũ chưa có cột thì theo luật cũ.
  // Tick từng kiện (PLAN_BaoThieuKien.md): mặc định đủ hết; bỏ tick = thiếu.
  const unitIds = !isReturn && Array.isArray(stop.shipmentUnitIds) ? stop.shipmentUnitIds : [];
  const [checkedUnits, setCheckedUnits] = useState<Set<string>>(() => new Set(unitIds));
  const missingUnitIds = unitIds.filter((id) => !checkedUnits.has(id));
  const isShort = missingUnitIds.length > 0;
  // Kiện shop không giao lúc lấy hàng đã bị gỡ khỏi điểm giao; điểm lấy của
  // cùng đơn vẫn giữ đủ danh sách + missingUnitIds. Hiện các kiện đó màu xám
  // (không tick được) để tài xế biết vì sao điểm giao ít kiện hơn lúc nhận chuyến.
  const activeManifest = useTaskStore((state) => state.activeManifest);
  const canceledAtPickup = (() => {
    if (isPickup || isReturn) return [];
    const pickup = activeManifest?.stops?.find(
      (candidate) =>
        candidate.stopType === 'PICKUP' &&
        candidate.orderId === stop.orderId &&
        candidate.missingReason === 'NOT_HANDED_OVER' &&
        (candidate.missingUnitIds?.length ?? 0) > 0,
    );
    if (!pickup) return [];
    const pickupIds = pickup.shipmentUnitIds || [];
    return (pickup.missingUnitIds || [])
      .filter((id) => !unitIds.includes(id))
      .map((id) => {
        const index = pickupIds.indexOf(id);
        return {
          id,
          code: (index >= 0 && pickup.packageCodes?.[index]) || 'Kiện',
          name: index >= 0 ? pickup.packageNames?.[index] : undefined,
        };
      });
  })();
  const toggleUnit = (id: string) => {
    setCheckedUnits((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const unitCodValues =
    Array.isArray(stop.packageCodValues) && stop.packageCodValues.length === unitIds.length
      ? stop.packageCodValues.map((value) => Number(value) || 0)
      : null;
  // Giao thiếu: chỉ thu tiền hàng của kiện đã tick (cùng cách server tính lại cod_amount).
  const codAmount = isShort && !isPickup && unitCodValues
    ? unitIds.reduce((sum, id, index) => (checkedUnits.has(id) ? sum + unitCodValues[index] : sum), 0)
    : goodsToCollect(stop, declaredValue, isCod);
  // Đơn COD: tài xế thu tiền mặt phí ship trực tiếp từ khách cùng lúc với tiền
  // hàng (đơn PREPAID thì shop đã trả phí ship qua ví).
  // Đơn có tiền hàng: phí ship luôn thu tiền mặt, QR "THU TIỀN HÀNG" bên dưới
  // chỉ thu tiền hàng (nộp thẳng vào tài khoản công ty thay cho doanh nghiệp).
  // Đơn COD khai giá 0: không có tiền hàng, nên QR dùng để thu phí ship.
  // Chỉ đơn COD mới thu phí ship từ người nhận; đơn PREPAID (trả ví) thì shop đã trả phí
  // qua ví, dù order-service vẫn gửi kèm shippingFee trong stop.
  const shippingFee = isCod ? Number(stop.shippingFee) || 0 : 0;
  const totalToCollect = codAmount + shippingFee;
  const collectsShippingFeeOnly = isCodEligible && codAmount <= 0 && shippingFee > 0;
  const needsCollection = isCodEligible && (codAmount > 0 || collectsShippingFeeOnly);
  // Phí ship bắt buộc tiền mặt chỉ khi đi kèm tiền hàng.
  const needsShippingFeeCash = isCodEligible && shippingFee > 0 && !collectsShippingFeeOnly;

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageAspect, setImageAspect] = useState<number | null>(null);
  const [capture, setCapture] = useState<CaptureMeta | null>(null);
  const [recipientNote, setRecipientNote] = useState<string>('');
  const [collectionMethod, setCollectionMethod] = useState<'CASH' | 'QR' | null>(null);
  const [qrData, setQrData] = useState<DeliveryCollectionQrDto | null>(null);
  const [isLoadingQr, setIsLoadingQr] = useState<boolean>(false);
  const [qrPaymentStatus, setQrPaymentStatus] = useState<DeliveryCollectionStatusDto['status'] | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const submitInFlight = useRef(false);
  // Giao thiếu thì chỉ thu tiền mặt: QR đã tạo mang số tiền đủ kiện.
  useEffect(() => {
    if (isShort && !isPickup && collectionMethod === 'QR' && !isQrPaid) setCollectionMethod(null);
  }, [isShort]); // eslint-disable-line react-hooks/exhaustive-deps
  const confirmedShortage = useRef(false);

  const qrRemainingMs = useCountdown(qrData?.expiresAt);
  const isQrExpired = qrRemainingMs !== null && qrRemainingMs <= 0;
  const isQrPaid = qrPaymentStatus === 'SUCCESS';
  const waitingForQrPayment = collectionMethod === 'QR' && !isQrPaid;

  // Đưa tài xế về Trang Chủ (nơi useFocusEffect tự fetch lại đúng task hiện tại,
  // vd. task RETURN mới sinh ra) thay vì để họ kẹt lại màn hình đang thao tác
  // trên 1 stop đã bị huỷ/thay thế ở phía server.
  const bailToHome = (message: string) => {
    notify('Đơn hàng đã thay đổi', message, [
      {
        text: 'Đã hiểu',
        onPress: () => navigation.reset({ index: 0, routes: [{ name: 'HomeTabs', params: { screen: 'Home' } }] }),
      },
    ]);
  };

  // route.params.stop là ảnh chụp một lần lúc mở màn hình, không tự cập nhật.
  // Nếu trong lúc tài xế đang chụp bằng chứng mà doanh nghiệp huỷ đơn (server
  // huỷ stop DELIVERY hiện tại, sinh stop RETURN mới), backend đúng ra sẽ từ
  // chối submit bằng 409 — nhưng tài xế vẫn thấy màn hình cũ như bình thường
  // cho tới khi bấm nút. Lắng nghe thẳng sự kiện realtime để phát hiện ngay
  // khi đang đứng ở màn hình, thay vì chỉ phát hiện qua lỗi 409 lúc submit.
  // Điểm dừng được hoàn tất / báo thất bại từ nơi khác (thiết bị khác, driver-simulator)
  // cũng thoát luôn — trước đây màn đứng nguyên chờ tài xế bấm một nút đã vô tác dụng.
  useEffect(() => {
    let closed = false;
    const unsubscribe = dispatchSocketService.onManifestUpdated((manifest) => {
      if (submitInFlight.current || closed) return;
      const reason = closedStopReason(manifest, stop.id);
      if (reason) {
        closed = true;
        bailToHome(closedStopMessage(reason));
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stop.id]);

  // Khách chuyển khoản: hiện QR "VEC GIAO {orderCode}" ngay, không đợi khách quét
  // xong mới cho tài xế đi tiếp — khớp tinh thần "không cần kiểm tra" của cả 2 nhánh.
  // Việc chờ TIỀN VỀ THẬT trước khi cho hoàn tất nằm ở vòng poll bên dưới, không
  // phải ở đây.
  // regenerate: mã đã hết hạn -> xin mã mới ngay tại chỗ, không bắt tài xế rời
  // màn hình (mất ảnh POD vừa chụp). payment-service sinh mã mới mỗi lần gọi và
  // giữ nguyên bản ghi PENDING, mã cũ nếu khách lỡ quét vẫn khớp được.
  const handleChooseQr = async (regenerate = false) => {
    setCollectionMethod('QR');
    if ((qrData && !regenerate) || !driver?.id) return;
    setIsLoadingQr(true);
    try {
      const data = await walletApi.getDeliveryCollectionQr({
        orderId: stop.orderId,
        orderCode: stop.orderCode || stop.orderId,
        driverId: driver.id,
        businessUserId: stop.businessUserId || '',
        declaredValue,
      });
      setQrData(data);
    } catch (e: any) {
      Alert.alert('Lỗi', e.message || 'Không tạo được mã QR thu tiền.');
      // Tạo lại thất bại thì vẫn giữ màn QR để tài xế bấm thử lại.
      if (!regenerate) setCollectionMethod(null);
    } finally {
      setIsLoadingQr(false);
    }
  };

  // Poll trạng thái đối soát webhook Sepay trong lúc QR đang hiện, để nút Hoàn
  // Tất chỉ mở khi tiền THẬT SỰ đã về, không phải ngay khi tài xế bấm chọn QR.
  // Dừng lại khi tài xế đổi sang thu tiền mặt hoặc rời màn hình.
  useEffect(() => {
    if (collectionMethod !== 'QR' || !qrData || !driver?.id || isQrPaid) {
      return;
    }
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await walletApi.getDeliveryCollectionStatus({
          orderId: stop.orderId,
          driverId: driver.id,
        });
        if (!cancelled) setQrPaymentStatus(res.status);
      } catch {
        // Lỗi mạng thoáng qua — thử lại ở lượt poll tiếp theo, không báo lỗi dồn dập.
      }
    };
    poll();
    const timer = setInterval(poll, QR_POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [collectionMethod, qrData, driver?.id, stop.orderId, isQrPaid]);

  // Take photo with camera
  const handleTakePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Quyền truy cập', 'Vui lòng cấp quyền mở máy ảnh để chụp ảnh giao hàng.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets && result.assets[0]) {
      const asset = result.assets[0];
      // Giờ chụp + toạ độ (location-service) để đóng dấu lên ảnh. Không còn nút
      // chọn ảnh có sẵn: ảnh cũ trong thư viện sẽ bị đóng giờ hiện tại, sai sự thật.
      recordCapture(driver?.id, (meta) =>
        setCapture((prev) => (meta.latitude === undefined || prev?.capturedAt === meta.capturedAt ? meta : prev)));
      setImageAspect(asset.width && asset.height ? asset.width / asset.height : null);
      // Keep our own copy: the picker's cache file can be purged by Android.
      setImageUri(await persistPickedPhoto(asset.uri, true));
    }
  };

  const removePhoto = () => {
    setImageUri(null);
    setCapture(null);
  };

  const stampLines = buildStampLines({
    stopType: stop.stopType,
    capturedAt: capture ? new Date(capture.capturedAt) : new Date(),
    latitude: capture?.latitude,
    longitude: capture?.longitude,
    address: stop.address,
    packageCodes: stop.packageCodes,
    orderCode: stop.orderCode,
    driverName: driver?.fullName,
    plateNumber: vehicle?.plateNumber,
  });

  const handleSubmitPOD = async () => {
    if (isSubmitting || submitInFlight.current) return;

    if (!imageUri) {
      Alert.alert('Chưa có ảnh', 'Vui lòng chụp ảnh kiện hàng hoặc chữ ký người nhận.');
      return;
    }
    if (isPickup && unitIds.length > 0 && checkedUnits.size === 0) {
      Alert.alert('Chưa nhận kiện nào', 'Shop không giao kiện nào thì liên hệ hỗ trợ để huỷ đơn, không xác nhận lấy hàng.');
      return;
    }
    if (isShort && !isPickup && !recipientNote.trim()) {
      Alert.alert('Thiếu mô tả', 'Ghi rõ tình huống giao thiếu (vd. người nhận đếm thiếu, kiện không có trên xe).');
      return;
    }
    if (isShort && !confirmedShortage.current) {
      Alert.alert(
        isPickup ? `Shop giao thiếu ${missingUnitIds.length} kiện` : `Giao thiếu ${missingUnitIds.length} kiện`,
        isPickup
          ? 'Kiện không nhận sẽ bị huỷ khỏi chuyến, doanh nghiệp tạo đơn mới cho kiện giao sau. Ảnh chụp phải thấy rõ số kiện đã nhận.'
          : 'Hệ thống mở hồ sơ thiếu kiện, ký quỹ của các kiện thiếu được giữ lại cho tới khi admin xét duyệt.',
        [
          { text: 'Kiểm lại', style: 'cancel' },
          { text: 'Xác nhận', onPress: () => { confirmedShortage.current = true; void handleSubmitPOD(); } },
        ],
      );
      return;
    }
    if (needsCollection && !collectionMethod) {
      Alert.alert('Chưa chọn cách thu tiền', 'Chọn khách trả tiền mặt hoặc chuyển khoản trước khi hoàn tất.');
      return;
    }

    submitInFlight.current = true;
    setIsSubmitting(true);
    try {
      const record = await useOutboxStore.getState().enqueuePod(
        stop,
        imageUri,
        recipientNote || (isPickup
          ? 'Pickup evidence captured.'
          : isReturn
            ? 'Return-to-pickup evidence captured.'
            : 'Delivery evidence captured.'),
        capture ?? undefined,
        isShort
          ? { unitIds: missingUnitIds, reason: isPickup ? 'NOT_HANDED_OVER' : 'MISSING_ON_ARRIVAL' }
          : undefined,
      );
      await useOutboxStore.getState().sync();
      const current = useOutboxStore.getState().records.find((item) => item.id === record.id);
      if (current?.state !== 'SYNCED') {
        submitInFlight.current = false;
        const needsReview = current?.state === 'FAILED' || current?.state === 'NEEDS_USER_ACTION';
        // 409 mà stop vẫn chờ xử lý = máy chủ từ chối có lý do (vd. chưa đủ số
        // dư để ký quỹ tiền hàng lúc lấy hàng): hiện đúng lý do thay cho câu
        // "đang chờ đồng bộ"; outbox vẫn tự thử lại sau khi tài xế nạp tiền.
        const rejected = !needsReview && current?.lastHttpStatus === 409 && !!current?.lastError;
        notify(
          needsReview ? 'Cần kiểm tra trước khi hoàn tất' : rejected ? 'Chưa xác nhận được' : 'Đang chờ đồng bộ',
          needsReview
            ? current?.lastError || 'Máy chủ không nhận thao tác. Vui lòng xem lại tuyến và ảnh bằng chứng.'
            : rejected
              ? `${current?.lastError} Ảnh đã được lưu, hệ thống sẽ tự gửi lại.`
              : 'Ảnh và trạng thái đã được lưu trên máy. Hệ thống sẽ thử lại khi có mạng; chỉ xem là hoàn tất sau khi máy chủ xác nhận.',
          [{ text: 'Về trang chủ', onPress: () => navigation.reset({ index: 0, routes: [{ name: 'HomeTabs', params: { screen: 'Home' } }] }) }],
        );
        return;
      }

      // Việc tất toán tiền hàng/escrow diễn ra tự động ở payment-service khi
      // order.delivered tới (xem WalletService.settleOrderDelivery) — không cần
      // tài xế tự gọi API nào thêm ở đây, kể cả khi chọn thu tiền mặt.

      notify('Thành công', isPickup ? 'Đã xác nhận lấy hàng thành công!' : isReturn ? 'Đã xác nhận hoàn hàng về điểm lấy!' : 'Đã xác nhận giao hàng thành công!', [
        {
          text: isPickup ? 'Bắt đầu lộ trình' : 'Về trang chủ',
          onPress: () => {
            if (isPickup) {
              // Return to the existing route instead of stacking another map
              // and location-tracking screen after every pickup.
              navigation.goBack();
            } else {
              navigation.reset({
                index: 0,
                routes: [{ name: 'HomeTabs', params: { screen: 'Home' } }],
              });
            }
          },
        },
      ]);
    } catch (e: any) {
      submitInFlight.current = false;
      // 409 = stop này không còn ở trạng thái chờ xử lý nữa phía server (vd. đã
      // bị huỷ vì doanh nghiệp yêu cầu hoàn hàng ngay trong lúc tài xế đang
      // chụp bằng chứng). Bằng chứng vừa chụp không còn áp dụng được nữa —
      // đừng để tài xế bấm lại vào đúng lỗi này, đưa thẳng về trang chủ.
      if (axios.isAxiosError(e) && e.response?.status === 409) {
        bailToHome('Đơn hàng vừa được cập nhật (có thể đã được yêu cầu hoàn hàng). Vui lòng quay về trang chủ để xem công việc mới nhất.');
      } else if (e instanceof PhotoUnavailableError) {
        // The photo file is gone: drop the stale preview so the driver picks a new one.
        removePhoto();
        Alert.alert('Cần chụp lại ảnh', e.message);
      } else {
        Alert.alert('Lỗi', e.message || 'Không thể lưu bằng chứng.');
      }
    } finally {
      // Keep the action locked after success until the dialog navigates away.
      if (!submitInFlight.current) {
        setIsSubmitting(false);
        confirmedShortage.current = false;
      }
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </PressableScale>
        <Text style={styles.headerTitle}>{isPickup ? 'Bằng chứng lấy hàng' : isReturn ? 'Bằng chứng hoàn hàng' : 'Bằng chứng giao hàng'}</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.infoBanner}>
          <Text style={styles.infoTitle}>Mã vận đơn: {stop.orderCode || stop.orderId}</Text>
          <Text style={styles.infoAddress}>{stop.address}</Text>
        </View>

        {/* Tick từng kiện thực nhận / thực giao */}
        {unitIds.length > 0 && (
          <View style={styles.unitCard}>
            <View style={styles.unitHeader}>
              <Text style={styles.sectionLabelInline}>
                {isPickup ? 'Kiện đã nhận từ shop' : 'Kiện đã giao cho người nhận'} ({checkedUnits.size}/{unitIds.length})
              </Text>
              {isShort && (
                <PressableScale onPress={() => setCheckedUnits(new Set(unitIds))}>
                  <Text style={styles.unitAllLink}>Đủ tất cả</Text>
                </PressableScale>
              )}
            </View>
            {unitIds.map((id, index) => {
              const checked = checkedUnits.has(id);
              const code = stop.packageCodes?.[index] || `Kiện ${index + 1}`;
              const name = stop.packageNames?.[index];
              return (
                <PressableScale key={id} activeOpacity={0.8} onPress={() => toggleUnit(id)} style={styles.unitRow}>
                  <Ionicons
                    name={checked ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={checked ? '#2563EB' : '#DC2626'}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.unitCode, !checked && styles.unitMissing]}>{code}</Text>
                    {!!name && <Text style={styles.unitName}>{name}</Text>}
                  </View>
                  {!isPickup && unitCodValues && unitCodValues[index] > 0 && (
                    <Text style={[styles.unitName, !checked && styles.unitMissing]}>
                      {VND_FORMATTER.format(unitCodValues[index])}đ
                    </Text>
                  )}
                  {!checked && <Text style={styles.unitMissingTag}>THIẾU</Text>}
                </PressableScale>
              );
            })}
            {canceledAtPickup.map((unit) => (
              <View key={unit.id} style={[styles.unitRow, styles.unitCanceledRow]}>
                <Ionicons name="remove-circle-outline" size={22} color="#94A3B8" />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.unitCode, styles.unitCanceled]}>{unit.code}</Text>
                  {!!unit.name && <Text style={[styles.unitName, styles.unitCanceled]}>{unit.name}</Text>}
                </View>
                <Text style={styles.unitCanceledTag}>ĐÃ HUỶ LÚC LẤY</Text>
              </View>
            ))}
            {isShort && (
              <View style={styles.shortageBanner}>
                <Ionicons name="warning" size={18} color="#B45309" />
                <Text style={styles.shortageText}>
                  {isPickup
                    ? `Shop giao thiếu ${missingUnitIds.length} kiện. Kiện thiếu bị huỷ khỏi chuyến; chụp ảnh thấy rõ số kiện đã nhận.`
                    : `Giao thiếu ${missingUnitIds.length} kiện. Chỉ thu tiền hàng của kiện đã giao, thu tiền mặt. Hệ thống sẽ mở hồ sơ thiếu kiện.`}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Photo Upload Area */}
        <Text style={styles.sectionLabel}>Ảnh chụp kiện hàng / người nhận *</Text>
        {imageUri ? (
          <EvidencePhotoPreview uri={imageUri} aspectRatio={imageAspect} lines={stampLines} onRemove={removePhoto} />
        ) : (
          <PressableScale activeOpacity={0.85} onPress={handleTakePhoto} style={styles.photoButton}>
            <Ionicons name="camera" size={32} color="#2563EB" />
            <Text style={styles.photoButtonText}>Chụp ảnh bằng chứng</Text>
            <Text style={styles.photoButtonHint}>Chỉ nhận ảnh chụp trực tiếp, ảnh sẽ được đóng dấu giờ và vị trí</Text>
          </PressableScale>
        )}

        {/* Tổng tiền cần thu — đối chiếu nhanh trước khi chọn cách thu tiền hàng bên dưới */}
        {(needsCollection || needsShippingFeeCash) && !collectsShippingFeeOnly && (
          <View style={styles.totalCollectCard}>
            <Text style={styles.totalCollectLabel}>Tổng tiền cần thu: {VND_FORMATTER.format(totalToCollect)}đ</Text>
            {needsShippingFeeCash && (
              <Text style={styles.totalCollectHint}>
                Gồm {VND_FORMATTER.format(codAmount)}đ tiền hàng{needsCollection ? ' (chọn cách thu bên dưới)' : ''} + {VND_FORMATTER.format(shippingFee)}đ phí ship — phí ship luôn thu tiền mặt, không qua chuyển khoản.
              </Text>
            )}
          </View>
        )}

        {/* Thu tiền hàng — chỉ hiện khi đơn cần thu hộ */}
        {needsCollection && (
          <>
            <Text style={styles.sectionLabel}>
              {collectsShippingFeeOnly
                ? `Thu phí ship (${VND_FORMATTER.format(shippingFee)}đ)`
                : `Thu tiền hàng (${VND_FORMATTER.format(codAmount)}đ)`}
            </Text>
            <View style={styles.collectionRow}>
              <PressableScale
                activeOpacity={0.85}
                onPress={() => setCollectionMethod('CASH')}
                style={[styles.collectionButton, collectionMethod === 'CASH' && styles.collectionButtonActive]}
              >
                <Ionicons name="cash" size={20} color={collectionMethod === 'CASH' ? '#FFFFFF' : '#334155'} />
                <Text style={[styles.collectionButtonText, collectionMethod === 'CASH' && styles.collectionButtonTextActive]}>
                  Khách trả tiền mặt
                </Text>
              </PressableScale>
              {!isShort && (
              <PressableScale
                activeOpacity={0.85}
                onPress={() => handleChooseQr()}
                style={[styles.collectionButton, collectionMethod === 'QR' && styles.collectionButtonActive]}
              >
                <Ionicons name="qr-code" size={20} color={collectionMethod === 'QR' ? '#FFFFFF' : '#334155'} />
                <Text style={[styles.collectionButtonText, collectionMethod === 'QR' && styles.collectionButtonTextActive]}>
                  Khách chuyển khoản
                </Text>
              </PressableScale>
              )}
            </View>

            {collectionMethod === 'QR' && (
              <View style={styles.qrCard}>
                {isLoadingQr ? (
                  <ActivityIndicator color="#2563EB" />
                ) : qrData ? (
                  <>
                    <Image source={{ uri: qrData.qrImageUrl }} style={styles.qrImage} />

                    {/* Thông tin chuyển khoản để khách đối chiếu với màn xác nhận trong app ngân hàng sau khi quét. */}
                    <View style={styles.qrInfo}>
                      {[
                        ['Số tiền', `${VND_FORMATTER.format(qrData.amount)}đ`],
                        ['Ngân hàng', qrData.bankName],
                        ['Chủ tài khoản', qrData.accountHolder],
                        ['Số tài khoản', qrData.accountNumber],
                        ['Nội dung CK', qrData.transferContent],
                        ['Mã đơn', qrData.orderCode],
                      ]
                        .filter(([, value]) => !!value)
                        .map(([label, value], index) => (
                          <View key={label} style={[styles.qrInfoRow, index > 0 && styles.qrInfoRowDivider]}>
                            <Text style={styles.qrInfoLabel}>{label}</Text>
                            <Text
                              style={[
                                styles.qrInfoValue,
                                label === 'Số tiền' && styles.qrInfoValueStrong,
                                (label === 'Số tài khoản' || label === 'Nội dung CK') && styles.qrInfoValueMono,
                              ]}
                              selectable
                            >
                              {value}
                            </Text>
                          </View>
                        ))}
                    </View>

                    <SaveQrButton qrImageUrl={qrData.qrImageUrl} name={stop.orderCode || stop.orderId} />
                    <Text style={styles.qrHint}>Đưa mã này cho khách quét chuyển khoản {VND_FORMATTER.format(qrData.amount)}đ.</Text>

                    {qrRemainingMs !== null && (
                      isQrExpired ? (
                        <>
                          <Text style={styles.qrExpiredText}>
                            Mã đã hết hạn. Tạo mã mới trước khi khách chuyển khoản.
                          </Text>
                          <PressableScale
                            activeOpacity={0.85}
                            onPress={() => handleChooseQr(true)}
                            disabled={isLoadingQr}
                            style={styles.qrRegenerateButton}
                          >
                            <Ionicons name="refresh" size={16} color="#FFFFFF" />
                            <Text style={styles.qrRegenerateText}>Tạo mã mới</Text>
                          </PressableScale>
                        </>
                      ) : (
                        <Text style={styles.qrExpiryText}>
                          Mã hết hạn sau <Text style={styles.qrExpiryTime}>{formatCountdown(qrRemainingMs)}</Text>
                        </Text>
                      )
                    )}

                    {isQrPaid ? (
                      <View style={styles.qrStatusRowSuccess}>
                        <Ionicons name="checkmark-circle" size={16} color="#15803D" />
                        <Text style={styles.qrStatusTextSuccess}>Đã nhận được tiền chuyển khoản.</Text>
                      </View>
                    ) : (
                      <View style={styles.qrStatusRowPending}>
                        <ActivityIndicator size="small" color="#B45309" />
                        <Text style={styles.qrStatusTextPending}>Đang chờ khách chuyển khoản...</Text>
                      </View>
                    )}
                  </>
                ) : (
                  <Text style={styles.qrHint}>Không tạo được mã QR, thử lại hoặc chọn thu tiền mặt.</Text>
                )}
              </View>
            )}
          </>
        )}

        {/* Note / Recipient Input */}
        <Text style={styles.sectionLabel}>GHI CHÚ (NẾU CÓ)</Text>
        <TextInput
          style={styles.textInput}
          placeholder={isPickup ? "Ghi chú tình trạng hàng hoá khi lấy..." : "Nhập tên người nhận trực tiếp hoặc ghi chú (nếu có)..."}
          value={recipientNote}
          onChangeText={setRecipientNote}
          multiline
          numberOfLines={3}
        />

        {/* Submit Button */}
        {/* isLoadingQr phải chặn nút này: collectionMethod đã set 'QR' ngay khi
            bấm chọn, trước khi request tạo QR (và bản ghi PENDING chờ chuyển
            khoản ở payment-service) chạy xong. Bấm Hoàn tất quá nhanh trước đó
            có thể khiến order.delivered tới trước bản ghi PENDING, khiến hệ
            thống tưởng chưa xử lý QR và tự trừ tiền từ ví tài xế.
            waitingForQrPayment chặn thêm: chọn QR mới chỉ là Ý ĐỊNH thu qua
            chuyển khoản, không phải bằng chứng tiền đã về — nút chỉ mở khi vòng
            poll ở trên xác nhận webhook Sepay đã khớp giao dịch (isQrPaid).
            Tài xế vẫn có thể đổi lại "Khách trả tiền mặt" bất cứ lúc nào nếu
            khách không chuyển khoản được, để không bị kẹt màn hình. */}
        <PressableScale
          activeOpacity={0.85}
          onPress={handleSubmitPOD}
          disabled={isSubmitting || isLoadingQr || !imageUri || (needsCollection && !collectionMethod) || waitingForQrPayment}
          style={[styles.submitButton, (!imageUri || isSubmitting || isLoadingQr || (needsCollection && !collectionMethod) || waitingForQrPayment) && styles.submitButtonDisabled]}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="checkmark-done" size={20} color="#FFFFFF" />
              <Text style={styles.submitButtonText}>{isPickup ? 'Hoàn tất và xác nhận lấy hàng' : isReturn ? 'Hoàn tất và xác nhận hoàn hàng' : 'Hoàn tất và xác nhận giao hàng'}</Text>
            </>
          )}
        </PressableScale>

        {waitingForQrPayment && (
          <Text style={styles.waitingHint}>
            Đang chờ khách chuyển khoản xong mới bấm hoàn tất được. Nếu khách trả tiền mặt, hãy chọn lại "Khách trả tiền mặt" ở trên.
          </Text>
        )}

        {/* Khách đã chuyển khoản tiền hàng thì không thể là "không có người nhận". */}
        {isCodEligible && !isQrPaid && (
          <PressableScale
            activeOpacity={0.85}
            onPress={() => navigation.navigate('FailedDelivery', { stop })}
            disabled={isSubmitting}
            style={styles.failedLinkButton}
          >
            <Ionicons name="close-circle-outline" size={18} color="#B91C1C" />
            <Text style={styles.failedLinkText}>Không giao được (không có người nhận...)</Text>
          </PressableScale>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  unitCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 8,
  },
  unitHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionLabelInline: { fontSize: 13, fontWeight: '800', color: '#334155' },
  unitAllLink: { fontSize: 13, fontWeight: '700', color: '#2563EB' },
  unitRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  unitCode: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  unitName: { fontSize: 12, color: '#64748B' },
  unitMissing: { color: '#DC2626', textDecorationLine: 'line-through' },
  unitCanceledRow: { opacity: 0.7 },
  unitCanceled: { color: '#94A3B8', textDecorationLine: 'line-through' },
  unitCanceledTag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    backgroundColor: '#E2E8F0',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  unitMissingTag: {
    fontSize: 11,
    fontWeight: '800',
    color: '#DC2626',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  shortageBanner: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  shortageText: { flex: 1, fontSize: 13, color: '#92400E', lineHeight: 18 },
  failedLinkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FFFFFF',
  },
  failedLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#B91C1C',
  },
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
    gap: 16,
  },
  infoBanner: {
    backgroundColor: '#EFF6FF',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  infoTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E40AF',
  },
  infoAddress: {
    fontSize: 12,
    color: '#3B82F6',
    marginTop: 3,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.4,
  },
  photoButton: {
    height: 120,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  photoButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  photoButtonHint: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 12,
    fontSize: 13,
    color: '#0F172A',
    minHeight: 80,
    textAlignVertical: 'top',
  },
  submitButton: {
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 16,
    gap: 8,
    marginTop: 10,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  submitButtonDisabled: {
    backgroundColor: '#9CA3AF',
    shadowOpacity: 0,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  totalCollectCard: {
    backgroundColor: '#FFF7ED',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FED7AA',
    padding: 14,
    gap: 4,
  },
  totalCollectLabel: {
    fontSize: 16,
    fontWeight: '800',
    color: '#9A3412',
  },
  totalCollectHint: {
    fontSize: 12,
    fontWeight: '600',
    color: '#C2410C',
  },
  collectionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  collectionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  collectionButtonActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  collectionButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  collectionButtonTextActive: {
    color: '#FFFFFF',
  },
  qrCard: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 16,
    gap: 10,
  },
  qrImage: {
    width: 180,
    height: 180,
    resizeMode: 'contain',
  },
  qrInfo: {
    alignSelf: 'stretch',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  qrInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  qrInfoRowDivider: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  qrInfoLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  qrInfoValue: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: 'bold',
    color: '#0F172A',
    textAlign: 'right',
  },
  qrInfoValueStrong: {
    fontSize: 15,
    color: '#2563EB',
  },
  qrInfoValueMono: {
    fontFamily: 'monospace',
  },
  qrHint: {
    fontSize: 12,
    color: '#475569',
    textAlign: 'center',
  },
  qrExpiryText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
  qrExpiryTime: {
    fontWeight: '800',
    color: '#0F172A',
    fontFamily: 'monospace',
  },
  qrExpiredText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
    textAlign: 'center',
  },
  qrRegenerateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'center',
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: '#2563EB',
  },
  qrRegenerateText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  qrStatusRowPending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  qrStatusTextPending: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
  qrStatusRowSuccess: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  qrStatusTextSuccess: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  waitingHint: {
    fontSize: 12,
    color: '#B45309',
    textAlign: 'center',
    marginTop: -4,
  },
});
