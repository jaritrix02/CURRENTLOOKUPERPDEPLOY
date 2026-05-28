import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ActivityItem } from '../../api/dashboard.api';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { formatRelativeTime } from '../../utils/formatters';

const moduleIconMap: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  orders: 'cart-outline', inventory: 'cube-outline', hr: 'people-outline',
  finance: 'wallet-outline', auth: 'person-outline', reports: 'bar-chart-outline',
};

const ActivityFeed: React.FC<{ items: ActivityItem[] }> = ({ items }) => (
  <View>
    {items.map((item, idx) => (
      <View key={item.id} style={[styles.row, idx < items.length - 1 && styles.rowBorder]}>
        <View style={styles.iconWrapper}>
          <Ionicons name={moduleIconMap[item.module] ?? 'ellipse-outline'} size={16} color={colors.accent} />
        </View>
        <View style={styles.content}>
          <Text style={styles.message} numberOfLines={2}>{item.message}</Text>
          <Text style={styles.time}>{formatRelativeTime(item.timestamp)}</Text>
        </View>
      </View>
    ))}
  </View>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.sm },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  iconWrapper: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.infoBg, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  content: { flex: 1 },
  message: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.text.primary, marginBottom: 2 },
  time: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.text.muted },
});

export default ActivityFeed;
