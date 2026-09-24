import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

/** Hàng 5 sao chỉ để xem; hỗ trợ nửa sao cho điểm trung bình. */
export const StarRow = ({ value, size = 14 }: { value: number; size?: number }) => (
  <View style={{ flexDirection: 'row', gap: 1 }} accessibilityLabel={`${value} trên 5 sao`}>
    {[1, 2, 3, 4, 5].map((star) => {
      const name = value >= star ? 'star' : value >= star - 0.5 ? 'star-half' : 'star-outline';
      return (
        <Ionicons
          key={star}
          name={name}
          size={size}
          color={value >= star - 0.5 ? '#F59E0B' : '#CBD5E1'}
        />
      );
    })}
  </View>
);
