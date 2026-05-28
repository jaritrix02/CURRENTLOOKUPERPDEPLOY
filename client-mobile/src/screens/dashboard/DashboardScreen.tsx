import React, { useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, FlatList, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchDashboard, setRefreshing } from '../../store/slices/dashboardSlice';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import KPICard from '../../components/dashboard/KPICard';
import QuickActions from '../../components/dashboard/QuickActions';
import ActivityFeed from '../../components/dashboard/ActivityFeed';
import AlertsWidget from '../../components/dashboard/AlertsWidget';
import SectionHeader from '../../components/common/SectionHeader';
import SkeletonCard from '../../components/common/SkeletonCard';
import OfflineBanner from '../../components/common/OfflineBanner';
import Avatar from '../../components/common/Avatar';
import { Ionicons } from '@expo/vector-icons';
import { TouchableOpacity } from 'react-native';

import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { BottomTabParamList } from '../../navigation/types';

const DashboardScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<BottomTabNavigationProp<BottomTabParamList>>();
  const { user } = useAppSelector((s) => s.auth);
  const { stats, activity, alerts, loading, refreshing } = useAppSelector((s) => s.dashboard);
  const notificationCount = useAppSelector((s) => s.ui.notificationCount);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';

  useEffect(() => { dispatch(fetchDashboard()); }, [dispatch]);

  const onRefresh = useCallback(() => {
    dispatch(setRefreshing(true));
    dispatch(fetchDashboard());
  }, [dispatch]);

  const quickActions = [
    { label: 'New Order', icon: 'cart-outline' as const, color: colors.accent, bg: colors.infoBg, onPress: () => navigation.navigate('OrdersTab') },
    { label: 'Add Product', icon: 'cube-outline' as const, color: colors.success, bg: colors.successBg, onPress: () => navigation.navigate('InventoryTab') },
    { label: 'Add Expense', icon: 'wallet-outline' as const, color: colors.warning, bg: colors.warningBg, onPress: () => navigation.navigate('FinanceTab') },
    { label: 'View Reports', icon: 'bar-chart-outline' as const, color: colors.primary, bg: '#EEF2FF', onPress: () => navigation.navigate('ReportsTab') },
  ];

  const kpiCards = stats ? [
    { title: "Today's Revenue", value: stats.todayRevenue, isCurrency: true, change: stats.revenueChange, icon: 'trending-up-outline' as const, color: colors.accent },
    { title: 'Pending Orders', value: stats.pendingOrders, icon: 'cart-outline' as const, color: colors.warning },
    { title: 'Low Stock Items', value: stats.lowStockItems, icon: 'alert-circle-outline' as const, color: colors.error },
    { title: 'Present Today', value: `${stats.presentToday}/${stats.totalEmployees}`, icon: 'people-outline' as const, color: colors.success },
  ] : [];

  return (
    <View style={styles.flex}>
      <OfflineBanner />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.container, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + 80 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{greeting},</Text>
            <Text style={styles.userName}>{user?.name?.split(' ')[0] ?? 'User'} 👋</Text>
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity style={styles.bellWrapper} accessibilityLabel="Notifications">
              <Ionicons name="notifications-outline" size={24} color={colors.text.primary} />
              {notificationCount > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{notificationCount}</Text></View>}
            </TouchableOpacity>
            <Avatar name={user?.name ?? 'U'} uri={user?.avatar} size={38} />
          </View>
        </View>

        {/* KPI Cards */}
        <SectionHeader title="Overview" />
        {loading && !stats ? (
          <View style={styles.skeletonRow}>
            {[1, 2, 3].map(i => <SkeletonCard key={i} lines={2} />)}
          </View>
        ) : (
          <FlatList
            data={kpiCards}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(_, i) => String(i)}
            renderItem={({ item }) => (
              <KPICard title={item.title} value={item.value} isCurrency={item.isCurrency} change={item.change} icon={item.icon} color={item.color} />
            )}
            contentContainerStyle={styles.kpiList}
            snapToInterval={168}
            decelerationRate="fast"
          />
        )}

        {/* Quick Actions */}
        <View style={styles.section}>
          <SectionHeader title="Quick Actions" />
          <QuickActions actions={quickActions} />
        </View>

        {/* Alerts */}
        {alerts.length > 0 && (
          <View style={styles.section}>
            <SectionHeader title="Alerts" actionLabel="See All" onAction={() => {}} />
            <AlertsWidget alerts={alerts.slice(0, 3)} />
          </View>
        )}

        {/* Recent Activity */}
        <View style={styles.section}>
          <SectionHeader title="Recent Activity" />
          {loading && activity.length === 0 ? (
            <SkeletonCard lines={4} />
          ) : (
            <View style={styles.activityCard}>
              <ActivityFeed items={activity.slice(0, 8)} />
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { paddingHorizontal: spacing.base },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  greeting: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.text.secondary },
  userName: { fontFamily: typography.fonts.heading, fontSize: typography.sizes.xl, color: colors.text.primary },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bellWrapper: { position: 'relative', padding: 4 },
  badge: { position: 'absolute', top: 0, right: 0, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.error, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: typography.fonts.bodyMedium, fontSize: 9, color: '#fff' },
  skeletonRow: { flexDirection: 'row', gap: spacing.sm },
  kpiList: { paddingBottom: spacing.sm },
  section: { marginTop: spacing.lg },
  activityCard: { backgroundColor: colors.surface, borderRadius: 14, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
});

export default DashboardScreen;
