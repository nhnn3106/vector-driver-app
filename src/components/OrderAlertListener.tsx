import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import axios from 'axios';
import { dispatchApi } from '../api/dispatchApi';
import { useAuthStore } from '../store/useAuthStore';
import { useTaskStore } from '../store/useTaskStore';
import { useWalletStore } from '../store/useWalletStore';
import { dispatchSocketService } from '../services/DispatchSocketService';

export function OrderAlertListener() {
  const { driver, driverStatus, token } = useAuthStore();
  const {
    addonOffer,
    setAddonOffer,
    loadPendingAddonOffer,
    acceptAddonOffer,
    rejectAddonOffer,
    fetchDriverManifests,
  } = useTaskStore();
  const [offeredManifest, setOfferedManifest] = useState<any>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(0);

  useEffect(() => {
    if (!driver?.id || driverStatus === 'OFFLINE') {
      dispatchSocketService.disconnect();
      setAddonOffer(null);
      return undefined;
    }

    // A freelancer must stay connected while BUSY; add-on offers are sent to
    // the driver who already owns an active route.
    dispatchSocketService.connect(driver.id, token);
    void loadPendingAddonOffer(driver.id);

    const unsubscribeManifest = dispatchSocketService.onManifestOffered((manifest) => {
      setOfferedManifest(manifest);
    });
    const unsubscribeAddon = dispatchSocketService.onManifestAddonOffered((offer) => {
      setAddonOffer(offer);
    });
    const unsubscribeResolved = dispatchSocketService.onManifestAddonResolved(() => {
      setAddonOffer(null);
    });
    const unsubscribeUpdated = dispatchSocketService.onManifestUpdated(() => {
      void fetchDriverManifests(driver.id, true);
    });

    return () => {
      unsubscribeManifest();
      unsubscribeAddon();
      unsubscribeResolved();
      unsubscribeUpdated();
      dispatchSocketService.disconnect();
    };
  }, [driver?.id, driverStatus, token]);

  useEffect(() => {
    // Backend auto-expires an unanswered offer after MANIFEST_OFFER_TIMEOUT_SECONDS
    // (offerExpiresAt on the manifest itself). Without a client-side countdown the
    // modal stayed open forever and accept/reject kept hitting 409 after expiry.
    const expiresAt = addonOffer?.expiresAt ?? offeredManifest?.offerExpiresAt;
    if (!expiresAt) {
      setSecondsRemaining(0);
      return undefined;
    }

    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setSecondsRemaining(remaining);
      if (remaining === 0) {
        setAddonOffer(null);
        setOfferedManifest(null);
      }
    };

    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);
    return () => clearInterval(timer);
  }, [addonOffer?.id, addonOffer?.expiresAt, offeredManifest?.id, offeredManifest?.offerExpiresAt]);

  // 409 gộp chung nhiều lý do khác nhau ở backend (đơn đã hết hạn/bị nhận mất
  // LẪN không đủ số dư ký quỹ — xem assertDriverEscrowAffordable ở
  // dispatch.service.ts). Trước đây mọi lỗi non-409 bị nuốt im lặng và 409
  // chỉ đóng modal mà không nói lý do, khiến tài xế thấy "báo lỗi rồi im
  // luôn" khi không đủ tiền ký quỹ. Luôn hiện message thật từ backend.
  const extractErrorMessage = (error: unknown, fallback: string): string => {
    if (axios.isAxiosError(error)) {
      const data = error.response?.data as { message?: string } | undefined;
      if (data?.message) return data.message;
    }
    return fallback;
  };

  const handleAcceptManifest = async () => {
    if (!offeredManifest || !driver?.id) return;
    setIsProcessing(true);
    try {
      await dispatchApi.acceptManifest(offeredManifest.id);
      // Nhận đơn ở đây gọi thẳng dispatchApi (không qua useTaskStore.acceptManifest)
      // nên phải tự bật dò ví: escrow tiền hàng bị giữ vài giây sau đó, đợi
      // vòng poll 20s thì hoạt ảnh trừ tiền hiện ra quá trễ.
      useWalletStore.getState().watchWalletChange(driver.userId || driver.id);
      await fetchDriverManifests(driver.id, true);
      setOfferedManifest(null);
    } catch (error) {
      console.error('Accept manifest error', error);
      Alert.alert('Không thể nhận đơn', extractErrorMessage(error, 'Đã có lỗi xảy ra, vui lòng thử lại.'));
      // 409 = manifest already left OFFERED status (auto-expired, resolved
      // from another session, or rejected for insufficient escrow balance) —
      // the offer is stale either way, not a retryable failure. Leaving the
      // modal open just makes the driver retry into the same 409.
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        setOfferedManifest(null);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRejectManifest = async () => {
    if (!offeredManifest || !driver?.id) return;
    setIsProcessing(true);
    try {
      await dispatchApi.rejectManifest(offeredManifest.id);
      await fetchDriverManifests(driver.id, true);
      setOfferedManifest(null);
    } catch (error) {
      console.error('Reject manifest error', error);
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        setOfferedManifest(null);
      } else {
        Alert.alert('Không thể từ chối đơn', extractErrorMessage(error, 'Đã có lỗi xảy ra, vui lòng thử lại.'));
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAcceptAddon = async () => {
    if (!addonOffer || !driver?.id) return;
    setIsProcessing(true);
    try {
      await acceptAddonOffer(addonOffer.id, driver.id);
    } catch (error) {
      console.error('Accept add-on error', error);
      Alert.alert('Không thể nhận đơn', extractErrorMessage(error, 'Đã có lỗi xảy ra, vui lòng thử lại.'));
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        setAddonOffer(null);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRejectAddon = async () => {
    if (!addonOffer || !driver?.id) return;
    setIsProcessing(true);
    try {
      await rejectAddonOffer(addonOffer.id, driver.id);
    } catch (error) {
      console.error('Reject add-on error', error);
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        setAddonOffer(null);
      } else {
        Alert.alert('Không thể từ chối đơn', extractErrorMessage(error, 'Đã có lỗi xảy ra, vui lòng thử lại.'));
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const isAddon = !offeredManifest && !!addonOffer;
  if (!offeredManifest && !addonOffer) return null;

  // Socket payloads can outlive a backend deployment. Guard every optional
  // collection so an incomplete add-on offer cannot crash the entire app.
  const newOrderIds = Array.isArray(addonOffer?.newOrderIds) ? addonOffer.newOrderIds : [];
  const proposedStops = Array.isArray(addonOffer?.proposedStops) ? addonOffer.proposedStops : [];
  const newStops = proposedStops.filter((stop) => newOrderIds.includes(stop.orderId));
  const pickupAddress = newStops.find((stop) => stop.type === 'PICKUP')?.address;
  const deliveryAddress = newStops.find((stop) => stop.type === 'DELIVERY')?.address;
  const additionalDistance = addonOffer?.proposedMetrics?.additionalDistanceKm;
  const additionalMinutes = addonOffer?.proposedMetrics?.additionalMinutes;
  const hasAdditionalDistance = Number.isFinite(additionalDistance);
  const hasAdditionalMinutes = Number.isFinite(additionalMinutes);
  const totalWeightKg = addonOffer?.proposedMetrics?.totalWeightKg;
  const weightUtilizationPercent = addonOffer?.proposedMetrics?.weightUtilizationPercent;
  const totalVolumeCbm = addonOffer?.proposedMetrics?.totalVolumeCbm;
  const volumeUtilizationPercent = addonOffer?.proposedMetrics?.volumeUtilizationPercent;
  const hasWeightInfo = Number.isFinite(totalWeightKg) && Number.isFinite(weightUtilizationPercent);
  const hasVolumeInfo = Number.isFinite(totalVolumeCbm) && Number.isFinite(volumeUtilizationPercent);

  // declaredValue/shippingFee are duplicated on both the PICKUP and DELIVERY
  // stop of the same order (see dispatcher-service buildStopSnapshots), so
  // only PICKUP stops are summed to avoid double-counting.
  const offeredManifestStops = Array.isArray(offeredManifest?.stops) ? offeredManifest.stops : [];
  const offeredPickupStops = offeredManifestStops.filter((stop: any) => stop.stopType === 'PICKUP');
  const offeredUnitIds = new Set<string>(
    offeredPickupStops.flatMap((stop: any) =>
      Array.isArray(stop.shipmentUnitIds) ? stop.shipmentUnitIds : [],
    ),
  );
  const offeredUnitCount = offeredUnitIds.size || offeredPickupStops.length;
  const offeredStopCount = new Set(
    offeredManifestStops.map((stop: any) => {
      const location = Number.isFinite(stop.lat) && Number.isFinite(stop.lng)
        ? `${Number(stop.lat).toFixed(5)}:${Number(stop.lng).toFixed(5)}`
        : String(stop.address || stop.id).trim().toLowerCase();
      return `${stop.stopType}:${location}`;
    }),
  ).size;
  const addonPickupStops = newStops.filter((stop) => stop.type === 'PICKUP');
  const pickupStopsForMoney = isAddon
    ? addonPickupStops
    : offeredManifestStops.filter((stop: any) => stop.stopType === 'PICKUP');
  const totalDeclaredValue = pickupStopsForMoney.reduce(
    (sum: number, stop: any) => sum + (Number(stop.declaredValue) || 0),
    0,
  );
  const totalShippingFee = pickupStopsForMoney.reduce(
    (sum: number, stop: any) => sum + (Number(stop.shippingFee) || 0),
    0,
  );
  const PLATFORM_FEE_RATE = 0.1; // matches CashflowAllocationService.DEFAULT_PLATFORM_FEE_RATE
  const estimatedDriverEarning = Math.round(totalShippingFee * (1 - PLATFORM_FEE_RATE));
  const formatVnd = (value: number) => `${value.toLocaleString('vi-VN')}đ`;

  return (
    <Modal visible transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.container}>
          {isAddon ? (
            <>
              <Text style={styles.title}>ĐƠN GHÉP MỚI</Text>
              <Text style={styles.text}>Bạn có {newOrderIds.length} đơn tiện đường.</Text>
              {pickupAddress && <Text style={styles.text}>Lấy hàng: {pickupAddress}</Text>}
              {deliveryAddress && <Text style={styles.text}>Giao hàng: {deliveryAddress}</Text>}
              <Text style={styles.text}>
                Thay đổi lộ trình: {hasAdditionalDistance ? `${additionalDistance! >= 0 ? '+' : ''}${additionalDistance!.toFixed(1)} km` : '--'}, {hasAdditionalMinutes ? `${additionalMinutes! >= 0 ? '+' : ''}${additionalMinutes!} phút` : '--'}
              </Text>
              {hasWeightInfo && (
                <Text style={styles.text}>
                  Tải trọng: {totalWeightKg}kg ({weightUtilizationPercent}%)
                </Text>
              )}
              {hasVolumeInfo && (
                <Text style={styles.text}>
                  Thể tích: {totalVolumeCbm}m³ ({volumeUtilizationPercent}%)
                </Text>
              )}
              {totalDeclaredValue > 0 && (
                <Text style={[styles.text, styles.depositText]}>
                  Cần ký quỹ thêm: {formatVnd(totalDeclaredValue)}
                </Text>
              )}
              {totalShippingFee > 0 && (
                <Text style={[styles.text, styles.earningText]}>
                  Bạn sẽ nhận thêm: {formatVnd(estimatedDriverEarning)} (đã trừ phí nền tảng)
                </Text>
              )}
              <Text style={styles.notice}>Lộ trình hiện tại chỉ được cập nhật sau khi bạn chấp nhận.</Text>
              <Text style={styles.countdown}>Hết hạn sau: {secondsRemaining}s</Text>
            </>
          ) : (
            <>
              <Text style={styles.title}>ĐƠN HÀNG MỚI!</Text>
              <Text style={styles.text}>Mã lộ trình: {offeredManifest.manifestCode}</Text>
              <Text style={styles.text}>
                {offeredUnitCount} kiện · {offeredStopCount} điểm dừng
              </Text>
              <Text style={styles.text}>Quãng đường: {offeredManifest.totalDistanceKm.toFixed(1)} km</Text>
              {totalDeclaredValue > 0 && (
                <Text style={[styles.text, styles.depositText]}>
                  Cần ký quỹ: {formatVnd(totalDeclaredValue)}
                </Text>
              )}
              {totalShippingFee > 0 && (
                <Text style={[styles.text, styles.earningText]}>
                  Bạn sẽ nhận được: {formatVnd(estimatedDriverEarning)} (đã trừ phí nền tảng)
                </Text>
              )}
              <Text style={styles.countdown}>Hết hạn sau: {secondsRemaining}s</Text>
            </>
          )}

          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[styles.button, styles.btnReject]}
              onPress={isAddon ? handleRejectAddon : handleRejectManifest}
              disabled={isProcessing}
            >
              <Text style={[styles.btnText, styles.rejectText]}>Từ chối</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.btnAccept]}
              onPress={isAddon ? handleAcceptAddon : handleAcceptManifest}
              disabled={isProcessing}
            >
              {isProcessing ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Chấp nhận</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    width: '85%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0056D2',
    textAlign: 'center',
    marginBottom: 16,
  },
  text: {
    fontSize: 16,
    marginBottom: 8,
    color: '#333',
  },
  notice: {
    fontSize: 14,
    color: '#475569',
    marginTop: 6,
  },
  depositText: {
    color: '#DC2626',
    fontWeight: '600',
  },
  earningText: {
    color: '#00A651',
    fontWeight: '600',
  },
  countdown: {
    fontSize: 16,
    color: '#DC2626',
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 14,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 24,
  },
  button: {
    flex: 1,
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 8,
  },
  btnReject: {
    backgroundColor: '#E2E8F0',
  },
  btnAccept: {
    backgroundColor: '#00D26A',
  },
  btnText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  rejectText: {
    color: '#334155',
  },
});
