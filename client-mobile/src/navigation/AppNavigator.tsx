import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { useColorScheme } from 'react-native';
import { DefaultTheme, DarkTheme } from '@react-navigation/native';
import { useAppSelector } from '../store/hooks';
import AuthNavigator from './AuthNavigator';
import BottomTabNavigator from './BottomTabNavigator';
import { colors } from '../theme/colors';

const AppNavigator = () => {
  const scheme = useColorScheme();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const themePref = useAppSelector((s) => s.ui.themePref);

  const isDark = themePref === 'dark' || (themePref === 'system' && scheme === 'dark');

  const navTheme = isDark
    ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          primary: colors.accent,
          background: colors.dark.background,
          card: colors.dark.surface,
          text: colors.dark.text.primary,
          border: colors.dark.border,
        },
      }
    : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          primary: colors.primary,
          background: colors.background,
          card: colors.surface,
          text: colors.text.primary,
          border: colors.border,
        },
      };

  return (
    <NavigationContainer theme={navTheme}>
      {isAuthenticated ? <BottomTabNavigator /> : <AuthNavigator />}
    </NavigationContainer>
  );
};

export default AppNavigator;
