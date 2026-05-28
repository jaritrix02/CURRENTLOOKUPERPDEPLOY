import React, { useEffect, useCallback, useState } from 'react';
import { View, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchProducts, setSearch, setStockFilter, setRefreshing, deleteProduct } from '../../store/slices/inventorySlice';
import { useDebounce } from '../../hooks/useDebounce';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import SearchBar from '../../components/common/SearchBar';
import FilterChips from '../../components/common/FilterChips';
import ProductCard from '../../components/inventory/ProductCard';
import SkeletonCard from '../../components/common/SkeletonCard';
import EmptyState from '../../components/common/EmptyState';
import FAB from '../../components/common/FAB';
import ConfirmModal from '../../components/common/ConfirmModal';
import OfflineBanner from '../../components/common/OfflineBanner';
import { Product } from '../../api/inventory.api';

const stockFilters = [
  { label: 'All', value: '' },
  { label: 'In Stock', value: 'in_stock' },
  { label: 'Low Stock', value: 'low_stock' },
  { label: 'Out of Stock', value: 'out_of_stock' },
];

import { InventoryScreenNavigationProp } from '../../navigation/types';

const InventoryListScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<InventoryScreenNavigationProp<'InventoryList'>>();
  const { products, loading, refreshing, search, stockFilter, total, page } = useAppSelector((s) => s.inventory);
  const debouncedSearch = useDebounce(search);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const load = useCallback((p = 1) => {
    dispatch(fetchProducts({ page: p, search: debouncedSearch, stockStatus: stockFilter }));
  }, [dispatch, debouncedSearch, stockFilter]);

  useEffect(() => { load(1); }, [debouncedSearch, stockFilter, load]);

  const onRefresh = () => { dispatch(setRefreshing(true)); load(1); };
  const onEndReached = () => { if (products.length < total) load(page + 1); };

  const confirmDelete = async () => {
    if (deleteTarget) { await dispatch(deleteProduct(deleteTarget.id)); setDeleteTarget(null); }
  };

  return (
    <View style={[styles.flex, { paddingTop: 0 }]}>
      <OfflineBanner />
      <View style={styles.searchBar}>
        <SearchBar value={search} onChangeText={(t) => dispatch(setSearch(t))} placeholder="Search products..." />
      </View>
      <FilterChips chips={stockFilters} selected={stockFilter} onSelect={(v) => dispatch(setStockFilter(v))} />

      {loading && products.length === 0 ? (
        <View style={styles.skeletons}>
          {[1, 2, 3, 4].map(i => <SkeletonCard key={i} hasImage lines={3} />)}
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              onPress={() => navigation.navigate('InventoryDetail', { productId: item.id })}
            />
          )}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 100 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          initialNumToRender={10}
          windowSize={5}
          ListEmptyComponent={<EmptyState icon="cube-outline" title="No products found" message="Try adjusting your filters or add a new product." actionLabel="Add Product" onAction={() => navigation.navigate('AddEditProduct')} />}
        />
      )}

      <FAB onPress={() => navigation.navigate('AddEditProduct')} accessibilityLabel="Add new product" />

      <ConfirmModal
        visible={!!deleteTarget}
        title="Delete Product"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? This action cannot be undone.`}
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  searchBar: { paddingHorizontal: spacing.base, paddingVertical: spacing.sm },
  list: { paddingHorizontal: spacing.base },
  skeletons: { paddingHorizontal: spacing.base },
});

export default InventoryListScreen;
