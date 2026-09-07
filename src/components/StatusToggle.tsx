import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { DriverStatus } from '../types';

interface StatusToggleProps {
  status: DriverStatus;
  onStatusChange: (status: DriverStatus) => void;
}

export const StatusToggle: React.FC<StatusToggleProps> = ({ status, onStatusChange }) => {
  const isOnline = status === 'AVAILABLE';
  // fleet-service rejects any status change while INCIDENT is open (only ops
  // resolving the incident can clear it) — the toggle must not invite a tap
  // that will just fail, right after a driver has had an accident.
  const isLockedByIncident = status === 'INCIDENT';

  if (isLockedByIncident) {
    return (
      <View style={styles.container}>
        <View style={[styles.button, styles.buttonIncident]}>
          <View style={[styles.dot, styles.dotIncident]} />
          <Text style={[styles.text, styles.textIncident]}>
            ĐANG XỬ LÝ SỰ CỐ — LIÊN HỆ TỔNG ĐÀI ĐỂ MỞ LẠI
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onStatusChange(isOnline ? 'OFFLINE' : 'AVAILABLE')}
        style={[styles.button, isOnline ? styles.buttonOnline : styles.buttonOffline]}
      >
        <View style={[styles.dot, isOnline ? styles.dotOnline : styles.dotOffline]} />
        <Text style={[styles.text, isOnline ? styles.textOnline : styles.textOffline]}>
          {isOnline ? 'ĐANG TRỰC TUYẾN (SẴN SÀNG NHẬN ĐƠN)' : 'ĐANG NGHỈ (CHƯA NHẬN ĐƠN)'}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 8,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  buttonOnline: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
  },
  buttonOffline: {
    backgroundColor: '#F3F4F6',
    borderColor: '#D1D5DB',
  },
  buttonIncident: {
    backgroundColor: '#FEF2F2',
    borderColor: '#EF4444',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  dotOnline: {
    backgroundColor: '#10B981',
  },
  dotOffline: {
    backgroundColor: '#9CA3AF',
  },
  dotIncident: {
    backgroundColor: '#EF4444',
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  textOnline: {
    color: '#065F46',
  },
  textOffline: {
    color: '#4B5563',
  },
  textIncident: {
    color: '#B91C1C',
  },
});
