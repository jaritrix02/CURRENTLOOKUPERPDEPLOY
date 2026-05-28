import React from 'react';
import { View, TextInput, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';

interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  onClear?: () => void;
}

const SearchBar: React.FC<SearchBarProps> = ({ value, onChangeText, placeholder = 'Search...', onClear }) => (
  <View style={styles.container}>
    <Ionicons name="search-outline" size={18} color={colors.text.muted} style={styles.icon} />
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.text.muted}
      returnKeyType="search"
      clearButtonMode="never"
      accessibilityLabel="Search"
    />
    {value.length > 0 && (
      <TouchableOpacity onPress={() => { onChangeText(''); onClear?.(); }} accessibilityLabel="Clear search">
        <Ionicons name="close-circle" size={18} color={colors.text.muted} style={styles.clear} />
      </TouchableOpacity>
    )}
  </View>
);

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md,
    height: 46,
  },
  icon: { marginRight: spacing.xs },
  input: { flex: 1, fontFamily: typography.fonts.body, fontSize: typography.sizes.base, color: colors.text.primary },
  clear: { marginLeft: spacing.xs },
});

export default React.memo(SearchBar);
