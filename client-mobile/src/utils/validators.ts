// ─── Email ────────────────────────────────────────────────────────────────────
export const isValidEmail = (email: string): boolean => {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
};

// ─── Password ─────────────────────────────────────────────────────────────────
export const isValidPassword = (password: string): boolean => password.length >= 6;

export const getPasswordStrength = (password: string): 'weak' | 'medium' | 'strong' => {
  if (password.length < 6) return 'weak';
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  const score = [hasUpper, hasLower, hasNumber, hasSpecial].filter(Boolean).length;
  if (score >= 3 && password.length >= 8) return 'strong';
  if (score >= 2) return 'medium';
  return 'weak';
};

// ─── Phone ────────────────────────────────────────────────────────────────────
export const isValidPhone = (phone: string): boolean => {
  const re = /^[6-9]\d{9}$/;
  return re.test(phone.replace(/\s/g, ''));
};

// ─── Number ───────────────────────────────────────────────────────────────────
export const isPositiveNumber = (value: string | number): boolean => {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  return !isNaN(num) && num > 0;
};

export const isNonNegativeNumber = (value: string | number): boolean => {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  return !isNaN(num) && num >= 0;
};

// ─── String ───────────────────────────────────────────────────────────────────
export const isNonEmpty = (value: string): boolean => value.trim().length > 0;
export const maxLength = (value: string, max: number): boolean => value.length <= max;
export const minLength = (value: string, min: number): boolean => value.length >= min;

// ─── SKU ──────────────────────────────────────────────────────────────────────
export const isValidSKU = (sku: string): boolean => {
  const re = /^[A-Z0-9\-_]{3,20}$/i;
  return re.test(sku);
};

// ─── Yup Schemas ──────────────────────────────────────────────────────────────
import * as yup from 'yup';

export const loginSchema = yup.object({
  email: yup.string().email('Invalid email address').required('Email is required'),
  password: yup.string().min(6, 'Password must be at least 6 characters').required('Password is required'),
});

export const productSchema = yup.object({
  name: yup.string().min(2, 'Name too short').required('Product name is required'),
  sku: yup.string().required('SKU is required'),
  category: yup.string().required('Category is required'),
  unit: yup.string().required('Unit is required'),
  costPrice: yup
    .number()
    .typeError('Must be a number')
    .positive('Must be positive')
    .required('Cost price is required'),
  sellingPrice: yup
    .number()
    .typeError('Must be a number')
    .positive('Must be positive')
    .required('Selling price is required'),
  openingQuantity: yup
    .number()
    .typeError('Must be a number')
    .min(0, 'Cannot be negative')
    .required('Opening quantity is required'),
  reorderLevel: yup.number().typeError('Must be a number').min(0).optional(),
  maxLevel: yup.number().typeError('Must be a number').min(0).optional(),
  taxPercent: yup.number().typeError('Must be a number').min(0).max(100).optional(),
  description: yup.string().optional(),
});

export const expenseSchema = yup.object({
  amount: yup
    .number()
    .typeError('Must be a number')
    .positive('Must be positive')
    .required('Amount is required'),
  category: yup.string().required('Category is required'),
  description: yup.string().min(3, 'Too short').required('Description is required'),
  date: yup.string().required('Date is required'),
});

export const employeeSchema = yup.object({
  name: yup.string().min(2).required('Name is required'),
  email: yup.string().email().required('Email is required'),
  phone: yup
    .string()
    .matches(/^[6-9]\d{9}$/, 'Invalid phone number')
    .required('Phone is required'),
  designation: yup.string().required('Designation is required'),
  department: yup.string().required('Department is required'),
  salary: yup.number().typeError('Must be a number').positive().required('Salary is required'),
});

export const changePasswordSchema = yup.object({
  currentPassword: yup.string().min(6).required('Current password is required'),
  newPassword: yup.string().min(6).required('New password is required'),
  confirmPassword: yup
    .string()
    .oneOf([yup.ref('newPassword')], 'Passwords do not match')
    .required('Confirm password is required'),
});
