import React from 'react';
import { TouchableOpacity, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { shadows } from '../../theme/spacing';

interface FABProps {
  onPress: () => void;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  style?: ViewStyle;
  accessibilityLabel?: string;
}

const FAB: React.FC<FABProps> = ({ onPress, icon = 'add', style, accessibilityLabel = 'Add new' }) => (
  <TouchableOpacity
    style={[styles.fab, style]}
    onPress={onPress}
    activeOpacity={0.85}
    accessibilityLabel={accessibilityLabel}
    accessibilityRole="button"
  >
    <Ionicons name={icon} size={28} color={colors.text.inverse} />
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  fab: {
    position: 'absolute', bottom: 24, right: 24,
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center',
    ...shadows.lg,
  },
});

export default FAB;
