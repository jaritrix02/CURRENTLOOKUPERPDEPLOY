import { MODULE_PERMISSIONS, ROLES, type Role } from './constants';

// ─── Check if a role has access to a module ────────────────────────────────
export const hasModuleAccess = (role: Role | string | undefined, module: string): boolean => {
  if (!role) return false;
  const allowed = MODULE_PERMISSIONS[module];
  if (!allowed) return false;
  return allowed.includes(role.toLowerCase());
};

// ─── Check if user is admin ───────────────────────────────────────────────────
export const isAdmin = (role: Role | string | undefined): boolean =>
  role?.toLowerCase() === ROLES.ADMIN;

// ─── Check if user is admin or manager ───────────────────────────────────────
export const isAdminOrManager = (role: Role | string | undefined): boolean =>
  role?.toLowerCase() === ROLES.ADMIN || role?.toLowerCase() === ROLES.MANAGER;

// ─── Get accessible tab modules for a role ───────────────────────────────────
export const getAccessibleModules = (role: Role | string | undefined): string[] => {
  if (!role) return [];
  return Object.entries(MODULE_PERMISSIONS)
    .filter(([, roles]) => roles.includes(role.toLowerCase()))
    .map(([module]) => module);
};

// ─── Tab visibility ───────────────────────────────────────────────────────────
export const canViewInventory = (role: Role | string | undefined): boolean =>
  hasModuleAccess(role, 'inventory');

export const canViewOrders = (role: Role | string | undefined): boolean =>
  hasModuleAccess(role, 'orders');

export const canViewHR = (role: Role | string | undefined): boolean =>
  hasModuleAccess(role, 'hr');

export const canViewFinance = (role: Role | string | undefined): boolean =>
  hasModuleAccess(role, 'finance');

export const canViewReports = (role: Role | string | undefined): boolean =>
  hasModuleAccess(role, 'reports');

export const canAccessSettings = (role: Role | string | undefined): boolean =>
  hasModuleAccess(role, 'settings');

// ─── Action permissions ───────────────────────────────────────────────────────
export const canCreate = (role: Role | string | undefined): boolean =>
  isAdminOrManager(role) || role?.toLowerCase() === ROLES.SALES || role?.toLowerCase() === ROLES.PURCHASE;

export const canDelete = (role: Role | string | undefined): boolean =>
  isAdminOrManager(role);

export const canEditEmployee = (role: Role | string | undefined): boolean =>
  role?.toLowerCase() === ROLES.ADMIN || role?.toLowerCase() === ROLES.HR;

export const canProcessPayroll = (role: Role | string | undefined): boolean =>
  isAdmin(role);

export const canViewSalary = (role: Role | string | undefined): boolean =>
  role?.toLowerCase() === ROLES.ADMIN ||
  role?.toLowerCase() === ROLES.HR ||
  role?.toLowerCase() === ROLES.MANAGER;
