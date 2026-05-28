// ─── API Base URL ────────────────────────────────────────────────────────────
export const API_BASE_URL = 'http://192.168.2.8:5001/api';
export const API_TIMEOUT = 15000;

// ─── AsyncStorage Keys ───────────────────────────────────────────────────────
export const STORAGE_KEYS = {
  AUTH_TOKEN: 'nexus_auth_token',
  REFRESH_TOKEN: 'nexus_refresh_token',
  USER_DATA: 'nexus_user_data',
  THEME_PREF: 'nexus_theme_pref',
  BIOMETRIC_ENABLED: 'nexus_biometric_enabled',
  REMEMBER_ME: 'nexus_remember_me',
  LAST_EMAIL: 'nexus_last_email',
  NOTIFICATION_PREFS: 'nexus_notification_prefs',
  OFFLINE_QUEUE: 'nexus_offline_queue',
};

// ─── User Roles ───────────────────────────────────────────────────────────────
export const ROLES = {
  ADMIN: 'admin',
  MANAGER: 'manager',
  HR: 'hr',
  SALES: 'sales',
  STAFF: 'staff',
  HOD: 'hod',
  PURCHASE: 'purchase',
  STORE: 'store',
  QC: 'qc',
  GATE: 'gate',
  MAINTENANCE: 'maintenance',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

// ─── Module Permissions ───────────────────────────────────────────────────────
export const MODULE_PERMISSIONS: Record<string, string[]> = {
  inventory: ['admin', 'manager', 'staff', 'store', 'purchase'],
  orders: ['admin', 'manager', 'sales', 'purchase'],
  hr: ['admin', 'manager', 'hr', 'hod'],
  finance: ['admin', 'manager'],
  reports: ['admin', 'manager', 'hod'],
  settings: ['admin'],
  dashboard: ['admin', 'manager', 'hr', 'sales', 'staff', 'hod', 'purchase', 'store', 'qc', 'gate', 'maintenance'],
};

// ─── Order Status ─────────────────────────────────────────────────────────────
export const ORDER_STATUS = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  SHIPPED: 'shipped',
} as const;

export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

// ─── Stock Status ──────────────────────────────────────────────────────────────
export const STOCK_STATUS = {
  IN_STOCK: 'in_stock',
  LOW_STOCK: 'low_stock',
  OUT_OF_STOCK: 'out_of_stock',
} as const;

export type StockStatus = (typeof STOCK_STATUS)[keyof typeof STOCK_STATUS];

// ─── Attendance Status ────────────────────────────────────────────────────────
export const ATTENDANCE_STATUS = {
  PRESENT: 'P',
  ABSENT: 'A',
  LEAVE: 'L',
  HOLIDAY: 'H',
  HALF_DAY: 'HD',
} as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUS)[keyof typeof ATTENDANCE_STATUS];

// ─── Invoice Status ───────────────────────────────────────────────────────────
export const INVOICE_STATUS = {
  PAID: 'paid',
  UNPAID: 'unpaid',
  OVERDUE: 'overdue',
  DRAFT: 'draft',
  CANCELLED: 'cancelled',
} as const;

export type InvoiceStatus = (typeof INVOICE_STATUS)[keyof typeof INVOICE_STATUS];

// ─── Expense Categories ───────────────────────────────────────────────────────
export const EXPENSE_CATEGORIES = [
  'Travel',
  'Office Supplies',
  'Utilities',
  'Marketing',
  'Maintenance',
  'Salaries',
  'Rent',
  'Software',
  'Training',
  'Miscellaneous',
];

// ─── Pagination ───────────────────────────────────────────────────────────────
export const PAGE_SIZE = 20;
export const SEARCH_DEBOUNCE_MS = 300;

// ─── Date Formats ─────────────────────────────────────────────────────────────
export const DATE_FORMAT = 'dd MMM yyyy';
export const DATETIME_FORMAT = 'dd MMM yyyy, hh:mm a';
export const MONTH_FORMAT = 'MMMM yyyy';
