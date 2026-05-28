import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Employee } from '../../api/hr.api';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import Avatar from '../common/Avatar';
import AppBadge from '../common/AppBadge';

interface EmployeeCardProps { employee: Employee; onPress: () => void; }

const statusVariant = (s: string): 'success' | 'warning' | 'error' | 'default' => {
  if (s === 'active') return 'success';
  if (s === 'on_leave') return 'warning';
  if (s === 'inactive') return 'error';
  return 'default';
};

const EmployeeCard: React.FC<EmployeeCardProps> = ({ employee, onPress }) => (
  <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.8} accessibilityLabel={`Employee: ${employee.name}`}>
    <Avatar name={employee.name} uri={employee.avatar} size={48} />
    <View style={styles.content}>
      <View style={styles.header}>
        <Text style={styles.name}>{employee.name}</Text>
        <AppBadge label={employee.status.replace('_', ' ')} variant={statusVariant(employee.status)} />
      </View>
      <Text style={styles.designation}>{employee.designation}</Text>
      <Text style={styles.department}>{employee.department}</Text>
    </View>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border, ...shadows.sm },
  content: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 2 },
  name: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.base, color: colors.text.primary, flex: 1 },
  designation: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.text.secondary },
  department: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.text.muted, marginTop: 2 },
});

export default React.memo(EmployeeCard);
