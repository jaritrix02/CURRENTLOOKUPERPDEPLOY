import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product } from '../../api/inventory.api';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { formatINR } from '../../utils/formatters';
import AppBadge from '../common/AppBadge';

interface ProductCardProps { product: Product; onPress: () => void; }

const stockVariant = (s: string) => s === 'in_stock' ? 'success' : s === 'low_stock' ? 'warning' : 'error';
const stockLabel = (s: string) => s === 'in_stock' ? 'In Stock' : s === 'low_stock' ? 'Low Stock' : 'Out of Stock';

const ProductCard: React.FC<ProductCardProps> = ({ product, onPress }) => (
  <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.8} accessibilityLabel={`Product: ${product.name}`}>
    <View style={styles.imageWrapper}>
      {product.image
        ? <Image source={{ uri: product.image }} style={styles.image} />
        : <View style={[styles.image, styles.imagePlaceholder]}>
            <Ionicons name="cube-outline" size={28} color={colors.text.muted} />
          </View>
      }
    </View>
    <View style={styles.content}>
      <View style={styles.header}>
        <Text style={styles.name} numberOfLines={1}>{product.name}</Text>
        <AppBadge label={stockLabel(product.stockStatus)} variant={stockVariant(product.stockStatus)} />
      </View>
      <Text style={styles.sku}>SKU: {product.sku}</Text>
      <View style={styles.footer}>
        <Text style={styles.category}>{product.category}</Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{formatINR(product.sellingPrice)}</Text>
          <Text style={styles.qty}>Qty: <Text style={styles.qtyNum}>{product.quantity}</Text></Text>
        </View>
      </View>
    </View>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  card: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: borderRadius.lg, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', ...shadows.sm },
  imageWrapper: { width: 90 },
  image: { width: 90, height: '100%', minHeight: 90 },
  imagePlaceholder: { backgroundColor: colors.divider, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, padding: spacing.md, gap: 6 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  name: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.base, color: colors.text.primary, flex: 1, marginRight: spacing.xs },
  sku: { fontFamily: typography.fonts.mono, fontSize: typography.sizes.xs, color: colors.text.muted },
  footer: { gap: 4 },
  category: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.text.secondary },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  price: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.md, color: colors.primary },
  qty: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.text.secondary },
  qtyNum: { fontFamily: typography.fonts.bodyMedium, color: colors.text.primary },
});

export default React.memo(ProductCard);
