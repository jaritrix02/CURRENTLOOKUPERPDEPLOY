import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { InventoryStackParamList } from '../types';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import InventoryListScreen from '../../screens/inventory/InventoryListScreen';
import InventoryDetailScreen from '../../screens/inventory/InventoryDetailScreen';
import AddEditProductScreen from '../../screens/inventory/AddEditProductScreen';

const Stack = createStackNavigator<InventoryStackParamList>();

const InventoryNavigator = () => (
  <Stack.Navigator
    screenOptions={{
      headerStyle: { backgroundColor: colors.primary },
      headerTintColor: colors.text.inverse,
      headerTitleStyle: { fontFamily: typography.fonts.subheading },
    }}
  >
    <Stack.Screen name="InventoryList" component={InventoryListScreen} options={{ title: 'Inventory' }} />
    <Stack.Screen name="InventoryDetail" component={InventoryDetailScreen} options={{ title: 'Product Details' }} />
    <Stack.Screen name="AddEditProduct" component={AddEditProductScreen} options={({ route }) => ({
      title: route.params?.productId ? 'Edit Product' : 'Add Product',
    })} />
  </Stack.Navigator>
);

export default InventoryNavigator;
