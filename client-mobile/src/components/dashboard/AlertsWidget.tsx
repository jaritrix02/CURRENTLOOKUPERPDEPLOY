import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AlertItem } from '../../api/dashboard.api';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';

const alertConfig = {
  warning: { bg: colors.warningBg, border: '#FDE68A', icon: 'warning-outline' as const, color: colors.warning },
  error: { bg: colors.errorBg, border: '#FECACA', icon: 'alert-circle-outline' as const, color: colors.error },
  info: { bg: colors.infoBg, border: '#BFDBFE', icon: 'information-circle-outline' as const, color: colors.info },
};

const AlertsWidget: React.FC<{ alerts: AlertItem[] }> = ({ alerts }) => (
  <View style={styles.container}>
    {alerts.map((alert) => {
      const cfg = alertConfig[alert.severity];
      return (
        <View key={alert.id} style={[styles.alert, { backgroundColor: cfg.bg, borderColor: cfg.border }]}>
          <Ionicons name={cfg.icon} size={18} color={cfg.color} />
          <View style={styles.content}>
            <Text style={[styles.title, { color: cfg.color }]}>{alert.title}</Text>
            <Text style={styles.description}>{alert.description}</Text>
          </View>
        </View>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  alert: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: borderRadius.md, borderWidth: 1 },
  content: { flex: 1 },
  title: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, marginBottom: 2 },
  description: { fontFamily: typography.fonts.body, fontSize: typography.sizes.xs, color: colors.text.secondary },
});

export default AlertsWidget;
