export const DASHBOARD_ACCESS_MODULES = new Set([
  'dashboard_user',
  'dashboard_main',
  'dashboard_hr',
  'dashboard_purchase',
  'dashboard_sales',
  'dashboard_inventory',
  'dashboard_manufacturing',
  'dashboard_qc',
  'dashboard_gate',
  'dashboard_maintenance',
  'dashboard_masters'
])

export const getReadableDashboardCount = (user) => {
  if (!user) return 0
  if (String(user.role || '').toUpperCase() === 'ADMIN') return DASHBOARD_ACCESS_MODULES.size
  return (user.permissions || []).filter(permission => DASHBOARD_ACCESS_MODULES.has(permission.moduleName) && permission.canRead).length
}

export const hasMultipleDashboardAccess = (user) => getReadableDashboardCount(user) > 1
