import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Invoice } from '../../api/finance.api';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { formatINR, formatDate } from '../../utils/formatters';
import AppBadge from '../common/AppBadge';

interface InvoiceCardProps { invoice: Invoice; }

const statusVariant = (s: string): 'success' | 'warning' | 'error' | 'default' => {
  if (s === 'paid') return 'success';
  if (s === 'overdue') return 'error';
  if (s === 'unpaid') return 'warning';
  return 'default';
};

const InvoiceCard: React.FC<InvoiceCardProps> = ({ invoice }) => (
  <View style={[styles.card, invoice.status === 'overdue' && styles.overdue]}>
    <View style={styles.header}>
      <View>
        <Text style={styles.invoiceNum}>#{invoice.invoiceNumber}</Text>
        <Text style={styles.client}>{invoice.clientName}</Text>
      </View>
      <AppBadge label={invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)} variant={statusVariant(invoice.status)} />
    </View>
    <View style={styles.footer}>
      <Text style={styles.due}>Due: {formatDate(invoice.dueDate)}</Text>
      <Text style={styles.amount}>{formatINR(invoice.totalAmount)}</Text>
    </View>
  </View>
);

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border, ...shadows.sm, gap: spacing.sm },
  overdue: { borderColor: colors.error, borderWidth: 1.5 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  invoiceNum: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.base, color: colors.text.primary },
  client: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.text.secondary, marginTop: 2 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  due: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.text.muted },
  amount: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.md, color: colors.primary },
});

export default React.memo(InvoiceCard);
