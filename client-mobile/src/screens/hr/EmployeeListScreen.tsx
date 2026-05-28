import React, { useEffect, useCallback } from 'react';
import { View, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchEmployees, setSearch, setDepartmentFilter, setRefreshing } from '../../store/slices/hrSlice';
import { useDebounce } from '../../hooks/useDebounce';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import EmployeeCard from '../../components/hr/EmployeeCard';
import SearchBar from '../../components/common/SearchBar';
import FilterChips from '../../components/common/FilterChips';
import SkeletonCard from '../../components/common/SkeletonCard';
import EmptyState from '../../components/common/EmptyState';
import FAB from '../../components/common/FAB';
import OfflineBanner from '../../components/common/OfflineBanner';
import { useAuth } from '../../hooks/useAuth';

import { HRScreenNavigationProp } from '../../navigation/types';

const EmployeeListScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<HRScreenNavigationProp<'EmployeeList'>>();
  const { employees, loading, refreshing, search, departmentFilter, departments, total } = useAppSelector((s) => s.hr);
  const debouncedSearch = useDebounce(search);
  const { isAdmin } = useAuth();

  const deptChips = [{ label: 'All', value: '' }, ...departments.map(d => ({ label: d, value: d }))];

  const load = useCallback(() => {
    dispatch(fetchEmployees({ search: debouncedSearch, department: departmentFilter }));
  }, [dispatch, debouncedSearch, departmentFilter]);

  useEffect(() => { load(); }, [debouncedSearch, departmentFilter, load]);

  return (
    <View style={styles.flex}>
      <OfflineBanner />
      <View style={styles.searchBar}>
        <SearchBar value={search} onChangeText={(t) => dispatch(setSearch(t))} placeholder="Search employees..." />
      </View>
      <FilterChips chips={deptChips} selected={departmentFilter} onSelect={(v) => dispatch(setDepartmentFilter(v))} />

      {loading && employees.length === 0 ? (
        <View style={styles.skeletons}>{[1, 2, 3].map(i => <SkeletonCard key={i} lines={3} />)}</View>
      ) : (
        <FlatList
          data={employees}
          keyExtractor={(e) => e.id}
          renderItem={({ item }) => (
            <EmployeeCard employee={item} onPress={() => navigation.navigate('EmployeeDetail', { employeeId: item.id })} />
          )}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 100 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { dispatch(setRefreshing(true)); load(); }} tintColor={colors.accent} />}
          initialNumToRender={10}
          windowSize={5}
          ListEmptyComponent={<EmptyState icon="people-outline" title="No employees found" message="Try a different search or department filter." />}
        />
      )}
      {isAdmin && <FAB onPress={() => {}} accessibilityLabel="Add employee" />}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  searchBar: { paddingHorizontal: spacing.base, paddingVertical: spacing.sm },
  list: { paddingHorizontal: spacing.base },
  skeletons: { paddingHorizontal: spacing.base },
});

export default EmployeeListScreen;
