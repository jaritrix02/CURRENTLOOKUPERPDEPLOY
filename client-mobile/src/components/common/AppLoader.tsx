import React from 'react';
import { View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';

interface AppLoaderProps { message?: string; overlay?: boolean; }

const AppLoader: React.FC<AppLoaderProps> = ({ message, overlay = true }) => (
  <View style={[styles.container, overlay && styles.overlay]}>
    <ActivityIndicator size="large" color={colors.accent} />
    {message && <Text style={styles.message}>{message}</Text>}
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(245,247,250,0.85)', zIndex: 999 },
  message: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.text.secondary },
});

export default AppLoader;
