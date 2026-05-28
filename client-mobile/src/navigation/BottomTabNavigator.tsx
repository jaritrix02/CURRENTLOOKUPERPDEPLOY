import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomTabParamList } from './types';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';
import { useAuth } from '../hooks/useAuth';

import DashboardScreen from '../screens/dashboard/DashboardScreen';
import InventoryNavigator from './stacks/InventoryNavigator';
import OrdersNavigator from './stacks/OrdersNavigator';
import HRNavigator from './stacks/HRNavigator';
import FinanceNavigator from './stacks/FinanceNavigator';
import ProfileNavigator from './stacks/ProfileNavigator';

const Tab = createBottomTabNavigator<BottomTabParamList>();

const BottomTabNavigator = () => {
  const { canAccess } = useAuth();
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.text.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 60 + (Platform.OS === 'ios' ? insets.bottom : 0),
          paddingBottom: Platform.OS === 'ios' ? insets.bottom : 8,
          paddingTop: 8,
        },
        tabBarLabelStyle: { fontFamily: typography.fonts.bodyMedium, fontSize: 11 },
        tabBarIcon: ({ color, size, focused }) => {
          const iconMap: Record<string, { focused: React.ComponentProps<typeof Ionicons>['name']; outline: React.ComponentProps<typeof Ionicons>['name'] }> = {
            DashboardTab: { focused: 'home', outline: 'home-outline' },
            InventoryTab: { focused: 'cube', outline: 'cube-outline' },
            OrdersTab: { focused: 'cart', outline: 'cart-outline' },
            HRTab: { focused: 'people', outline: 'people-outline' },
            FinanceTab: { focused: 'wallet', outline: 'wallet-outline' },
            ProfileTab: { focused: 'person', outline: 'person-outline' },
          };
          const icons = iconMap[route.name] ?? { focused: 'ellipse', outline: 'ellipse-outline' };
          return (
            <View style={{ alignItems: 'center' }}>
              <Ionicons name={focused ? icons.focused : icons.outline} size={size} color={color} />
            </View>
          );
        },
      })}
    >
      <Tab.Screen name="DashboardTab" component={DashboardScreen} options={{ tabBarLabel: 'Dashboard' }} />
      {canAccess('inventory') && (
        <Tab.Screen name="InventoryTab" component={InventoryNavigator} options={{ tabBarLabel: 'Inventory' }} />
      )}
      {canAccess('orders') && (
        <Tab.Screen name="OrdersTab" component={OrdersNavigator} options={{ tabBarLabel: 'Orders' }} />
      )}
      {canAccess('hr') && (
        <Tab.Screen name="HRTab" component={HRNavigator} options={{ tabBarLabel: 'HR' }} />
      )}
      {canAccess('finance') && (
        <Tab.Screen name="FinanceTab" component={FinanceNavigator} options={{ tabBarLabel: 'Finance' }} />
      )}
      <Tab.Screen name="ProfileTab" component={ProfileNavigator} options={{ tabBarLabel: 'Profile' }} />
    </Tab.Navigator>
  );
};

export default BottomTabNavigator;
