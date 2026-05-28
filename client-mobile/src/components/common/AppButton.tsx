import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';

type Variant = 'primary' | 'secondary' | 'danger' | 'outline' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  icon?: React.ReactNode;
  accessibilityLabel?: string;
}

const AppButton: React.FC<AppButtonProps> = ({
  label, onPress, variant = 'primary', size = 'md',
  loading = false, disabled = false, fullWidth = false,
  style, textStyle, icon, accessibilityLabel,
}) => {
  const isDisabled = disabled || loading;

  const containerStyle: ViewStyle = {
    ...styles.base,
    ...sizeStyles[size],
    ...variantStyles[variant].container,
    ...(fullWidth && { width: '100%' }),
    ...(isDisabled && styles.disabled),
    ...style,
  };

  const labelStyle: TextStyle = {
    ...styles.label,
    ...sizeLabelStyles[size],
    ...variantStyles[variant].label,
    ...textStyle,
  };

  return (
    <TouchableOpacity
      style={containerStyle}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.8}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'outline' || variant === 'ghost' ? colors.primary : colors.text.inverse} size="small" />
      ) : (
        <>
          {icon && icon}
          <Text style={labelStyle}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.md,
    gap: spacing.sm,
    ...shadows.sm,
  },
  label: { fontFamily: typography.fonts.bodyMedium },
  disabled: { opacity: 0.5 },
});

const sizeStyles: Record<Size, ViewStyle> = {
  sm: { paddingVertical: spacing.xs, paddingHorizontal: spacing.md, minHeight: 36 },
  md: { paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.lg, minHeight: 48 },
  lg: { paddingVertical: spacing.md, paddingHorizontal: spacing.xl, minHeight: 56 },
};

const sizeLabelStyles: Record<Size, TextStyle> = {
  sm: { fontSize: typography.sizes.sm },
  md: { fontSize: typography.sizes.base },
  lg: { fontSize: typography.sizes.md },
};

const variantStyles: Record<Variant, { container: ViewStyle; label: TextStyle }> = {
  primary: {
    container: { backgroundColor: colors.primary },
    label: { color: colors.text.inverse },
  },
  secondary: {
    container: { backgroundColor: colors.accent },
    label: { color: colors.text.inverse },
  },
  danger: {
    container: { backgroundColor: colors.error },
    label: { color: colors.text.inverse },
  },
  outline: {
    container: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.primary },
    label: { color: colors.primary },
  },
  ghost: {
    container: { backgroundColor: 'transparent' },
    label: { color: colors.primary },
  },
};

export default React.memo(AppButton);
