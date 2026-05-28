import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { logoutThunk } from '../../store/slices/authSlice';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import Avatar from '../../components/common/Avatar';
import AppButton from '../../components/common/AppButton';

import { ProfileScreenNavigationProp } from '../../navigation/types';

const ProfileScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<ProfileScreenNavigationProp<'Profile'>>();
  const { user } = useAppSelector((s) => s.auth);

  const handleLogout = () => {
    dispatch(logoutThunk());
  };

  const menuItems = [
    { title: 'Security & Password', icon: 'lock-closed-outline', route: 'Settings' },
    { title: 'Notification Settings', icon: 'notifications-outline', route: 'Settings' },
    { title: 'Language', icon: 'language-outline', route: 'Settings', value: 'English' },
    { title: 'Help & Support', icon: 'help-circle-outline', route: 'Settings' },
  ];

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Avatar name={user?.name || 'U'} size={100} uri={user?.avatar} />
        <Text style={styles.name}>{user?.name}</Text>
        <Text style={styles.role}>{user?.role.replace('_', ' ')}</Text>
        <Text style={styles.email}>{user?.email}</Text>
        
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>124</Text>
            <Text style={styles.statLabel}>Days Joined</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.statBox}>
            <Text style={styles.statValue}>98%</Text>
            <Text style={styles.statLabel}>Attendance</Text>
          </View>
        </View>
      </View>

      <View style={styles.menuSection}>
        {menuItems.map((item, index) => (
          <TouchableOpacity 
            key={item.title} 
            style={[styles.menuItem, index === menuItems.length - 1 && { borderBottomWidth: 0 }]}
            onPress={() => navigation.navigate(item.route)}
          >
            <View style={styles.menuLeft}>
              <Ionicons name={item.icon as any} size={22} color={colors.primary} />
              <Text style={styles.menuTitle}>{item.title}</Text>
            </View>
            <View style={styles.menuRight}>
              {item.value && <Text style={styles.menuValue}>{item.value}</Text>}
              <Ionicons name="chevron-forward" size={18} color={colors.text.muted} />
            </View>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.footer}>
        <AppButton 
          label="Logout" 
          onPress={handleLogout} 
          variant="outline" 
          style={styles.logoutBtn}
          icon={<Ionicons name="log-out-outline" size={18} color={colors.error} />}
        />
        <Text style={styles.version}>NexusERP Mobile v1.0.0 (Production)</Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    alignItems: 'center',
    padding: spacing.xl,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  name: {
    fontFamily: typography.fonts.heading,
    fontSize: typography.sizes.xl,
    color: colors.text.primary,
    marginTop: spacing.md,
  },
  role: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: typography.sizes.sm,
    color: colors.accent,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  email: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.sm,
    color: colors.text.secondary,
    marginTop: 4,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xl,
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    width: '100%',
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: typography.fonts.subheading,
    fontSize: typography.sizes.md,
    color: colors.text.primary,
  },
  statLabel: {
    fontFamily: typography.fonts.body,
    fontSize: 10,
    color: colors.text.muted,
  },
  divider: {
    width: 1,
    height: 30,
    backgroundColor: colors.border,
  },
  menuSection: {
    marginTop: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  menuItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    marginLeft: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuTitle: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: typography.sizes.sm,
    color: colors.text.primary,
    marginLeft: spacing.md,
  },
  menuRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuValue: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.xs,
    color: colors.text.muted,
    marginRight: spacing.xs,
  },
  footer: {
    padding: spacing.xl,
    alignItems: 'center',
  },
  logoutBtn: {
    width: '100%',
    borderColor: colors.error,
  },
  version: {
    fontFamily: typography.fonts.body,
    fontSize: 10,
    color: colors.text.muted,
    marginTop: spacing.lg,
  },
});

export default ProfileScreen;
