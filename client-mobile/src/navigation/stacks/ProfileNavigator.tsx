import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { ProfileStackParamList } from '../types';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import ProfileScreen from '../../screens/profile/ProfileScreen';
import SettingsScreen from '../../screens/profile/SettingsScreen';

const Stack = createStackNavigator<ProfileStackParamList>();

const ProfileNavigator = () => (
  <Stack.Navigator screenOptions={{
    headerStyle: { backgroundColor: colors.primary },
    headerTintColor: colors.text.inverse,
    headerTitleStyle: { fontFamily: typography.fonts.subheading },
  }}>
    <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'My Profile' }} />
    <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings' }} />
  </Stack.Navigator>
);

export default ProfileNavigator;
