import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchEmployeeById } from '../../store/slices/hrSlice';
import { HRStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import { formatDate, formatINR } from '../../utils/formatters';
import Avatar from '../../components/common/Avatar';
import AppBadge from '../../components/common/AppBadge';
import AppButton from '../../components/common/AppButton';
import AppLoader from '../../components/common/AppLoader';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/useAuth';

import { HRStackParamList, HRScreenNavigationProp } from '../../navigation/types';

type Route = RouteProp<HRStackParamList, 'EmployeeDetail'>;

const EmployeeDetailScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<HRScreenNavigationProp<'EmployeeDetail'>>();
  const route = useRoute<Route>();
  const { employeeId } = route.params;
  const { selectedEmployee: emp, loading } = useAppSelector((s) => s.hr);
  const { canViewSalary, isAdmin } = { canViewSalary: true, isAdmin: useAuth().isAdmin };

  useEffect(() => { dispatch(fetchEmployeeById(employeeId)); }, [dispatch, employeeId]);

  if (loading && !emp) return <AppLoader />;
  if (!emp) return null;

  const statusVariant = (s: string) => s === 'active' ? 'success' : s === 'on_leave' ? 'warning' : 'error';

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      {/* Profile Header */}
      <View style={styles.profileHeader}>
        <Avatar name={emp.name} uri={emp.avatar} size={80} />
        <Text style={styles.name}>{emp.name}</Text>
        <Text style={styles.designation}>{emp.designation}</Text>
        <AppBadge label={emp.status.replace('_', ' ')} variant={statusVariant(emp.status) as 'success' | 'warning' | 'error'} size="md" dot />
        <Text style={styles.empId}>ID: {emp.employeeId}</Text>
      </View>

      {/* Contact */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Contact</Text>
        <TouchableOpacity style={styles.contactRow} onPress={() => Linking.openURL(`tel:${emp.phone}`)}>
          <Ionicons name="call-outline" size={18} color={colors.accent} />
          <Text style={styles.contactText}>{emp.phone}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.contactRow} onPress={() => Linking.openURL(`mailto:${emp.email}`)}>
          <Ionicons name="mail-outline" size={18} color={colors.accent} />
          <Text style={styles.contactText}>{emp.email}</Text>
        </TouchableOpacity>
      </View>

      {/* Details */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Employment</Text>
        <Row label="Department" value={emp.department} />
        <Row label="Work Type" value={emp.workType} />
        <Row label="Join Date" value={formatDate(emp.joinDate)} />
      </View>

      {/* Salary (restricted) */}
      {canViewSalary && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Compensation</Text>
          <Row label="Monthly Salary" value={formatINR(emp.salary)} highlight />
        </View>
      )}

      <View style={styles.actions}>
        <AppButton label="Mark Attendance" onPress={() => navigation.navigate('Attendance')} variant="outline" style={styles.btn} icon={<Ionicons name="calendar-outline" size={16} color={colors.primary} />} />
        {isAdmin && <AppButton label="Edit" onPress={() => {}} variant="primary" style={styles.btn} />}
      </View>
    </ScrollView>
  );
};

const Row: React.FC<{ label: string; value: string; highlight?: boolean }> = ({ label, value, highlight }) => (
  <View style={styles.row}>
    <Text style={styles.rowLabel}>{label}</Text>
    <Text style={[styles.rowValue, highlight && styles.rowHighlight]}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.base, paddingBottom: spacing['4xl'], gap: spacing.md },
  profileHeader: { backgroundColor: colors.surface, borderRadius: borderRadius.xl, padding: spacing.xl, alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.border },
  name: { fontFamily: typography.fonts.heading, fontSize: typography.sizes['2xl'], color: colors.text.primary },
  designation: { fontFamily: typography.fonts.body, fontSize: typography.sizes.base, color: colors.text.secondary },
  empId: { fontFamily: typography.fonts.mono, fontSize: typography.sizes.sm, color: colors.text.muted },
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: spacing.xs },
  cardTitle: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.base, color: colors.text.primary, marginBottom: spacing.xs },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  contactText: { fontFamily: typography.fonts.body, fontSize: typography.sizes.base, color: colors.accent },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowLabel: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.text.secondary },
  rowValue: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: colors.text.primary },
  rowHighlight: { fontFamily: typography.fonts.subheading, color: colors.primary },
  actions: { flexDirection: 'row', gap: spacing.sm },
  btn: { flex: 1 },
});

export default EmployeeDetailScreen;
