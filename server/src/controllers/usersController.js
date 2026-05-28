const bcrypt = require('bcryptjs');
const { prisma } = require('../db');
const { RECORD_SCOPE_PREFIX, RECORD_DEPARTMENT_PREFIX } = require('../utils/accessScope');
const { DASHBOARD_MODULES, normalizeModuleName } = require('../services/moduleCatalog');

const CUSTOM_ACCESS_LEVEL_PREFIX = 'custom_access_level:';
const ROLE_VALUES = new Set([
  'ADMIN',
  'HOD',
  'MANAGER',
  'SUPERVISOR',
  'PURCHASE',
  'STORE',
  'HR',
  'QC',
  'GATE',
  'SALES',
  'MAINTENANCE',
  'STAFF'
]);
const SYSTEM_ACCESS_LEVELS = new Set(['USER', ...ROLE_VALUES]);

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
const emitAccessUpdated = (req, payload = {}) => {
  req.app.get('io')?.emit('access:updated', {
    at: new Date().toISOString(),
    ...payload
  });
};
const normalizeRole = (role) => {
  const normalized = String(role || '').trim().toUpperCase();
  if (normalized === 'USER') return 'STAFF';
  if (normalized === 'SUPERWISER') return 'SUPERVISOR';
  if (ROLE_VALUES.has(normalized)) return normalized;
  return 'STAFF';
};
const getRecordScopeFromPermissions = (permissions = [], role = 'STAFF') => {
  if (String(role || '').toUpperCase() === 'ADMIN') return 'all';
  const row = permissions.find((item) => String(item.moduleName || '').startsWith(RECORD_SCOPE_PREFIX));
  const scope = String(row?.moduleName || '').replace(RECORD_SCOPE_PREFIX, '').toLowerCase();
  if (['self', 'department', 'departments', 'all'].includes(scope)) return scope;
  return 'self';
};
const getRecordDepartmentNames = (permissions = []) => {
  return permissions
    .filter((item) => String(item.moduleName || '').startsWith(RECORD_DEPARTMENT_PREFIX))
    .map((item) => String(item.moduleName || '').replace(RECORD_DEPARTMENT_PREFIX, '').trim())
    .filter(Boolean);
};
const normalizeAccessLabel = (label) => String(label || '').replace(/\s+/g, ' ').trim();
const toAccessValue = (label) => {
  const slug = normalizeAccessLabel(label)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42);
  return slug ? `CUSTOM_${slug}` : '';
};
const buildPermissionRows = (permissions = []) => {
  const rowsByModule = new Map();

  for (const p of permissions) {
    const moduleName = normalizeModuleName(p.moduleName);
    if (!moduleName) continue;
    const previous = rowsByModule.get(moduleName) || {
      moduleName,
      canRead: false,
      canWrite: false,
      canExecute: false,
      canImport: false,
      canExport: false,
      canDeleteSingle: false,
      canDeleteMulti: false
    };
    const dashboard = DASHBOARD_MODULES.has(moduleName);
    rowsByModule.set(moduleName, {
      moduleName,
      canRead: previous.canRead || Boolean(p.canRead),
      canWrite: previous.canWrite || Boolean(p.canWrite),
      canExecute: previous.canExecute || Boolean(p.canExecute),
      canImport: dashboard ? false : previous.canImport || Boolean(p.canImport),
      canExport: dashboard ? false : previous.canExport || Boolean(p.canExport),
      canDeleteSingle: dashboard ? false : previous.canDeleteSingle || Boolean(p.canDeleteSingle),
      canDeleteMulti: dashboard ? false : previous.canDeleteMulti || Boolean(p.canDeleteMulti)
    });
  }

  return Array.from(rowsByModule.values());
};

const ensureEmployeeLinkAvailable = async (client, employeeId, userId = null) => {
  if (!employeeId) return null;
  const employee = await client.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, userId: true, name: true, email: true }
  });
  if (!employee) {
    const error = new Error('Selected employee was not found');
    error.statusCode = 400;
    throw error;
  }
  if (employee.userId && employee.userId !== userId) {
    const error = new Error('Selected employee is already linked with another user account');
    error.statusCode = 400;
    throw error;
  }
  return employee;
};

// GET /api/users
const getUsers = async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      include: { permissions: true, employee: true },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/users  — admin only
const createUser = async (req, res) => {
  try {
    const { name, email, password, role, permissions, employeeId } = req.body;
    const cleanEmail = normalizeEmail(email);
    const cleanRole = normalizeRole(role);
    if (!name || !cleanEmail) return res.status(400).json({ success: false, message: 'Name and email are required' });
    if (!password || !String(password).trim()) return res.status(400).json({ success: false, message: 'Password is required for new user login' });
    const recordScope = getRecordScopeFromPermissions(permissions, cleanRole);
    if (['self', 'department'].includes(recordScope) && !employeeId) {
      return res.status(400).json({ success: false, message: 'Operator employee is required for self/department access' });
    }
    if (recordScope === 'departments' && getRecordDepartmentNames(permissions).length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one department for selected department access' });
    }

    const exists = await prisma.user.findFirst({ where: { email: { equals: cleanEmail, mode: 'insensitive' } } });
    if (exists) return res.status(400).json({ success: false, message: 'Email already exists' });

    const hashed = await bcrypt.hash(password, 10);
    const user = await prisma.$transaction(async (tx) => {
      await ensureEmployeeLinkAvailable(tx, employeeId);
      const created = await tx.user.create({
        data: {
          name,
          email: cleanEmail,
          password: hashed,
          role: cleanRole,
          permissions: { create: buildPermissionRows(permissions) }
        },
        include: { permissions: true, employee: true }
      });

      if (employeeId) {
        await tx.employee.update({ where: { id: employeeId }, data: { userId: created.id } });
      }

      return tx.user.findUnique({
        where: { id: created.id },
        include: { permissions: true, employee: true }
      });
    });
    emitAccessUpdated(req, { action: 'created', userId: user.id });
    res.status(201).json({ success: true, data: user });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const getAccessLevels = async (req, res) => {
  try {
    const levels = await prisma.accessLevelOption.findMany({
      orderBy: { label: 'asc' }
    });
    res.json({ success: true, data: levels });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const createAccessLevel = async (req, res) => {
  try {
    const label = normalizeAccessLabel(req.body?.label);
    if (!label) return res.status(400).json({ success: false, message: 'Access level name is required' });

    const value = toAccessValue(label);
    if (!value) return res.status(400).json({ success: false, message: 'Access level name must contain letters or numbers' });
    if (SYSTEM_ACCESS_LEVELS.has(value) || SYSTEM_ACCESS_LEVELS.has(label.toUpperCase())) {
      return res.status(400).json({ success: false, message: 'System access level already exists and cannot be recreated' });
    }

    const exists = await prisma.accessLevelOption.findFirst({
      where: {
        OR: [
          { label: { equals: label, mode: 'insensitive' } },
          { value }
        ]
      }
    });
    if (exists) return res.status(400).json({ success: false, message: 'Access level already exists' });

    const created = await prisma.accessLevelOption.create({
      data: { label, value, baseRole: 'STAFF' }
    });
    emitAccessUpdated(req, { action: 'access-level-created', value });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const deleteAccessLevel = async (req, res) => {
  try {
    const value = String(req.params.value || '').trim().toUpperCase();
    if (!value || !value.startsWith('CUSTOM_')) {
      return res.status(400).json({ success: false, message: 'Only custom access levels can be deleted' });
    }

    const level = await prisma.accessLevelOption.findUnique({ where: { value } });
    if (!level) return res.status(404).json({ success: false, message: 'Access level not found' });

    const assigned = await prisma.modulePermission.count({
      where: { moduleName: `${CUSTOM_ACCESS_LEVEL_PREFIX}${value}` }
    });
    if (assigned > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete this access level. It is assigned to ${assigned} user${assigned === 1 ? '' : 's'}.`
      });
    }

    await prisma.accessLevelOption.delete({ where: { value } });
    emitAccessUpdated(req, { action: 'access-level-deleted', value });
    res.json({ success: true, message: 'Access level deleted' });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

// PUT /api/users/:id
const updateUser = async (req, res) => {
  try {
    const { name, email, role, isActive, permissions, password, employeeId } = req.body;
    const userId = req.params.id;
    const cleanEmail = normalizeEmail(email);
    const cleanRole = normalizeRole(role);
    if (!name || !cleanEmail) return res.status(400).json({ success: false, message: 'Name and email are required' });
    const recordScope = getRecordScopeFromPermissions(permissions, cleanRole);
    if (['self', 'department'].includes(recordScope) && !employeeId) {
      return res.status(400).json({ success: false, message: 'Operator employee is required for self/department access' });
    }
    if (recordScope === 'departments' && getRecordDepartmentNames(permissions).length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one department for selected department access' });
    }

    const duplicateEmail = await prisma.user.findFirst({
      where: { email: { equals: cleanEmail, mode: 'insensitive' }, NOT: { id: userId } }
    });
    if (duplicateEmail) return res.status(400).json({ success: false, message: 'Email already exists' });

    const user = await prisma.$transaction(async (tx) => {
      await ensureEmployeeLinkAvailable(tx, employeeId, userId);
      await tx.modulePermission.deleteMany({ where: { userId } });

      const updateData = {
        name,
        email: cleanEmail,
        role: cleanRole,
        isActive,
        permissions: { create: buildPermissionRows(permissions) }
      };

      if (password && password.trim() !== '') {
        updateData.password = await bcrypt.hash(password, 10);
      }

      await tx.employee.updateMany({ where: { userId, ...(employeeId ? { NOT: { id: employeeId } } : {}) }, data: { userId: null } });

      const updated = await tx.user.update({
        where: { id: userId },
        data: updateData
      });

      if (employeeId) {
        await tx.employee.update({ where: { id: employeeId }, data: { userId } });
      }

      return tx.user.findUnique({
        where: { id: updated.id },
        include: { permissions: true, employee: true }
      });
    });
    emitAccessUpdated(req, { action: 'updated', userId: user.id });
    res.json({ success: true, data: user });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

// DELETE /api/users/:id
const deleteUser = async (req, res) => {
  try {
    await prisma.user.delete({ where: { id: req.params.id } });
    emitAccessUpdated(req, { action: 'deleted', userId: req.params.id });
    res.json({ success: true, message: 'User deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  getUsers,
  getAccessLevels,
  createAccessLevel,
  deleteAccessLevel,
  createUser,
  updateUser,
  deleteUser
};
