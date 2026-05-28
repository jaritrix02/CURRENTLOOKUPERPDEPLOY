import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import AppButton from './AppButton';

interface EmptyStateProps {
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

const EmptyState: React.FC<EmptyStateProps> = ({ icon = 'file-tray-outline', title, message, actionLabel, onAction }) => (
  <View style={styles.container}>
    <View style={styles.iconWrapper}>
      <Ionicons name={icon} size={52} color={colors.text.muted} />
    </View>
    <Text style={styles.title}>{title}</Text>
    {message && <Text style={styles.message}>{message}</Text>}
    {actionLabel && onAction && (
      <AppButton label={actionLabel} onPress={onAction} variant="outline" style={{ marginTop: spacing.lg }} />
    )}
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing['3xl'] },
  iconWrapper: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.divider, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  title: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.lg, color: colors.text.primary, textAlign: 'center', marginBottom: spacing.sm },
  message: { fontFamily: typography.fonts.body, fontSize: typography.sizes.base, color: colors.text.secondary, textAlign: 'center', lineHeight: 22 },
});

export default EmptyState;
