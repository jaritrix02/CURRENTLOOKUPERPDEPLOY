import React, { useEffect, useCallback, useState } from 'react';
import { View, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchOrders, setActiveTab, setSearch, updateOrderStatus } from '../../store/slices/ordersSlice';
import { useDebounce } from '../../hooks/useDebounce';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import OrderCard from '../../components/orders/OrderCard';
import SearchBar from '../../components/common/SearchBar';
import FilterChips from '../../components/common/FilterChips';
import SkeletonCard from '../../components/common/SkeletonCard';
import EmptyState from '../../components/common/EmptyState';
import FAB from '../../components/common/FAB';
import OfflineBanner from '../../components/common/OfflineBanner';

const tabs = [
  { label: 'Pending', value: 'pending' },
  { label: 'Processing', value: 'processing' },
  { label: 'Completed', value: 'completed' },
  { label: 'Cancelled', value: 'cancelled' },
];

import { OrdersScreenNavigationProp } from '../../navigation/types';

const OrdersListScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<OrdersScreenNavigationProp<'OrdersList'>>();
  const { orders, loading, refreshing, activeTab, search, total, page } = useAppSelector((s) => s.orders);
  const debouncedSearch = useDebounce(search);

  const load = useCallback((p = 1) => {
    dispatch(fetchOrders({ page: p, status: activeTab, search: debouncedSearch }));
  }, [dispatch, activeTab, debouncedSearch]);

  useEffect(() => { load(1); }, [activeTab, debouncedSearch, load]);

  return (
    <View style={styles.flex}>
      <OfflineBanner />
      <View style={styles.searchBar}>
        <SearchBar value={search} onChangeText={(t) => dispatch(setSearch(t))} placeholder="Search by order ID or customer..." />
      </View>
      <FilterChips chips={tabs} selected={activeTab} onSelect={(v) => dispatch(setActiveTab(v))} />

      {loading && orders.length === 0 ? (
        <View style={styles.skeletons}>{[1,2,3].map(i => <SkeletonCard key={i} lines={3} />)}</View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(o) => o.id}
          renderItem={({ item }) => (
            <OrderCard order={item} onPress={() => navigation.navigate('OrderDetail', { orderId: item.id })} />
          )}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 100 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(1)} tintColor={colors.accent} />}
          onEndReached={() => { if (orders.length < total) load(page + 1); }}
          onEndReachedThreshold={0.4}
          initialNumToRender={10}
          windowSize={5}
          ListEmptyComponent={<EmptyState icon="cart-outline" title="No orders found" message="No orders match the current filter." />}
        />
      )}
      <FAB onPress={() => navigation.navigate('CreateOrder')} accessibilityLabel="Create new order" />
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  searchBar: { paddingHorizontal: spacing.base, paddingVertical: spacing.sm },
  list: { paddingHorizontal: spacing.base },
  skeletons: { paddingHorizontal: spacing.base },
});

export default OrdersListScreen;
