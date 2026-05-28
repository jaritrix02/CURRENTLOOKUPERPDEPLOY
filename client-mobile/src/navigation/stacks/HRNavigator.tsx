import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { HRStackParamList } from '../types';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import EmployeeListScreen from '../../screens/hr/EmployeeListScreen';
import EmployeeDetailScreen from '../../screens/hr/EmployeeDetailScreen';
import AttendanceScreen from '../../screens/hr/AttendanceScreen';
import PayrollScreen from '../../screens/hr/PayrollScreen';

const Stack = createStackNavigator<HRStackParamList>();

const HRNavigator = () => (
  <Stack.Navigator screenOptions={{
    headerStyle: { backgroundColor: colors.primary },
    headerTintColor: colors.text.inverse,
    headerTitleStyle: { fontFamily: typography.fonts.subheading },
  }}>
    <Stack.Screen name="EmployeeList" component={EmployeeListScreen} options={{ title: 'Human Resources' }} />
    <Stack.Screen name="EmployeeDetail" component={EmployeeDetailScreen} options={{ title: 'Employee Details' }} />
    <Stack.Screen name="Attendance" component={AttendanceScreen} options={{ title: 'Attendance' }} />
    <Stack.Screen name="Payroll" component={PayrollScreen} options={{ title: 'Payroll' }} />
  </Stack.Navigator>
);

export default HRNavigator;
