import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppSelector } from '../../store/hooks';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';

const OfflineBanner: React.FC = () => {
  const isOnline = useAppSelector((s) => s.ui.isOnline);
  if (isOnline) return null;
  return (
    <View style={styles.banner}>
      <Ionicons name="cloud-offline-outline" size={16} color={colors.text.inverse} />
      <Text style={styles.text}>You are offline — showing cached data</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.text.secondary, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center',
    paddingVertical: spacing.xs, paddingHorizontal: spacing.md, gap: spacing.xs,
  },
  text: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.xs, color: colors.text.inverse },
});

export default OfflineBanner;
