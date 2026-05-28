import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity, Alert } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchProductById, deleteProduct } from '../../store/slices/inventorySlice';
import { InventoryStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import { formatINR, formatDate, calcMargin } from '../../utils/formatters';
import AppBadge from '../../components/common/AppBadge';
import AppButton from '../../components/common/AppButton';
import AppLoader from '../../components/common/AppLoader';
import ConfirmModal from '../../components/common/ConfirmModal';
import { Ionicons } from '@expo/vector-icons';

import { InventoryStackParamList, InventoryScreenNavigationProp } from '../../navigation/types';

type Route = RouteProp<InventoryStackParamList, 'InventoryDetail'>;

const InventoryDetailScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<InventoryScreenNavigationProp<'InventoryDetail'>>();
  const route = useRoute<Route>();
  const { productId } = route.params;
  const { selectedProduct: product, loading } = useAppSelector((s) => s.inventory);
  const [showDelete, setShowDelete] = useState(false);

  useEffect(() => { dispatch(fetchProductById(productId)); }, [dispatch, productId]);

  const handleDelete = async () => {
    await dispatch(deleteProduct(productId));
    setShowDelete(false);
    navigation.goBack();
  };

  if (loading && !product) return <AppLoader />;
  if (!product) return null;

  const stockVariant = product.stockStatus === 'in_stock' ? 'success' : product.stockStatus === 'low_stock' ? 'warning' : 'error';
  const stockLabel = product.stockStatus === 'in_stock' ? 'In Stock' : product.stockStatus === 'low_stock' ? 'Low Stock' : 'Out of Stock';

  return (
    <View style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Product Image */}
        {product.image
          ? <Image source={{ uri: product.image }} style={styles.image} />
          : <View style={styles.imagePlaceholder}><Ionicons name="cube-outline" size={64} color={colors.text.muted} /></View>
        }

        <View style={styles.content}>
          {/* Header */}
          <View style={styles.headerRow}>
            <Text style={styles.name}>{product.name}</Text>
            <AppBadge label={stockLabel} variant={stockVariant} size="md" />
          </View>
          <Text style={styles.sku}>SKU: {product.sku}</Text>

          {/* Details */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Product Details</Text>
            <DetailRow label="Category" value={product.category} />
            <DetailRow label="Unit" value={product.unit} />
            {product.description && <DetailRow label="Description" value={product.description} />}
            <DetailRow label="Created" value={formatDate(product.createdAt)} />
          </View>

          {/* Pricing */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Pricing</Text>
            <DetailRow label="Cost Price" value={formatINR(product.costPrice)} />
            <DetailRow label="Selling Price" value={formatINR(product.sellingPrice)} highlight />
            <DetailRow label="Margin" value={calcMargin(product.costPrice, product.sellingPrice)} />
            <DetailRow label="Tax" value={`${product.taxPercent ?? 0}%`} />
          </View>

          {/* Stock */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Stock Levels</Text>
            <DetailRow label="Current Quantity" value={String(product.quantity)} highlight />
            <DetailRow label="Reorder Level" value={String(product.reorderLevel)} />
            <DetailRow label="Max Level" value={String(product.maxLevel)} />
          </View>

          {/* Actions */}
          <View style={styles.actions}>
            <AppButton label="Edit Product" onPress={() => navigation.navigate('AddEditProduct', { productId: product.id })} variant="primary" style={styles.btn} />
            <AppButton label="Delete" onPress={() => setShowDelete(true)} variant="danger" style={styles.btn} />
          </View>
        </View>
      </ScrollView>

      <ConfirmModal visible={showDelete} title="Delete Product" message={`Permanently delete "${product.name}"?`} confirmLabel="Delete" destructive onConfirm={handleDelete} onCancel={() => setShowDelete(false)} />
    </View>
  );
};

const DetailRow: React.FC<{ label: string; value: string; highlight?: boolean }> = ({ label, value, highlight }) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={[styles.detailValue, highlight && styles.detailHighlight]}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { paddingBottom: spacing['4xl'] },
  image: { width: '100%', height: 220 },
  imagePlaceholder: { width: '100%', height: 180, backgroundColor: colors.divider, alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.base, gap: spacing.md },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  name: { fontFamily: typography.fonts.heading, fontSize: typography.sizes['2xl'], color: colors.text.primary, flex: 1, marginRight: spacing.sm },
  sku: { fontFamily: typography.fonts.mono, fontSize: typography.sizes.sm, color: colors.text.muted },
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: spacing.xs },
  cardTitle: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.base, color: colors.text.primary, marginBottom: spacing.xs },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.divider },
  detailLabel: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.text.secondary },
  detailValue: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: colors.text.primary },
  detailHighlight: { color: colors.primary, fontFamily: typography.fonts.subheading },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  btn: { flex: 1 },
});

export default InventoryDetailScreen;
