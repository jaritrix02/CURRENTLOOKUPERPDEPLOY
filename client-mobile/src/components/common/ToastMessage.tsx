import React, { useEffect } from 'react';
import { Animated, Text, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { hideToast } from '../../store/slices/uiSlice';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const toastConfig = {
  success: { bg: colors.success, icon: 'checkmark-circle' as const },
  error: { bg: colors.error, icon: 'close-circle' as const },
  warning: { bg: colors.warning, icon: 'warning' as const },
  info: { bg: colors.info, icon: 'information-circle' as const },
};

const ToastMessage: React.FC = () => {
  const dispatch = useAppDispatch();
  const toast = useAppSelector((s) => s.ui.toast);
  const insets = useSafeAreaInsets();
  const translateY = React.useRef(new Animated.Value(-100)).current;

  useEffect(() => {
    if (toast.visible) {
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, tension: 80, friction: 10 }).start();
      const timer = setTimeout(() => {
        Animated.timing(translateY, { toValue: -100, duration: 300, useNativeDriver: true }).start(() => dispatch(hideToast()));
      }, toast.duration);
      return () => clearTimeout(timer);
    }
  }, [toast.visible, toast.duration, translateY, dispatch]);

  if (!toast.visible) return null;
  const config = toastConfig[toast.type];

  return (
    <Animated.View style={[styles.container, { top: insets.top + spacing.sm, transform: [{ translateY }], backgroundColor: config.bg }]}>
      <Ionicons name={config.icon} size={20} color="#fff" />
      <Text style={styles.message} numberOfLines={2}>{toast.message}</Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute', left: spacing.base, right: spacing.base,
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingHorizontal: spacing.base, paddingVertical: spacing.sm + 2,
    borderRadius: borderRadius.md, zIndex: 9999,
    ...shadows.lg,
  },
  message: { flex: 1, fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: '#fff' },
});

export default ToastMessage;
