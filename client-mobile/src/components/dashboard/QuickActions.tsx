import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';

interface QuickAction {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  bg: string;
  onPress: () => void;
}

interface QuickActionsProps { actions: QuickAction[]; }

const QuickActions: React.FC<QuickActionsProps> = ({ actions }) => (
  <View style={styles.grid}>
    {actions.slice(0, 4).map((action, i) => (
      <TouchableOpacity key={i} style={styles.item} onPress={action.onPress} activeOpacity={0.8} accessibilityLabel={action.label}>
        <View style={[styles.iconWrapper, { backgroundColor: action.bg }]}>
          <Ionicons name={action.icon} size={24} color={action.color} />
        </View>
        <Text style={styles.label}>{action.label}</Text>
      </TouchableOpacity>
    ))}
  </View>
);

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  item: { width: '47%', backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.md, alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.border },
  iconWrapper: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: colors.text.primary, textAlign: 'center' },
});

export default QuickActions;
