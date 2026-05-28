import React, { useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchPayroll, setRefreshing } from '../../store/slices/hrSlice';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import AppBadge from '../../components/common/AppBadge';
import AppLoader from '../../components/common/AppLoader';
import EmptyState from '../../components/common/EmptyState';
import { formatINR } from '../../utils/formatters';

const PayrollScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const { payroll, loading, refreshing } = useAppSelector((s) => s.hr);

  useEffect(() => {
    dispatch(fetchPayroll());
  }, [dispatch]);

  const onRefresh = () => {
    dispatch(setRefreshing(true));
    dispatch(fetchPayroll());
  };

  const renderItem = ({ item }: { item: any }) => (
    <View style={styles.card}>
      <View style={styles.rowBetween}>
        <View>
          <Text style={styles.empName}>{item.employeeName}</Text>
          <Text style={styles.period}>{item.month} {item.year}</Text>
        </View>
        <AppBadge
          label={item.status.toUpperCase()}
          variant={item.status === 'paid' ? 'success' : 'warning'}
        />
      </View>
      <View style={styles.divider} />
      <View style={styles.details}>
        <View style={styles.rowBetween}>
          <Text style={styles.label}>Base Salary</Text>
          <Text style={styles.value}>{formatINR(item.baseSalary)}</Text>
        </View>
        <View style={styles.rowBetween}>
          <Text style={styles.label}>Allowances</Text>
          <Text style={styles.value}>{formatINR(item.allowances)}</Text>
        </View>
        <View style={styles.rowBetween}>
          <Text style={styles.label}>Deductions</Text>
          <Text style={[styles.value, { color: colors.error }]}>-{formatINR(item.deductions)}</Text>
        </View>
        <View style={[styles.rowBetween, { marginTop: spacing.xs }]}>
          <Text style={styles.netLabel}>Net Pay</Text>
          <Text style={styles.netValue}>{formatINR(item.netPay)}</Text>
        </View>
      </View>
    </View>
  );

  if (loading && payroll.length === 0) return <AppLoader message="Loading payroll..." />;

  return (
    <View style={styles.container}>
      <FlatList
        data={payroll}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
        ListEmptyComponent={
          <EmptyState
            icon="cash-outline"
            title="No payroll records"
            message="There are no payroll records for the current period."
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
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  empName: {
    fontFamily: typography.fonts.subheading,
    fontSize: typography.sizes.base,
    color: colors.text.primary,
  },
  period: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.xs,
    color: colors.text.secondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.sm,
  },
  details: {
    gap: 4,
  },
  label: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.sm,
    color: colors.text.secondary,
  },
  value: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: typography.sizes.sm,
    color: colors.text.primary,
  },
  netLabel: {
    fontFamily: typography.fonts.subheading,
    fontSize: typography.sizes.sm,
    color: colors.text.primary,
  },
  netValue: {
    fontFamily: typography.fonts.heading,
    fontSize: typography.sizes.md,
    color: colors.primary,
  },
});

export default PayrollScreen;
