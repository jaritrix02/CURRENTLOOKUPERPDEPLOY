export const colors = {
  primary: '#1E3A5F',
  primaryLight: '#2E5080',
  primaryDark: '#152B47',
  accent: '#00B4D8',
  accentDark: '#0096B7',
  accentLight: '#48CAE4',

  success: '#22C55E',
  successBg: '#F0FDF4',
  warning: '#F59E0B',
  warningBg: '#FFFBEB',
  error: '#EF4444',
  errorBg: '#FEF2F2',
  info: '#3B82F6',
  infoBg: '#EFF6FF',

  background: '#F5F7FA',
  surface: '#FFFFFF',
  border: '#E2E8F0',
  divider: '#F1F5F9',
  overlay: 'rgba(0,0,0,0.5)',
  shadow: 'rgba(30, 58, 95, 0.12)',

  text: {
    primary: '#1A202C',
    secondary: '#64748B',
    muted: '#94A3B8',
    inverse: '#FFFFFF',
    accent: '#00B4D8',
  },

  gradient: {
    primary: ['#1E3A5F', '#2E5080'],
    accent: ['#00B4D8', '#0096B7'],
    success: ['#22C55E', '#16A34A'],
  },

  dark: {
    background: '#0F172A',
    surface: '#1E293B',
    surfaceElevated: '#263548',
    border: '#334155',
    divider: '#1E293B',
    text: {
      primary: '#F8FAFC',
      secondary: '#94A3B8',
      muted: '#64748B',
      inverse: '#1A202C',
    },
  },

  chart: ['#00B4D8', '#22C55E', '#F59E0B', '#EF4444', '#3B82F6', '#8B5CF6'],
};

export type ColorTheme = typeof colors;
