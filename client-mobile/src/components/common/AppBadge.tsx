import React from 'react';
import { Text, StyleSheet, ViewStyle, TextStyle, View } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';

type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'default';
type BadgeSize = 'sm' | 'md';

interface AppBadgeProps {
  label: string;
  variant?: BadgeVariant;
  size?: BadgeSize;
  style?: ViewStyle;
  textStyle?: TextStyle;
  dot?: boolean;
}

const variantConfig: Record<BadgeVariant, { bg: string; text: string; border: string }> = {
  success: { bg: colors.successBg, text: colors.success, border: '#BBF7D0' },
  warning: { bg: colors.warningBg, text: colors.warning, border: '#FDE68A' },
  error: { bg: colors.errorBg, text: colors.error, border: '#FECACA' },
  info: { bg: colors.infoBg, text: colors.info, border: '#BFDBFE' },
  default: { bg: colors.divider, text: colors.text.secondary, border: colors.border },
};

const AppBadge: React.FC<AppBadgeProps> = ({ label, variant = 'default', size = 'sm', style, textStyle, dot }) => {
  const config = variantConfig[variant];
  return (
    <View style={[
      styles.badge,
      size === 'md' && styles.badgeMd,
      { backgroundColor: config.bg, borderColor: config.border },
      style,
    ]}>
      {dot && <View style={[styles.dot, { backgroundColor: config.text }]} />}
      <Text style={[styles.label, size === 'md' && styles.labelMd, { color: config.text }, textStyle]}>
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: spacing.sm, paddingVertical: 3,
    borderRadius: borderRadius.full, borderWidth: 1, alignSelf: 'flex-start',
  },
  badgeMd: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  dot: { width: 6, height: 6, borderRadius: 3 },
  label: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.xs },
  labelMd: { fontSize: typography.sizes.sm },
});

export default React.memo(AppBadge);
