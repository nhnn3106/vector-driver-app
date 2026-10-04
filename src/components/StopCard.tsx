import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DriverRatingReceived, ManifestStop } from '../types';
import { StarRow } from './StarRow';
import { summarizePackageNames } from '../utils/packageNames';
import { stopCargoFlags, summarizeCargoFlags } from '../utils/cargoFlags';

interface StopCardProps {
  stop: ManifestStop;
  isCurrent?: boolean;
  /** Stop vừa được thêm / dời thứ tự sau khi nhận đơn ghép. */
  changeBadge?: 'NEW' | 'MOVED';
  onPress?: () => void;
  /** Đánh giá doanh nghiệp để lại cho đơn này (chỉ có ở điểm giao đã xong). */
  rating?: DriverRatingReceived;
}

export const StopCard: React.FC<StopCardProps> = ({ stop, isCurrent, changeBadge, onPress, rating }) => {
  const isPickup = stop.stopType === 'PICKUP';
  const isReturn = stop.stopType === 'RETURN';
  const isCompleted = stop.status === 'COMPLETED';
  const packageSummary = summarizePackageNames(stop.packageNames);
  const cargoSummary = summarizeCargoFlags(stopCargoFlags(stop));
  const isFailed = stop.status === 'FAILED';
  const isCanceled = stop.status === 'CANCELED';

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[
        styles.card,
        isCurrent && styles.cardCurrent,
        (isCompleted || isCanceled) && styles.cardCompleted,
      ]}
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View
            style={[
              styles.sequenceBadge,
              isPickup ? styles.sequencePickup : styles.sequenceDelivery,
              (isCompleted || isCanceled) && styles.sequenceCompleted,
            ]}
          >
            {isCompleted ? (
              <Ionicons name="checkmark" size={14} color="#FFFFFF" />
            ) : isCanceled ? (
              <Ionicons name="close" size={14} color="#FFFFFF" />
            ) : (
              <Text style={styles.sequenceText}>{stop.sequenceOrder}</Text>
            )}
          </View>

          <View style={styles.headerText}>
            <View style={styles.typeRow}>
              <Text
                style={[
                  styles.typeText,
                  isPickup ? styles.typePickup : styles.typeDelivery,
                ]}
              >
                {isPickup ? '📦 LẤY HÀNG (PICKUP)' : isReturn ? '↩️ HOÀN HÀNG (RETURN)' : '🏠 GIAO HÀNG (DELIVERY)'}
              </Text>
              {isCurrent && (
                <View style={styles.currentBadge}>
                  <Text style={styles.currentBadgeText}>CHẶNG HIỆN TẠI</Text>
                </View>
              )}
              {changeBadge && (
                <View style={[styles.changeBadge, changeBadge === 'NEW' ? styles.changeBadgeNew : styles.changeBadgeMoved]}>
                  <Text style={[styles.changeBadgeText, changeBadge === 'NEW' ? styles.changeBadgeNewText : styles.changeBadgeMovedText]}>
                    {changeBadge === 'NEW' ? 'MỚI' : 'ĐỔI THỨ TỰ'}
                  </Text>
                </View>
              )}
            </View>
            {stop.orderCode && (
              <Text style={styles.orderCode}>Mã đơn: {stop.orderCode}</Text>
            )}
            {packageSummary && (
              <Text style={styles.packageNames} numberOfLines={2}>Kiện: {packageSummary}</Text>
            )}
            {cargoSummary && (
              <Text style={styles.cargoFlags} numberOfLines={2}>⚠ {cargoSummary}</Text>
            )}
            {rating && (
              <View style={styles.ratingRow}>
                <StarRow value={rating.stars} size={12} />
                {rating.comment ? (
                  <Text style={styles.ratingComment} numberOfLines={2}>“{rating.comment}”</Text>
                ) : null}
              </View>
            )}
          </View>
        </View>

        <View
          style={[
            styles.statusBadge,
            isCompleted
              ? styles.statusCompleted
              : isCanceled
              ? styles.statusCanceled
              : isFailed
              ? styles.statusFailed
              : isCurrent
              ? styles.statusActive
              : styles.statusPending,
          ]}
        >
          <Text
            style={[
              styles.statusText,
              isCompleted
                ? styles.statusTextCompleted
                : isCanceled
                ? styles.statusTextCanceled
                : isFailed
                ? styles.statusTextFailed
                : isCurrent
                ? styles.statusTextActive
                : styles.statusTextPending,
            ]}
          >
            {isCompleted
              ? 'ĐÃ XONG'
              : isCanceled
              ? 'ĐÃ HUỶ'
              : isFailed
              ? 'THẤT BẠI'
              : isCurrent
              ? 'ĐANG TỚI'
              : 'CHỜ ĐẾN LƯỢT'}
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.addressRow}>
          <Ionicons
            name="location-sharp"
            size={16}
            color={isPickup ? '#059669' : '#EA580C'}
            style={styles.locationIcon}
          />
          <Text style={styles.addressText} numberOfLines={2}>
            {stop.address || 'Địa chỉ điểm dừng'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  ratingRow: {
    marginTop: 4,
    gap: 2,
  },
  ratingComment: {
    fontSize: 11,
    color: '#64748B',
    fontStyle: 'italic',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginVertical: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  cardCurrent: {
    borderColor: '#2563EB',
    borderWidth: 2,
    backgroundColor: '#F8FAFC',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  cardCompleted: {
    backgroundColor: '#FAFAFA',
    borderColor: '#E5E7EB',
    opacity: 0.8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  sequenceBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  sequencePickup: {
    backgroundColor: '#10B981',
  },
  sequenceDelivery: {
    backgroundColor: '#F97316',
  },
  sequenceCompleted: {
    backgroundColor: '#6B7280',
  },
  sequenceText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  headerText: {
    flex: 1,
  },
  typeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  typeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  typePickup: {
    color: '#059669',
  },
  typeDelivery: {
    color: '#EA580C',
  },
  currentBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  currentBadgeText: {
    color: '#1D4ED8',
    fontSize: 9,
    fontWeight: '700',
  },
  changeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  changeBadgeNew: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  changeBadgeMoved: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  changeBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  changeBadgeNewText: {
    color: '#047857',
  },
  changeBadgeMovedText: {
    color: '#B45309',
  },
  orderCode: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  packageNames: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E3A8A',
    marginTop: 2,
  },
  cargoFlags: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusPending: {
    backgroundColor: '#F3F4F6',
  },
  statusActive: {
    backgroundColor: '#DBEAFE',
  },
  statusCompleted: {
    backgroundColor: '#D1FAE5',
  },
  statusFailed: {
    backgroundColor: '#FEE2E2',
  },
  statusCanceled: {
    backgroundColor: '#E5E7EB',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  statusTextPending: {
    color: '#6B7280',
  },
  statusTextActive: {
    color: '#1E40AF',
  },
  statusTextCompleted: {
    color: '#065F46',
  },
  statusTextFailed: {
    color: '#991B1B',
  },
  statusTextCanceled: {
    color: '#4B5563',
  },
  body: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  locationIcon: {
    marginTop: 2,
    marginRight: 6,
  },
  addressText: {
    fontSize: 12,
    color: '#374151',
    lineHeight: 18,
    flex: 1,
  },
});
