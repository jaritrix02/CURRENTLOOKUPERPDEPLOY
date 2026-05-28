import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Order } from '../../api/orders.api';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { formatINR, formatDate } from '../../utils/formatters';
import AppBadge from '../common/AppBadge';

const statusVariant = (s: string): 'success' | 'warning' | 'error' | 'info' | 'default' => {
  const map: Record<string, 'success' | 'warning' | 'error' | 'info' | 'default'> = {
    completed: 'success', processing: 'info', pending: 'warning', cancelled: 'error', shipped: 'success',
  };
  return map[s] ?? 'default';
};

interface OrderCardProps { order: Order; onPress: () => void; }

const OrderCard: React.FC<OrderCardProps> = ({ order, onPress }) => (
  <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.8} accessibilityLabel={`Order ${order.orderNumber}`}>
    <View style={styles.header}>
      <View>
        <Text style={styles.orderNum}>#{order.orderNumber}</Text>
        <Text style={styles.customer} numberOfLines={1}>{order.customerName}</Text>
      </View>
      <AppBadge label={order.status.charAt(0).toUpperCase() + order.status.slice(1)} variant={statusVariant(order.status)} />
    </View>
    <View style={styles.footer}>
      <View style={styles.meta}>
        <Ionicons name="calendar-outline" size={13} color={colors.text.muted} />
        <Text style={styles.metaText}>{formatDate(order.createdAt)}</Text>
        <Ionicons name="layers-outline" size={13} color={colors.text.muted} style={{ marginLeft: spacing.sm }} />
        <Text style={styles.metaText}>{order.items.length} items</Text>
      </View>
      <Text style={styles.total}>{formatINR(order.grandTotal)}</Text>
    </View>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border, ...shadows.sm, gap: spacing.sm },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderNum: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.base, color: colors.text.primary },
  customer: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.text.secondary, marginTop: 2, maxWidth: 200 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.text.muted },
  total: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.md, color: colors.primary },
});

export default React.memo(OrderCard);
