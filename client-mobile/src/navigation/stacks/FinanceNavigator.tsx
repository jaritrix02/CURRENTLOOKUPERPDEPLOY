import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { FinanceStackParamList } from '../types';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import FinanceDashboardScreen from '../../screens/finance/FinanceDashboardScreen';
import ExpensesScreen from '../../screens/finance/ExpensesScreen';
import InvoicesScreen from '../../screens/finance/InvoicesScreen';
import LedgerScreen from '../../screens/finance/LedgerScreen';

const Stack = createStackNavigator<FinanceStackParamList>();

const FinanceNavigator = () => (
  <Stack.Navigator screenOptions={{
    headerStyle: { backgroundColor: colors.primary },
    headerTintColor: colors.text.inverse,
    headerTitleStyle: { fontFamily: typography.fonts.subheading },
  }}>
    <Stack.Screen name="FinanceDashboard" component={FinanceDashboardScreen} options={{ title: 'Finance' }} />
    <Stack.Screen name="Expenses" component={ExpensesScreen} options={{ title: 'Expenses' }} />
    <Stack.Screen name="Invoices" component={InvoicesScreen} options={{ title: 'Invoices' }} />
    <Stack.Screen name="Ledger" component={LedgerScreen} options={{ title: 'Ledger' }} />
  </Stack.Navigator>
);

export default FinanceNavigator;
