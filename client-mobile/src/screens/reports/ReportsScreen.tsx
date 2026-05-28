import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Share } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import AppLoader from '../../components/common/AppLoader';
import SectionHeader from '../../components/common/SectionHeader';

const ReportsScreen: React.FC = () => {
  const reportTypes = [
    { title: 'Sales Report', icon: 'cart-outline', color: colors.accent, desc: 'Detailed sales performance by period' },
    { title: 'Inventory Report', icon: 'cube-outline', color: colors.success, desc: 'Current stock levels and valuation' },
    { title: 'HR Attendance', icon: 'people-outline', color: colors.info, desc: 'Monthly attendance summary' },
    { title: 'Expense Summary', icon: 'receipt-outline', color: colors.warning, desc: 'Categorized spending report' },
    { title: 'Profit & Loss', icon: 'trending-up-outline', color: colors.primary, desc: 'Net income statement' },
  ];

  const handleDownload = (report: string) => {
    // Mock download/share
    Share.share({
      message: `Downloading ${report} from NexusERP...`,
      title: report,
    });
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.content}>
        <SectionHeader title="Available Reports" />
        
        {reportTypes.map((item) => (
          <TouchableOpacity 
            key={item.title} 
            style={styles.card}
            onPress={() => handleDownload(item.title)}
          >
            <View style={[styles.iconBox, { backgroundColor: item.color + '15' }]}>
              <Ionicons name={item.icon as any} size={24} color={item.color} />
            </View>
            <View style={styles.flex1}>
              <Text style={styles.reportTitle}>{item.title}</Text>
              <Text style={styles.reportDesc}>{item.desc}</Text>
            </View>
            <Ionicons name="download-outline" size={20} color={colors.text.muted} />
          </TouchableOpacity>
        ))}

        <View style={styles.recentSection}>
          <SectionHeader title="Recently Generated" />
          <View style={styles.recentItem}>
            <Ionicons name="document-outline" size={20} color={colors.text.secondary} />
            <View style={styles.flex1}>
              <Text style={styles.recentTitle}>Monthly_Sales_May.pdf</Text>
              <Text style={styles.recentMeta}>2.4 MB | 2 hours ago</Text>
            </View>
            <TouchableOpacity style={styles.actionBtn}>
              <Ionicons name="share-social-outline" size={18} color={colors.accent} />
            </TouchableOpacity>
          </View>
          <View style={styles.recentItem}>
            <Ionicons name="document-outline" size={20} color={colors.text.secondary} />
            <View style={styles.flex1}>
              <Text style={styles.recentTitle}>Inventory_Audit_Q2.xlsx</Text>
              <Text style={styles.recentMeta}>1.1 MB | Yesterday</Text>
            </View>
            <TouchableOpacity style={styles.actionBtn}>
              <Ionicons name="share-social-outline" size={18} color={colors.accent} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.base,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  reportTitle: {
    fontFamily: typography.fonts.subheading,
    fontSize: typography.sizes.base,
    color: colors.text.primary,
  },
  reportDesc: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.xs,
    color: colors.text.secondary,
    marginTop: 2,
  },
  recentSection: {
    marginTop: spacing.xl,
  },
  recentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  recentTitle: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: typography.sizes.sm,
    color: colors.text.primary,
    marginLeft: spacing.sm,
  },
  recentMeta: {
    fontFamily: typography.fonts.body,
    fontSize: 10,
    color: colors.text.muted,
    marginLeft: spacing.sm,
    marginTop: 2,
  },
  actionBtn: {
    padding: 8,
  },
});

export default ReportsScreen;
