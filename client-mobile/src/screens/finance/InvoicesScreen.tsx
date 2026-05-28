import React, { useEffect } from 'react';
import { View, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchInvoices, setRefreshing } from '../../store/slices/financeSlice';
import { colors, spacing } from '../../theme';
import InvoiceCard from '../../components/finance/InvoiceCard';
import AppLoader from '../../components/common/AppLoader';
import EmptyState from '../../components/common/EmptyState';
import FAB from '../../components/common/FAB';

const InvoicesScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const { invoices, loading, refreshing } = useAppSelector((s) => s.finance);

  useEffect(() => {
    dispatch(fetchInvoices());
  }, [dispatch]);

  const onRefresh = () => {
    dispatch(setRefreshing(true));
    dispatch(fetchInvoices());
  };

  if (loading && invoices.length === 0) return <AppLoader message="Loading invoices..." />;

  return (
    <View style={styles.container}>
      <FlatList
        data={invoices}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <InvoiceCard invoice={item} />}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
        ListEmptyComponent={
          <EmptyState
            icon="document-text-outline"
            title="No invoices"
            message="No invoices found. Generate an invoice from an order."
          />
        }
      />
      <FAB onPress={() => {}} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  list: {
    padding: spacing.base,
    paddingBottom: 100,
  },
});

export default InvoicesScreen;
