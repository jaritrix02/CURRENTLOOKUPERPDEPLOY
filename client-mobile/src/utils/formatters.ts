import { format, formatDistanceToNow, parseISO, isValid } from 'date-fns';
import { DATE_FORMAT, DATETIME_FORMAT, MONTH_FORMAT } from './constants';

// ─── Currency ──────────────────────────────────────────────────────────────────
export const formatCurrency = (
  amount: number,
  currency: string = 'INR',
  locale: string = 'en-IN'
): string => {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `₹${amount.toLocaleString('en-IN')}`;
  }
};

export const formatINR = (amount: number): string => formatCurrency(amount, 'INR');

export const formatCompactNumber = (num: number): string => {
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(1)}Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(1)}K`;
  return `₹${num}`;
};

// ─── Dates ────────────────────────────────────────────────────────────────────
export const formatDate = (dateStr: string | Date | null | undefined): string => {
  if (!dateStr) return '—';
  try {
    const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
    if (!isValid(date)) return '—';
    return format(date, DATE_FORMAT);
  } catch {
    return '—';
  }
};

export const formatDateTime = (dateStr: string | Date | null | undefined): string => {
  if (!dateStr) return '—';
  try {
    const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
    if (!isValid(date)) return '—';
    return format(date, DATETIME_FORMAT);
  } catch {
    return '—';
  }
};

export const formatMonth = (dateStr: string | Date | null | undefined): string => {
  if (!dateStr) return '—';
  try {
    const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
    if (!isValid(date)) return '—';
    return format(date, MONTH_FORMAT);
  } catch {
    return '—';
  }
};

export const formatRelativeTime = (dateStr: string | Date | null | undefined): string => {
  if (!dateStr) return '—';
  try {
    const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
    if (!isValid(date)) return '—';
    return formatDistanceToNow(date, { addSuffix: true });
  } catch {
    return '—';
  }
};

// ─── Percentage ───────────────────────────────────────────────────────────────
export const formatPercentage = (value: number, decimals: number = 1): string => {
  return `${value.toFixed(decimals)}%`;
};

export const calcMargin = (cost: number, selling: number): string => {
  if (cost === 0) return '0%';
  const margin = ((selling - cost) / selling) * 100;
  return formatPercentage(margin);
};

// ─── Names ────────────────────────────────────────────────────────────────────
export const getInitials = (name: string): string => {
  if (!name) return '?';
  return name
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? '')
    .join('');
};

export const capitalize = (str: string): string => {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
};

export const titleCase = (str: string): string => {
  return str.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase());
};

// ─── Numbers ──────────────────────────────────────────────────────────────────
export const formatNumber = (num: number): string => {
  return new Intl.NumberFormat('en-IN').format(num);
};

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// ─── Trend ────────────────────────────────────────────────────────────────────
export const formatTrend = (current: number, previous: number): { value: string; up: boolean } => {
  if (previous === 0) return { value: '—', up: true };
  const change = ((current - previous) / previous) * 100;
  return {
    value: `${Math.abs(change).toFixed(1)}%`,
    up: change >= 0,
  };
};
