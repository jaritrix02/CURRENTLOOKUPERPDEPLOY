import React, { useEffect } from 'react';
import { View, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchExpenses, setRefreshing, deleteExpense } from '../../store/slices/financeSlice';
import { colors, spacing } from '../../theme';
import ExpenseCard from '../../components/finance/ExpenseCard';
import AppLoader from '../../components/common/AppLoader';
import EmptyState from '../../components/common/EmptyState';
import FAB from '../../components/common/FAB';

const ExpensesScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const { expenses, loading, refreshing } = useAppSelector((s) => s.finance);

  useEffect(() => {
    dispatch(fetchExpenses());
  }, [dispatch]);

  const onRefresh = () => {
    dispatch(setRefreshing(true));
    dispatch(fetchExpenses());
  };

  const handleDelete = (id: string) => {
    dispatch(deleteExpense(id));
  };

  if (loading && expenses.length === 0) return <AppLoader message="Loading expenses..." />;

  return (
    <View style={styles.container}>
      <FlatList
        data={expenses}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ExpenseCard expense={item} onDelete={() => handleDelete(item.id)} />
        )}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
        ListEmptyComponent={
          <EmptyState
            icon="receipt-outline"
            title="No expenses"
            message="No expenses recorded yet. Click the + button to add one."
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

export default ExpensesScreen;
