const MODULE_ALIAS_GROUPS = [
  ['partners_vendors', 'masters_vendors'],
  ['purchase_quotation_comparison', 'purchase_orders'],
  ['partners_unified', 'partners_master', 'partners_groups'],
  ['partners_logistics', 'partners_transporters'],
  ['inventory_grn', 'purchase_grn'],
  ['inventory_incoming_inspection', 'qc_raw_material'],
  ['manufacturing_conversion', 'manufacturing_sfg'],
  ['costing_analysis', 'sales_costing'],
  ['qc_raw', 'qc_raw_material'],
  ['qc_semifinished', 'qc_semi_finished']
]

export const getEquivalentModuleNames = (moduleName = '') => {
  const raw = String(moduleName || '').trim()
  if (!raw) return []
  const group = MODULE_ALIAS_GROUPS.find(items => items.includes(raw))
  return group ? group : [raw]
}

export const findModulePermission = (permissions = [], moduleName = '') => {
  const candidates = getEquivalentModuleNames(moduleName)
  return permissions.find(permission => candidates.includes(permission.moduleName))
}

export const hasModuleRead = (user, moduleName = '') => {
  if (!moduleName) return true
  if (user?.role === 'ADMIN') return true
  return Boolean(findModulePermission(user?.permissions || [], moduleName)?.canRead)
}
