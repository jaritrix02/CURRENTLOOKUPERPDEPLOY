import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { OrdersStackParamList } from '../types';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import OrdersListScreen from '../../screens/orders/OrdersListScreen';
import OrderDetailScreen from '../../screens/orders/OrderDetailScreen';
import CreateOrderScreen from '../../screens/orders/CreateOrderScreen';

const Stack = createStackNavigator<OrdersStackParamList>();

const OrdersNavigator = () => (
  <Stack.Navigator screenOptions={{
    headerStyle: { backgroundColor: colors.primary },
    headerTintColor: colors.text.inverse,
    headerTitleStyle: { fontFamily: typography.fonts.subheading },
  }}>
    <Stack.Screen name="OrdersList" component={OrdersListScreen} options={{ title: 'Orders' }} />
    <Stack.Screen name="OrderDetail" component={OrderDetailScreen} options={{ title: 'Order Details' }} />
    <Stack.Screen name="CreateOrder" component={CreateOrderScreen} options={{ title: 'New Order' }} />
  </Stack.Navigator>
);

export default OrdersNavigator;
