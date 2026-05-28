import React, { useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchLedger, setRefreshing } from '../../store/slices/financeSlice';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import AppLoader from '../../components/common/AppLoader';
import EmptyState from '../../components/common/EmptyState';
import { formatINR } from '../../utils/formatters';

const LedgerScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const { ledger, loading, refreshing } = useAppSelector((s) => s.finance);

  useEffect(() => {
    dispatch(fetchLedger());
  }, [dispatch]);

  const onRefresh = () => {
    dispatch(setRefreshing(true));
    dispatch(fetchLedger());
  };

  const renderItem = ({ item }: { item: any }) => (
    <View style={styles.card}>
      <View style={styles.left}>
        <View style={[styles.iconBox, { backgroundColor: item.type === 'credit' ? colors.successBg : colors.errorBg }]}>
          <Ionicons 
            name={item.type === 'credit' ? 'arrow-down-outline' : 'arrow-up-outline'} 
            size={20} 
            color={item.type === 'credit' ? colors.success : colors.error} 
          />
        </View>
        <View style={styles.flex1}>
          <Text style={styles.desc}>{item.description}</Text>
          <Text style={styles.date}>{item.date} | {item.category}</Text>
        </View>
      </View>
      <View style={styles.right}>
        <Text style={[styles.amount, { color: item.type === 'credit' ? colors.success : colors.error }]}>
          {item.type === 'credit' ? '+' : '-'}{formatINR(item.amount)}
        </Text>
        <Text style={styles.balance}>Bal: {formatINR(item.balanceAfter)}</Text>
      </View>
    </View>
  );

  if (loading && ledger.length === 0) return <AppLoader message="Loading ledger..." />;

  return (
    <View style={styles.container}>
      <FlatList
        data={ledger}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
        ListEmptyComponent={
          <EmptyState
            icon="book-outline"
            title="Empty Ledger"
            message="No ledger entries found."
          />
        }
      />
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
  },
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  left: {
    flexDirection: 'row',
    flex: 1,
    alignItems: 'center',
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  desc: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: typography.sizes.sm,
    color: colors.text.primary,
  },
  date: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.xs,
    color: colors.text.muted,
  },
  right: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    marginLeft: spacing.sm,
  },
  amount: {
    fontFamily: typography.fonts.subheading,
    fontSize: typography.sizes.sm,
  },
  balance: {
    fontFamily: typography.fonts.body,
    fontSize: 10,
    color: colors.text.muted,
    marginTop: 2,
  },
});

export default LedgerScreen;
