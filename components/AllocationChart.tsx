import { AllocationSlice } from '@/utils/investment';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

const COLORS = ['#8B5CF6', '#10B981', '#F59E0B', '#3B82F6', '#EF4444', '#06B6D4', '#EC4899', '#64748B'];

const formatRupiah = (value: number) => new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
}).format(value);

export function AllocationChart({ slices }: { slices: AllocationSlice[] }) {
  if (slices.length === 0) return null;
  const size = 168;
  const stroke = 24;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <View style={styles.container}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={radius} stroke="#F1F5F9" strokeWidth={stroke} fill="none" />
          {slices.map((slice, index) => {
            const length = (slice.percentage / 100) * circumference;
            const element = (
              <Circle
                key={slice.type}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke={COLORS[index % COLORS.length]}
                strokeWidth={stroke}
                fill="none"
                strokeDasharray={`${length} ${circumference - length}`}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
              />
            );
            offset += length;
            return element;
          })}
        </G>
      </Svg>
      <View style={styles.legend}>
        {slices.map((slice, index) => (
          <View key={slice.type} style={styles.legendRow}>
            <View style={[styles.dot, { backgroundColor: COLORS[index % COLORS.length] }]} />
            <View style={styles.legendText}>
              <Text style={styles.legendType} numberOfLines={1}>{slice.type}</Text>
              <Text style={styles.legendValue}>{formatRupiah(slice.value)}</Text>
            </View>
            <Text style={styles.legendPercent}>{slice.percentage.toLocaleString('id-ID')}%</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 4 },
  legend: { flex: 1, gap: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { flex: 1 },
  legendType: { color: '#334155', fontSize: 12, fontWeight: '600' },
  legendValue: { color: '#94A3B8', fontSize: 10, marginTop: 1 },
  legendPercent: { color: '#1E293B', fontSize: 12, fontWeight: '700' },
});
