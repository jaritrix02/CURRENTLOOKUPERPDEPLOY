import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Expense } from '../../api/finance.api';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { formatINR, formatDate } from '../../utils/formatters';
import { Ionicons } from '@expo/vector-icons';

interface ExpenseCardProps { expense: Expense; onDelete?: () => void; }

const ExpenseCard: React.FC<ExpenseCardProps> = ({ expense, onDelete }) => (
  <View style={styles.card}>
    <View style={styles.iconWrapper}>
      <Ionicons name="receipt-outline" size={20} color={colors.warning} />
    </View>
    <View style={styles.content}>
      <Text style={styles.description} numberOfLines={1}>{expense.description}</Text>
      <Text style={styles.category}>{expense.category}</Text>
      <Text style={styles.date}>{formatDate(expense.date)}</Text>
    </View>
    <View style={styles.right}>
      <Text style={styles.amount}>{formatINR(expense.amount)}</Text>
      {onDelete && (
        <TouchableOpacity onPress={onDelete} style={styles.deleteBtn} accessibilityLabel="Delete expense">
          <Ionicons name="trash-outline" size={16} color={colors.error} />
        </TouchableOpacity>
      )}
    </View>
  </View>
);

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border, ...shadows.sm },
  iconWrapper: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.warningBg, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, gap: 2 },
  description: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: colors.text.primary },
  category: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.accent },
  date: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.text.muted },
  right: { alignItems: 'flex-end', gap: spacing.xs },
  amount: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.md, color: colors.text.primary },
  deleteBtn: { padding: 4 },
});

export default React.memo(ExpenseCard);
