const RECORD_SCOPE_PREFIX = 'record_scope:';
const RECORD_DEPARTMENT_PREFIX = 'record_department:';
const VALID_SCOPES = new Set(['self', 'department', 'departments', 'all']);

const normalizeScope = (value) => {
  const scope = String(value || '').trim().toLowerCase();
  return VALID_SCOPES.has(scope) ? scope : '';
};

const getRecordScope = (user) => {
  if (!user) return 'self';
  if (String(user.role || '').toUpperCase() === 'ADMIN') return 'all';

  const permission = (user.permissions || []).find((item) =>
    String(item.moduleName || '').startsWith(RECORD_SCOPE_PREFIX)
  );
  const explicitScope = normalizeScope(
    String(permission?.moduleName || '').replace(RECORD_SCOPE_PREFIX, '')
  );
  if (explicitScope) return explicitScope;

  const role = String(user.role || '').toUpperCase();
  if (['HOD', 'MANAGER', 'SUPERVISOR', 'HR'].includes(role)) return 'department';
  return 'self';
};

const getScopedDepartments = (user) => {
  return (user?.permissions || [])
    .filter((item) => String(item.moduleName || '').startsWith(RECORD_DEPARTMENT_PREFIX))
    .map((item) => String(item.moduleName || '').replace(RECORD_DEPARTMENT_PREFIX, '').trim())
    .filter(Boolean);
};

const scopedEmployeeWhere = (user, { activeOnly = false } = {}) => {
  const base = activeOnly ? { isActive: true } : {};
  const scope = getRecordScope(user);
  if (scope === 'all') return base;

  const linkedEmployee = user?.employee;
  if (scope === 'departments') {
    const departments = getScopedDepartments(user);
    if (departments.length) return { ...base, department: { in: departments } };
    return { ...base, id: '__NO_ACCESSIBLE_EMPLOYEE__' };
  }
  if (scope === 'department' && linkedEmployee?.department) {
    return { ...base, department: linkedEmployee.department };
  }
  if (linkedEmployee?.id) return { ...base, id: linkedEmployee.id };

  return { ...base, id: '__NO_ACCESSIBLE_EMPLOYEE__' };
};

const createAccessError = (message, statusCode = 403) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const assertCanAccessEmployee = async (client, user, employeeId) => {
  if (!employeeId) throw createAccessError('Employee is required', 400);

  const scope = getRecordScope(user);
  if (scope === 'all') return true;

  if (scope === 'departments') {
    const departments = getScopedDepartments(user);
    if (!departments.length) {
      throw createAccessError('At least one department must be assigned for selected department access');
    }
    const employee = await client.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, department: true }
    });
    if (!employee) throw createAccessError('Employee not found', 404);
    if (!departments.includes(employee.department)) {
      throw createAccessError('You can access only employees from your selected departments');
    }
    return true;
  }

  const linkedEmployee = user?.employee;
  if (!linkedEmployee?.id) {
    throw createAccessError('This login is not linked with an employee record');
  }

  if (scope === 'self') {
    if (employeeId !== linkedEmployee.id) {
      throw createAccessError('You can create or view requests only for your own employee record');
    }
    return true;
  }

  const employee = await client.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, department: true }
  });
  if (!employee) throw createAccessError('Employee not found', 404);
  if (!linkedEmployee.department || employee.department !== linkedEmployee.department) {
    throw createAccessError('You can access only employees from your assigned department');
  }
  return true;
};

const getAccessibleEmployeeIds = async (client, user, options = {}) => {
  const employees = await client.employee.findMany({
    where: scopedEmployeeWhere(user, options),
    select: { id: true }
  });
  return employees.map((employee) => employee.id);
};

module.exports = {
  RECORD_SCOPE_PREFIX,
  RECORD_DEPARTMENT_PREFIX,
  getRecordScope,
  getScopedDepartments,
  scopedEmployeeWhere,
  assertCanAccessEmployee,
  getAccessibleEmployeeIds
};
