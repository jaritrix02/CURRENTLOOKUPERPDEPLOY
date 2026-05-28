import React from 'react';
import { ScrollView, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';

interface FilterChip { label: string; value: string; }

interface FilterChipsProps {
  chips: FilterChip[];
  selected: string;
  onSelect: (value: string) => void;
}

const FilterChips: React.FC<FilterChipsProps> = ({ chips, selected, onSelect }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.container}>
    {chips.map((chip) => {
      const isSelected = chip.value === selected;
      return (
        <TouchableOpacity
          key={chip.value}
          style={[styles.chip, isSelected && styles.chipSelected]}
          onPress={() => onSelect(chip.value)}
          activeOpacity={0.7}
          accessibilityLabel={chip.label}
          accessibilityState={{ selected: isSelected }}
        >
          <Text style={[styles.label, isSelected && styles.labelSelected]}>{chip.label}</Text>
        </TouchableOpacity>
      );
    })}
  </ScrollView>
);

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.base, gap: spacing.sm, paddingVertical: spacing.xs },
  chip: {
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2,
    borderRadius: borderRadius.full, borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  label: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: colors.text.secondary },
  labelSelected: { color: colors.text.inverse },
});

export default React.memo(FilterChips);
