import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchOrderById, updateOrderStatus, deleteOrder } from '../../store/slices/ordersSlice';
import { OrdersStackParamList, OrdersScreenNavigationProp } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import { formatINR, formatDate, formatDateTime } from '../../utils/formatters';
import AppBadge from '../../components/common/AppBadge';
import AppButton from '../../components/common/AppButton';
import AppLoader from '../../components/common/AppLoader';
import ConfirmModal from '../../components/common/ConfirmModal';

type Route = RouteProp<OrdersStackParamList, 'OrderDetail'>;

const statusVariant = (s: string): 'success' | 'warning' | 'error' | 'info' | 'default' => {
  const map: Record<string, 'success' | 'warning' | 'error' | 'info' | 'default'> = {
    completed: 'success', processing: 'info', pending: 'warning', cancelled: 'error', shipped: 'success',
  };
  return map[s] ?? 'default';
};

const STATUS_FLOW = ['pending', 'processing', 'shipped', 'completed'];

const OrderDetailScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<OrdersScreenNavigationProp<'OrderDetail'>>();
  const route = useRoute<Route>();
  const { orderId } = route.params;
  const { selectedOrder: order, loading } = useAppSelector((s) => s.orders);
  const [showCancel, setShowCancel] = useState(false);

  useEffect(() => { dispatch(fetchOrderById(orderId)); }, [dispatch, orderId]);

  const handleStatusAdvance = () => {
    if (!order) return;
    const idx = STATUS_FLOW.indexOf(order.status);
    if (idx < STATUS_FLOW.length - 1) dispatch(updateOrderStatus({ id: order.id, status: STATUS_FLOW[idx + 1] }));
  };

  const handleCancel = async () => {
    if (order) { await dispatch(updateOrderStatus({ id: order.id, status: 'cancelled' })); setShowCancel(false); }
  };

  if (loading && !order) return <AppLoader />;
  if (!order) return null;

  const canAdvance = STATUS_FLOW.includes(order.status) && order.status !== 'completed';
  const nextStatus = STATUS_FLOW[STATUS_FLOW.indexOf(order.status) + 1];

  return (
    <View style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.orderNum}>Order #{order.orderNumber}</Text>
            <Text style={styles.date}>{formatDateTime(order.createdAt)}</Text>
          </View>
          <AppBadge label={order.status.charAt(0).toUpperCase() + order.status.slice(1)} variant={statusVariant(order.status)} size="md" dot />
        </View>

        {/* Customer */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Customer</Text>
          <Row label="Name" value={order.customerName} />
          {order.customerEmail && <Row label="Email" value={order.customerEmail} />}
          {order.customerPhone && <Row label="Phone" value={order.customerPhone} />}
        </View>

        {/* Line Items */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Items</Text>
          {order.items.map((item) => (
            <View key={item.id} style={styles.lineItem}>
              <View style={styles.lineLeft}>
                <Text style={styles.itemName}>{item.productName}</Text>
                <Text style={styles.itemSku}>{item.sku} × {item.quantity}</Text>
              </View>
              <Text style={styles.itemSubtotal}>{formatINR(item.subtotal)}</Text>
            </View>
          ))}
        </View>

        {/* Totals */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Order Summary</Text>
          <Row label="Subtotal" value={formatINR(order.subtotal)} />
          <Row label={`Discount (${order.discountPercent}%)`} value={`-${formatINR(order.discountAmount)}`} />
          <Row label="Tax" value={formatINR(order.taxAmount)} />
          <View style={styles.divider} />
          <Row label="Grand Total" value={formatINR(order.grandTotal)} highlight />
        </View>

        {order.notes && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Notes</Text>
            <Text style={styles.notes}>{order.notes}</Text>
          </View>
        )}

        {/* Actions */}
        {order.status !== 'cancelled' && order.status !== 'completed' && (
          <View style={styles.actions}>
            {canAdvance && (
              <AppButton label={`Mark as ${nextStatus?.charAt(0).toUpperCase()}${nextStatus?.slice(1)}`} onPress={handleStatusAdvance} variant="primary" style={styles.btn} />
            )}
            <AppButton label="Cancel Order" onPress={() => setShowCancel(true)} variant="danger" style={styles.btn} />
          </View>
        )}
      </ScrollView>

      <ConfirmModal visible={showCancel} title="Cancel Order" message="Are you sure you want to cancel this order?" confirmLabel="Cancel Order" destructive onConfirm={handleCancel} onCancel={() => setShowCancel(false)} />
    </View>
  );
};

const Row: React.FC<{ label: string; value: string; highlight?: boolean }> = ({ label, value, highlight }) => (
  <View style={styles.row}>
    <Text style={styles.rowLabel}>{label}</Text>
    <Text style={[styles.rowValue, highlight && styles.rowHighlight]}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.base, paddingBottom: spacing['4xl'], gap: spacing.md },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  orderNum: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.lg, color: colors.text.primary },
  date: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.text.muted, marginTop: 4 },
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: spacing.xs },
  cardTitle: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.base, color: colors.text.primary, marginBottom: spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowLabel: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.text.secondary },
  rowValue: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: colors.text.primary },
  rowHighlight: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.md, color: colors.primary },
  lineItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  lineLeft: { flex: 1 },
  itemName: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: colors.text.primary },
  itemSku: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.text.muted, marginTop: 2 },
  itemSubtotal: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.sm, color: colors.primary },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  notes: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.text.secondary, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  btn: { flex: 1 },
});

export default OrderDetailScreen;
