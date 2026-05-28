const { prisma } = require('../db');
const { RECORD_SCOPE_PREFIX } = require('./accessScope');

const CUSTOM_ACCESS_LEVEL_PREFIX = 'custom_access_level:';

const toTitleCase = (value = '') =>
  String(value || '')
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const prettifyAccessLevel = (value = '') => {
  const normalized = String(value || '')
    .replace(/^CUSTOM_/, '')
    .replace(/_/g, ' ')
    .trim();
  return toTitleCase(normalized || 'User');
};

const getRecordScopeFromPermissions = (permissions = [], role = 'STAFF') => {
  if (String(role || '').toUpperCase() === 'ADMIN') return 'all';
  const row = permissions.find(item => String(item.moduleName || '').startsWith(RECORD_SCOPE_PREFIX));
  const scope = String(row?.moduleName || '').replace(RECORD_SCOPE_PREFIX, '').toLowerCase();
  if (['self', 'department', 'departments', 'all'].includes(scope)) return scope;
  return 'self';
};

const getAccessLevelMeta = async (user = {}) => {
  const permissions = Array.isArray(user.permissions) ? user.permissions : [];
  const custom = permissions.find(item => String(item.moduleName || '').startsWith(CUSTOM_ACCESS_LEVEL_PREFIX));

  if (custom?.moduleName) {
    const accessLevel = String(custom.moduleName).replace(CUSTOM_ACCESS_LEVEL_PREFIX, '');
    const option = await prisma.accessLevelOption.findUnique({
      where: { value: accessLevel },
      select: { label: true }
    }).catch(() => null);

    return {
      accessLevel,
      accessLevelLabel: option?.label || prettifyAccessLevel(accessLevel)
    };
  }

  const role = String(user.role || 'STAFF').toUpperCase();
  const scope = getRecordScopeFromPermissions(permissions, role);
  const accessLevel = role === 'STAFF' && scope === 'self' ? 'USER' : role;

  return {
    accessLevel,
    accessLevelLabel: prettifyAccessLevel(accessLevel)
  };
};

module.exports = {
  getAccessLevelMeta
};
