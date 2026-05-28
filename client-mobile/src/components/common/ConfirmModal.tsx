import React from 'react';
import { View, Text, Modal, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import AppButton from './AppButton';

interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
  visible, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel',
  destructive = false, onConfirm, onCancel,
}) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
    <View style={styles.overlay}>
      <View style={styles.card}>
        <View style={styles.iconRow}>
          <View style={[styles.iconWrapper, { backgroundColor: destructive ? colors.errorBg : colors.infoBg }]}>
            <Ionicons name={destructive ? 'warning-outline' : 'help-circle-outline'} size={28} color={destructive ? colors.error : colors.info} />
          </View>
          <TouchableOpacity onPress={onCancel} style={styles.close} accessibilityLabel="Close">
            <Ionicons name="close" size={22} color={colors.text.muted} />
          </TouchableOpacity>
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>
        <View style={styles.actions}>
          <AppButton label={cancelLabel} onPress={onCancel} variant="outline" style={styles.btn} />
          <AppButton label={confirmLabel} onPress={onConfirm} variant={destructive ? 'danger' : 'primary'} style={styles.btn} />
        </View>
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.xl, padding: spacing.xl, width: '100%', ...shadows.lg },
  iconRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.md },
  iconWrapper: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  close: { padding: 4 },
  title: { fontFamily: typography.fonts.subheading, fontSize: typography.sizes.lg, color: colors.text.primary, marginBottom: spacing.sm },
  message: { fontFamily: typography.fonts.body, fontSize: typography.sizes.base, color: colors.text.secondary, lineHeight: 22, marginBottom: spacing.xl },
  actions: { flexDirection: 'row', gap: spacing.sm },
  btn: { flex: 1 },
});

export default ConfirmModal;
