import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, TextInputProps, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';

interface AppInputProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: React.ComponentProps<typeof Ionicons>['name'];
  rightIcon?: React.ComponentProps<typeof Ionicons>['name'];
  onRightIconPress?: () => void;
  containerStyle?: ViewStyle;
  required?: boolean;
}

const AppInput: React.FC<AppInputProps> = ({
  label, error, hint, leftIcon, rightIcon, onRightIconPress,
  containerStyle, required, secureTextEntry, ...rest
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [isSecure, setIsSecure] = useState(secureTextEntry ?? false);

  const borderColor = error ? colors.error : isFocused ? colors.accent : colors.border;

  return (
    <View style={[styles.container, containerStyle]}>
      {label && (
        <Text style={styles.label}>
          {label}
          {required && <Text style={styles.required}> *</Text>}
        </Text>
      )}
      <View style={[styles.inputWrapper, { borderColor }]}>
        {leftIcon && (
          <Ionicons name={leftIcon} size={18} color={isFocused ? colors.accent : colors.text.muted} style={styles.leftIcon} />
        )}
        <TextInput
          style={[styles.input, leftIcon && styles.inputWithLeft, (rightIcon || secureTextEntry) && styles.inputWithRight]}
          placeholderTextColor={colors.text.muted}
          secureTextEntry={isSecure}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          {...rest}
        />
        {secureTextEntry ? (
          <TouchableOpacity onPress={() => setIsSecure(!isSecure)} style={styles.rightIcon} accessibilityLabel="Toggle password visibility">
            <Ionicons name={isSecure ? 'eye-outline' : 'eye-off-outline'} size={18} color={colors.text.muted} />
          </TouchableOpacity>
        ) : rightIcon ? (
          <TouchableOpacity onPress={onRightIconPress} style={styles.rightIcon} disabled={!onRightIconPress}>
            <Ionicons name={rightIcon} size={18} color={colors.text.muted} />
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { marginBottom: spacing.md },
  label: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: colors.text.secondary, marginBottom: spacing.xs },
  required: { color: colors.error },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderWidth: 1.5,
    borderRadius: borderRadius.md, minHeight: 48,
  },
  input: {
    flex: 1, paddingHorizontal: spacing.md,
    fontFamily: typography.fonts.body, fontSize: typography.sizes.base,
    color: colors.text.primary,
  },
  inputWithLeft: { paddingLeft: spacing.xs },
  inputWithRight: { paddingRight: spacing.xs },
  leftIcon: { paddingLeft: spacing.md },
  rightIcon: { paddingRight: spacing.md },
  error: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.error, marginTop: spacing.xs },
  hint: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.text.muted, marginTop: spacing.xs },
});

export default React.memo(AppInput);
