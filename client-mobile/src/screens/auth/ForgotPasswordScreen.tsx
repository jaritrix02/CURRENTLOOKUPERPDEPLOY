import React, { useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { authApi } from '../../api/auth.api';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import AppInput from '../../components/common/AppInput';
import AppButton from '../../components/common/AppButton';
import { AuthScreenNavigationProp } from '../../navigation/types';

const schema = yup.object({ email: yup.string().email('Invalid email').required('Email is required') });

const ForgotPasswordScreen: React.FC<{ navigation: AuthScreenNavigationProp<'ForgotPassword'> }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const { control, handleSubmit, formState: { errors } } = useForm<{ email: string }>({ resolver: yupResolver(schema) });

  const onSubmit = async ({ email }: { email: string }) => {
    setLoading(true); setError('');
    try {
      await authApi.forgotPassword(email);
      setSent(true);
    } catch {
      setError('Failed to send reset email. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.flex} contentContainerStyle={[styles.container, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={22} color={colors.text.inverse} />
        </TouchableOpacity>

        <View style={styles.logoWrapper}>
          <Ionicons name="lock-open-outline" size={36} color={colors.text.inverse} />
        </View>
        <Text style={styles.heading}>Forgot Password</Text>
        <Text style={styles.subheading}>Enter your email and we'll send you a reset link</Text>

        <View style={styles.card}>
          {sent ? (
            <View style={styles.successState}>
              <View style={styles.successIcon}>
                <Ionicons name="checkmark-circle" size={48} color={colors.success} />
              </View>
              <Text style={styles.successTitle}>Email Sent!</Text>
              <Text style={styles.successMsg}>Check your inbox for the password reset link.</Text>
              <AppButton label="Back to Login" onPress={() => navigation.navigate('Login')} fullWidth variant="outline" style={{ marginTop: spacing.lg }} />
            </View>
          ) : (
            <>
              {error ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle-outline" size={16} color={colors.error} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}
              <Controller
                control={control}
                name="email"
                render={({ field: { onChange, value } }) => (
                  <AppInput label="Email Address" leftIcon="mail-outline" placeholder="you@company.com" keyboardType="email-address" autoCapitalize="none" value={value} onChangeText={onChange} error={errors.email?.message} required />
                )}
              />
              <AppButton label="Send Reset Link" onPress={handleSubmit(onSubmit)} loading={loading} fullWidth size="lg" />
              <TouchableOpacity style={styles.backLink} onPress={() => navigation.navigate('Login')}>
                <Text style={styles.backLinkText}>← Back to Login</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.primary },
  container: { paddingHorizontal: spacing.xl, flexGrow: 1 },
  back: { marginBottom: spacing['2xl'] },
  logoWrapper: { width: 72, height: 72, borderRadius: 20, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  heading: { fontFamily: typography.fonts.heading, fontSize: typography.sizes['2xl'], color: colors.text.inverse, marginBottom: spacing.xs },
  subheading: { fontFamily: typography.fonts.body, fontSize: typography.sizes.base, color: colors.accentLight, marginBottom: spacing['2xl'] },
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.xl, padding: spacing.xl },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, backgroundColor: colors.errorBg, padding: spacing.sm, borderRadius: borderRadius.sm, marginBottom: spacing.md },
  errorText: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.error, flex: 1 },
  backLink: { alignItems: 'center', marginTop: spacing.lg },
  backLinkText: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: colors.accent },
  successState: { alignItems: 'center', gap: spacing.sm },
  successIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.successBg, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  successTitle: { fontFamily: typography.fonts.heading, fontSize: typography.sizes.xl, color: colors.text.primary },
  successMsg: { fontFamily: typography.fonts.body, fontSize: typography.sizes.base, color: colors.text.secondary, textAlign: 'center' },
});

export default ForgotPasswordScreen;
