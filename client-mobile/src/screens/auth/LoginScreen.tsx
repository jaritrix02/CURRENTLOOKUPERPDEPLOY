import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, KeyboardAvoidingView,
  Platform, Image, Switch, TouchableOpacity,
} from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { loginThunk, clearError } from '../../store/slices/authSlice';
import { loginSchema } from '../../utils/validators';
import { getRememberedEmail } from '../../services/storage.service';
import { canUseBiometrics, authenticateWithBiometrics } from '../../services/biometric.service';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import AppInput from '../../components/common/AppInput';
import AppButton from '../../components/common/AppButton';
import { AuthScreenNavigationProp } from '../../navigation/types';
import { Ionicons } from '@expo/vector-icons';

interface FormValues { email: string; password: string; }

const LoginScreen: React.FC<{ navigation: AuthScreenNavigationProp<'Login'> }> = ({ navigation }) => {
  const dispatch = useAppDispatch();
  const { loading, error } = useAppSelector((s) => s.auth);
  const insets = useSafeAreaInsets();
  const [rememberMe, setRememberMe] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  const { control, handleSubmit, formState: { errors }, setValue } = useForm<FormValues>({
    resolver: yupResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    (async () => {
      const email = await getRememberedEmail();
      if (email) { setValue('email', email); setRememberMe(true); }
      setBiometricAvailable(await canUseBiometrics());
    })();
  }, [setValue]);

  useEffect(() => { return () => { dispatch(clearError()); }; }, [dispatch]);

  const onSubmit = async (data: FormValues) => {
    dispatch(loginThunk({ ...data, rememberMe }));
  };

  const handleBiometric = async () => {
    const result = await authenticateWithBiometrics('Login to NexusERP');
    if (result.success) {
      const email = await getRememberedEmail();
      if (email) dispatch(loginThunk({ email, password: '__biometric__', rememberMe: true }));
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.container, { paddingTop: insets.top + spacing['2xl'], paddingBottom: insets.bottom + spacing.xl }]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Logo */}
        <View style={styles.logoSection}>
          <View style={styles.logoWrapper}>
            <Ionicons name="business" size={40} color={colors.text.inverse} />
          </View>
          <Text style={styles.appName}>NexusERP</Text>
          <Text style={styles.tagline}>Your Business, Unified</Text>
        </View>

        {/* Card */}
        <View style={styles.card}>
          <Text style={styles.heading}>Welcome Back</Text>
          <Text style={styles.subheading}>Sign in to continue</Text>

          {error && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={16} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <Controller
            control={control}
            name="email"
            render={({ field: { onChange, value } }) => (
              <AppInput
                label="Email Address"
                leftIcon="mail-outline"
                placeholder="you@company.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                value={value}
                onChangeText={onChange}
                error={errors.email?.message}
                required
              />
            )}
          />

          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, value } }) => (
              <AppInput
                label="Password"
                leftIcon="lock-closed-outline"
                placeholder="Min. 6 characters"
                secureTextEntry
                value={value}
                onChangeText={onChange}
                error={errors.password?.message}
                required
              />
            )}
          />

          <View style={styles.row}>
            <View style={styles.rememberRow}>
              <Switch
                value={rememberMe}
                onValueChange={setRememberMe}
                trackColor={{ true: colors.accent, false: colors.border }}
                thumbColor={colors.surface}
              />
              <Text style={styles.rememberText}>Remember Me</Text>
            </View>
            <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')} accessibilityLabel="Forgot Password">
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </TouchableOpacity>
          </View>

          <AppButton label="Sign In" onPress={handleSubmit(onSubmit)} loading={loading} fullWidth size="lg" style={{ marginTop: spacing.md }} />

          {biometricAvailable && (
            <TouchableOpacity style={styles.biometricBtn} onPress={handleBiometric} accessibilityLabel="Login with biometrics">
              <Ionicons name="finger-print-outline" size={24} color={colors.primary} />
              <Text style={styles.biometricText}>Use Biometric Login</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.primary },
  container: { paddingHorizontal: spacing.xl, flexGrow: 1 },
  logoSection: { alignItems: 'center', marginBottom: spacing['3xl'] },
  logoWrapper: { width: 80, height: 80, borderRadius: 24, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  appName: { fontFamily: typography.fonts.heading, fontSize: typography.sizes['3xl'], color: colors.text.inverse, letterSpacing: -1 },
  tagline: { fontFamily: typography.fonts.body, fontSize: typography.sizes.base, color: colors.accentLight, marginTop: spacing.xs },
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.xl, padding: spacing.xl, gap: 0 },
  heading: { fontFamily: typography.fonts.heading, fontSize: typography.sizes['2xl'], color: colors.text.primary, marginBottom: spacing.xs },
  subheading: { fontFamily: typography.fonts.body, fontSize: typography.sizes.base, color: colors.text.secondary, marginBottom: spacing.xl },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, backgroundColor: colors.errorBg, padding: spacing.sm, borderRadius: borderRadius.sm, marginBottom: spacing.md, borderWidth: 1, borderColor: '#FECACA' },
  errorText: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.error, flex: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  rememberRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  rememberText: { fontFamily: typography.fonts.body, fontSize: typography.sizes.sm, color: colors.text.secondary },
  forgotText: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: colors.accent },
  biometricBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.md, padding: spacing.sm },
  biometricText: { fontFamily: typography.fonts.bodyMedium, fontSize: typography.sizes.sm, color: colors.primary },
});

export default LoginScreen;
