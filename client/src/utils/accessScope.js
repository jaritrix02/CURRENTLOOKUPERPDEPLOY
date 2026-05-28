export const RECORD_SCOPE_PREFIX = 'record_scope:'
export const RECORD_DEPARTMENT_PREFIX = 'record_department:'

export const getScopedDepartments = (user) => {
  return (user?.permissions || [])
    .filter(item => String(item.moduleName || '').startsWith(RECORD_DEPARTMENT_PREFIX))
    .map(item => String(item.moduleName || '').replace(RECORD_DEPARTMENT_PREFIX, '').trim())
    .filter(Boolean)
}

export const getRecordScope = (user) => {
  if (!user) return 'self'
  if (String(user.role || '').toUpperCase() === 'ADMIN') return 'all'
  const row = (user.permissions || []).find(item => String(item.moduleName || '').startsWith(RECORD_SCOPE_PREFIX))
  const explicitScope = String(row?.moduleName || '').replace(RECORD_SCOPE_PREFIX, '').toLowerCase()
  if (['self', 'department', 'departments', 'all'].includes(explicitScope)) return explicitScope
  if (['HOD', 'MANAGER', 'SUPERVISOR', 'HR'].includes(String(user.role || '').toUpperCase())) return 'department'
  return 'self'
}

export const getScopedEmployees = (employees = [], user) => {
  const scope = getRecordScope(user)
  if (scope === 'all') return employees
  const linkedEmployee = user?.employee
  if (scope === 'departments') {
    const departments = getScopedDepartments(user)
    if (!departments.length) return []
    return employees.filter(emp => departments.includes(emp.department))
  }
  if (scope === 'department' && linkedEmployee?.department) {
    return employees.filter(emp => emp.department === linkedEmployee.department)
  }
  if (linkedEmployee?.id) return employees.filter(emp => emp.id === linkedEmployee.id)
  return []
}

export const isSelfOnlyScope = (user) => getRecordScope(user) === 'self'
