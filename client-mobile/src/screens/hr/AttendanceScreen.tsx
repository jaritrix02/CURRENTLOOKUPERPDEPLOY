import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert } from 'react-native';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchAttendance, markAttendance, fetchEmployees } from '../../store/slices/hrSlice';
import { format } from 'date-fns';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import AppButton from '../../components/common/AppButton';
import AppLoader from '../../components/common/AppLoader';
import Avatar from '../../components/common/Avatar';
import { Ionicons } from '@expo/vector-icons';
import { ATTENDANCE_STATUS } from '../../utils/constants';
import type { AttendanceStatus } from '../../utils/constants';

type AttendanceMap = Record<string, AttendanceStatus>;

const STATUS_CYCLE: AttendanceStatus[] = ['P', 'A', 'L', 'H', 'HD'];
const STATUS_COLORS: Record<AttendanceStatus, { bg: string; text: string; label: string }> = {
  P: { bg: colors.successBg, text: colors.success, label: 'Present' },
  A: { bg: colors.errorBg, text: colors.error, label: 'Absent' },
  L: { bg: colors.warningBg, text: colors.warning, label: 'Leave' },
  H: { bg: colors.divider, text: colors.text.muted, label: 'Holiday' },
  HD: { bg: '#FFF7ED', text: '#F97316', label: 'Half Day' },
};

const AttendanceScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const [selectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [attendance, setAttendance] = useState<AttendanceMap>({});
  const [saving, setSaving] = useState(false);
  const { employees, attendanceRecords, attendanceLoading } = useAppSelector((s) => s.hr);

  useEffect(() => {
    dispatch(fetchEmployees({}));
    dispatch(fetchAttendance(selectedDate));
  }, [dispatch, selectedDate]);

  useEffect(() => {
    const map: AttendanceMap = {};
    attendanceRecords.forEach((r) => { map[r.employeeId] = r.status as AttendanceStatus; });
    employees.forEach((e) => { if (!map[e.id]) map[e.id] = 'P'; });
    setAttendance(map);
  }, [attendanceRecords, employees]);

  const toggleStatus = (empId: string) => {
    setAttendance((prev) => {
      const cur = prev[empId] ?? 'P';
      const idx = STATUS_CYCLE.indexOf(cur);
      const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
      return { ...prev, [empId]: next };
    });
  };

  const markAllPresent = () => {
    const all: AttendanceMap = {};
    employees.forEach((e) => { all[e.id] = 'P'; });
    setAttendance(all);
  };

  const saveAttendance = async () => {
    setSaving(true);
    const records = Object.entries(attendance).map(([empId, status]) => ({
      employeeId: empId, date: selectedDate, status,
    }));
    await dispatch(markAttendance(records));
    setSaving(false);
    Alert.alert('Success', 'Attendance saved successfully');
  };

  if (attendanceLoading) return <AppLoader />;

  return (
    <View style={styles.flex}>
      <View style={styles.header}>
        <View style={styles.dateWrapper}>
          <Ionicons name="calendar-outline" size={18} color={colors.primary} />
          <Text style={styles.dateText}>{format(new Date(selectedDate), 'dd MMM yyyy')}</Text>
        </View>
        <AppButton label="All Present" onPress={markAllPresent} variant="outline" size="sm" />
      </View>

      <FlatList
        data={employees}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => {
          const status = attendance[item.id] ?? 'P';
          const config = STATUS_COLORS[status];
          return (
            <View style={styles.row}>
              <Avatar name={item.name} uri={item.avatar} size={40} />
              <View style={styles.empInfo}>
                <Text style={styles.empName}>{item.name}</Text>
                <Text style={styles.empDesig}>{item.designation}</Text>
              </View>
              <TouchableOpacity
                style={[styles.statusBadge, { backgroundColor: config.bg }]}
                onPress={() => toggleStatus(item.id)}
                accessibilityLabel={`Toggle attendance for ${item.name}`}
              >
                <Text style={[styles.statusText, { color: config.text }]}>{status}</Text>
              </TouchableOpacity>
            </View>
          );
        }}
        contentContainerStyle={styles.list}
        initialNumToRender={15}
      />

      <View style={styles.footer}>
        <AppButton label="Save Attendance" onPress={saveAttendance} loading={saving} fullWidth size="lg" />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.base, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  dateWrapper: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dateText: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.base, color: colors.text.primary },
  list: { padding: spacing.base, gap: spacing.xs, paddingBottom: 100 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: borderRadius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  empInfo: { flex: 1 },
  empName: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: colors.text.primary },
  empDesig: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.text.muted },
  statusBadge: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statusText: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.md },
  footer: { padding: spacing.base, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
});

export default AttendanceScreen;
