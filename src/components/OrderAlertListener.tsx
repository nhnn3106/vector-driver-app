import React, { useEffect, useState } from 'react';
import { View, Text, Modal, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useAuthStore } from '../store/useAuthStore';
import { dispatchSocketService } from '../services/DispatchSocketService';
import { dispatchApi } from '../api/dispatchApi';

export function OrderAlertListener() {
  const { driver, driverStatus } = useAuthStore();
  const [offeredManifest, setOfferedManifest] = useState<any>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    // Only connect when driver is AVAILABLE
    if (driver?.id && driverStatus === 'AVAILABLE') {
      dispatchSocketService.connect(driver.id);
    } else {
      dispatchSocketService.disconnect();
    }

    const unsubscribe = dispatchSocketService.onManifestOffered((manifest) => {
      setOfferedManifest(manifest);
    });

    return () => {
      unsubscribe();
      dispatchSocketService.disconnect();
    };
  }, [driver?.id, driverStatus]);

  const handleAccept = async () => {
    if (!offeredManifest) return;
    setIsProcessing(true);
    try {
      await dispatchApi.acceptManifest(offeredManifest.id);
      setOfferedManifest(null);
      // Here we might navigate to Manifest Detail or change status
    } catch (e) {
      console.error('Accept error', e);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!offeredManifest) return;
    setIsProcessing(true);
    try {
      await dispatchApi.rejectManifest(offeredManifest.id);
      setOfferedManifest(null);
    } catch (e) {
      console.error('Reject error', e);
    } finally {
      setIsProcessing(false);
    }
  };

  if (!offeredManifest) return null;

  return (
    <Modal visible transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.container}>
          <Text style={styles.title}>ĐƠN HÀNG MỚI!</Text>
          <Text style={styles.text}>Mã lộ trình: {offeredManifest.manifestCode}</Text>
          <Text style={styles.text}>Số lượng đơn: {offeredManifest.totalOrders}</Text>
          <Text style={styles.text}>Quãng đường: {offeredManifest.totalDistanceKm.toFixed(1)} km</Text>

          <View style={styles.buttonRow}>
            <TouchableOpacity style={[styles.button, styles.btnReject]} onPress={handleReject} disabled={isProcessing}>
              <Text style={styles.btnText}>Từ chối</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.button, styles.btnAccept]} onPress={handleAccept} disabled={isProcessing}>
              {isProcessing ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Nhận đơn</Text>}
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
});
