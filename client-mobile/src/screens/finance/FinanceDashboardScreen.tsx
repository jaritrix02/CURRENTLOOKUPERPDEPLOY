import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchFinanceStats, setRefreshing } from '../../store/slices/financeSlice';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import KPICard from '../../components/dashboard/KPICard';
import AppLoader from '../../components/common/AppLoader';
import { formatINR } from '../../utils/formatters';

import { FinanceScreenNavigationProp } from '../../navigation/types';

const FinanceDashboardScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<FinanceScreenNavigationProp<'FinanceDashboard'>>();
  const { stats, loading, refreshing } = useAppSelector((s) => s.finance);

  useEffect(() => {
    dispatch(fetchFinanceStats());
  }, [dispatch]);

  const onRefresh = () => {
    dispatch(setRefreshing(true));
    dispatch(fetchFinanceStats());
  };

  if (loading && !stats) return <AppLoader message="Loading financial data..." />;

  const menuItems = [
    { title: 'Expenses', icon: 'receipt-outline', color: colors.warning, route: 'Expenses' },
    { title: 'Invoices', icon: 'document-text-outline', color: colors.info, route: 'Invoices' },
    { title: 'Ledger', icon: 'book-outline', color: colors.accent, route: 'Ledger' },
  ];

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
    >
      <View style={styles.content}>
        <View style={styles.kpiRow}>
          <KPICard
            title="Total Revenue"
            value={stats?.totalRevenue || 0}
            isCurrency
            icon="trending-up-outline"
            color={colors.success}
          />
          <KPICard
            title="Total Expenses"
            value={stats?.totalExpenses || 0}
            isCurrency
            icon="trending-down-outline"
            color={colors.error}
          />
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>Monthly Net Profit</Text>
          <Text style={[styles.summaryValue, { color: (stats?.netProfit || 0) >= 0 ? colors.success : colors.error }]}>
            {formatINR(stats?.netProfit || 0)}
          </Text>
          <View style={styles.divider} />
          <View style={styles.rowBetween}>
            <Text style={styles.summaryLabel}>Outstanding Invoices</Text>
            <Text style={styles.summarySubValue}>{formatINR(stats?.outstandingInvoices || 0)}</Text>
          </View>
        </View>

        <View style={styles.grid}>
          {menuItems.map((item) => (
            <TouchableOpacity
              key={item.title}
              style={styles.menuItem}
              onPress={() => navigation.navigate(item.route)}
            >
              <View style={[styles.iconBox, { backgroundColor: item.color + '15' }]}>
                <Ionicons name={item.icon as any} size={28} color={item.color} />
              </View>
              <Text style={styles.menuLabel}>{item.title}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.recentSection}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Recent Transactions</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Ledger')}>
              <Text style={styles.seeAll}>View All</Text>
            </TouchableOpacity>
          </View>
          
          {stats?.recentTransactions?.length === 0 ? (
            <Text style={styles.emptyText}>No recent transactions</Text>
          ) : (
            stats?.recentTransactions?.map((tx: any) => (
              <View key={tx.id} style={styles.txRow}>
                <View style={styles.txIcon}>
                  <Ionicons 
                    name={tx.type === 'income' ? 'arrow-down-outline' : 'arrow-up-outline'} 
                    size={20} 
                    color={tx.type === 'income' ? colors.success : colors.error} 
                  />
                </View>
                <View style={styles.flex1}>
                  <Text style={styles.txDesc}>{tx.description}</Text>
                  <Text style={styles.txDate}>{tx.date}</Text>
                </View>
                <Text style={[styles.txAmount, { color: tx.type === 'income' ? colors.success : colors.error }]}>
                  {tx.type === 'income' ? '+' : '-'}{formatINR(tx.amount)}
                </Text>
              </View>
            ))
          )}
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.base,
  },
  kpiRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  summaryCard: {
    backgroundColor: colors.surface,
    padding: spacing.lg,
    borderRadius: borderRadius.xl,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.md,
  },
  summaryTitle: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.sm,
    color: colors.text.secondary,
    textAlign: 'center',
  },
  summaryValue: {
    fontFamily: typography.fonts.heading,
    fontSize: typography.sizes['3xl'],
    textAlign: 'center',
    marginVertical: spacing.xs,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
    marginVertical: spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.sm,
    color: colors.text.secondary,
  },
  summarySubValue: {
    fontFamily: typography.fonts.subheading,
    fontSize: typography.sizes.base,
    color: colors.text.primary,
  },
  grid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  menuItem: {
    flex: 1,
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    marginHorizontal: 4,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  menuLabel: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: typography.sizes.xs,
    color: colors.text.primary,
  },
  recentSection: {
    marginTop: spacing.md,
  },
  sectionTitle: {
    fontFamily: typography.fonts.subheading,
    fontSize: typography.sizes.md,
    color: colors.text.primary,
  },
  seeAll: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: typography.sizes.sm,
    color: colors.accent,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  txIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.divider,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  txDesc: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: typography.sizes.sm,
    color: colors.text.primary,
  },
  txDate: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.xs,
    color: colors.text.muted,
  },
  txAmount: {
    fontFamily: typography.fonts.subheading,
    fontSize: typography.sizes.sm,
  },
  emptyText: {
    textAlign: 'center',
    marginTop: spacing.xl,
    color: colors.text.muted,
  },
});

export default FinanceDashboardScreen;
