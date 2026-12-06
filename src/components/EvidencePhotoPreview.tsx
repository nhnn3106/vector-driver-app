import React, { useState } from 'react';
import { Image, LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PressableScale } from './motion/PressableScale';

type Props = {
  uri: string;
  /** Rộng / cao của ảnh vừa chụp; thiếu thì coi như ảnh dọc 3:4. */
  aspectRatio?: number | null;
  lines: string[];
  onRemove?: () => void;
};

/**
 * Xem trước ảnh bằng chứng kèm khối chữ ở góc dưới trái, cùng tỉ lệ cỡ chữ với
 * bản storage-service vẽ (EvidenceStampRenderer: cỡ chữ = 2,8% cạnh ngắn).
 * Ảnh gửi đi do máy chủ đóng dấu, đây chỉ là bản xem trước.
 */
export const EvidencePhotoPreview = ({ uri, aspectRatio, lines, onRemove }: Props) => {
  const ratio = aspectRatio && Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 3 / 4;
  const [width, setWidth] = useState(0);
  const height = width / ratio;
  const fontSize = Math.max(7, Math.min(width, height) * 0.028);
  const padding = fontSize * 0.6;
  const margin = fontSize * 0.8;

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  return (
    <View>
      <View style={[styles.frame, { aspectRatio: ratio }]} onLayout={onLayout}>
        <Image source={{ uri }} style={styles.image} />
        {width > 0 && (
          <View
            style={[
              styles.stamp,
              { left: margin, bottom: margin, padding, borderRadius: padding / 2, maxWidth: width * 0.92 - margin },
            ]}
          >
            {lines.map((line, index) => (
              <Text
                key={index}
                style={[
                  styles.line,
                  { fontSize, lineHeight: fontSize * 1.25 },
                  index === 0 && styles.title,
                ]}
              >
                {line}
              </Text>
            ))}
          </View>
        )}
        {onRemove && (
          <PressableScale onPress={onRemove} style={styles.removeButton}>
            <Ionicons name="trash" size={18} color="#FFFFFF" />
          </PressableScale>
        )}
      </View>
      <Text style={styles.caption}>
        Thông tin trên ảnh do máy chủ đóng dấu lúc gửi (giờ chụp, toạ độ từ hệ thống định vị).
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  stamp: {
    position: 'absolute',
    backgroundColor: 'rgba(0, 0, 0, 0.59)',
  },
  line: {
    color: '#FFFFFF',
  },
  title: {
    color: '#FDE047',
    fontWeight: '700',
  },
  removeButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(220, 38, 38, 0.85)',
    padding: 8,
    borderRadius: 20,
  },
  caption: {
    marginTop: 6,
    fontSize: 11,
    color: '#64748B',
  },
});
