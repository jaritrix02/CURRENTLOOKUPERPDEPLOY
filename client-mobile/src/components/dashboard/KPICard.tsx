import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { formatINR, formatTrend } from '../../utils/formatters';

interface KPICardProps {
  title: string;
  value: string | number;
  isCurrency?: boolean;
  change?: number;
  previousValue?: number;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color?: string;
  onPress?: () => void;
}

const KPICard: React.FC<KPICardProps> = ({ title, value, isCurrency, change, previousValue, icon, color = colors.accent, onPress }) => {
  const trend = typeof change === 'number' ? { value: `${Math.abs(change).toFixed(1)}%`, up: change >= 0 } : null;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.85} disabled={!onPress}>
      <View style={[styles.iconWrapper, { backgroundColor: color + '20' }]}>
        <Ionicons name={icon} size={22} color={color} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.value}>{isCurrency ? formatINR(Number(value)) : value}</Text>
      {trend && (
        <View style={styles.trendRow}>
          <Ionicons name={trend.up ? 'trending-up' : 'trending-down'} size={14} color={trend.up ? colors.success : colors.error} />
          <Text style={[styles.trend, { color: trend.up ? colors.success : colors.error }]}>{trend.value}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    padding: spacing.base, width: 160, marginRight: spacing.sm,
    borderWidth: 1, borderColor: colors.border, ...shadows.sm,
  },
  iconWrapper: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  title: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.text.muted, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 },
  value: { fontFamily: typography.fonts.heading, fontSize: typography.sizes.xl, color: colors.text.primary, marginBottom: 4 },
  trendRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  trend: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.xs },
});

export default React.memo(KPICard);
