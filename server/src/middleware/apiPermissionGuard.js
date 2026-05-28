const { resolvePermission } = require('../services/moduleCatalog');

const PUBLIC_PREFIXES = new Set(['auth', 'health']);
const LOGGED_IN_ONLY_PREFIXES = new Set(['notifications', 'reports', 'bulk-operations']);

const API_MODULES = {
  users: 'admin_users',
  employees: 'hr_employees',
  departments: 'hr_departments',
  designations: 'hr_designations',
  'employee-categories': 'hr_categories',
  attendance: 'hr_attendance',
  'biometric-attendance': 'hr_attendance',
  salary: 'hr_salary_slips',
  'employee-advances': 'hr_advances',
  advances: 'hr_advances',
  leaves: 'hr_leaves',
  jobs: 'hr_recruitment',
  trainings: 'hr_training',
  performance: 'hr_performance',
  exits: 'hr_exit',
  ess: 'hr_ess',
  'employee-gate-passes': 'gate_employee',
  gatepass: 'gate_employee',
  'visitor-gate-passes': 'gate_visitor',
  vendors: 'partners_vendors',
  customers: 'partners_customers',
  groups: 'partners_groups',
  transporters: 'partners_transporters',
  items: 'masters_items',
  units: 'masters_units',
  gst: 'masters_gst',
  terms: 'masters_terms',
  locations: 'masters_cities',
  stores: 'inventory_stores',
  products: 'inventory_products',
  'item-openings': 'inventory_item_opening',
  'stock-summary': 'inventory_products',
  movements: 'inventory_movements',
  indents: 'purchase_indent',
  'purchase-orders': 'purchase_orders',
  'gate-pass': 'purchase_gate_pass',
  grn: 'purchase_grn',
  'incoming-inspection': 'qc_raw_material',
  'purchase-bills': 'purchase_bills',
  'purchase-returns': 'purchase_returns',
  bom: 'manufacturing_bom',
  manufacturing: 'manufacturing_work_orders',
  dashboard: 'dashboard_main',
  tasks: 'admin_tasks',
  qc: 'qc_raw_material',
  'qc-parameters': 'qc_parameters',
  'item-qc-standards': 'qc_parameters',
  machines: 'maintenance_machines',
  breakdowns: 'maintenance_breakdowns',
  ci: 'ci_checklists',
  costing: 'sales_costing',
  'sales-orders': 'sales_orders',
  'bulk-operations': 'admin_users'
};

const CI_MODULES = {
  checklists: 'ci_checklists',
  kaizens: 'ci_kaizens',
  pokayokes: 'ci_pokayokes'
};

const LOCATION_MODULES = {
  countries: 'masters_countries',
  states: 'masters_states',
  cities: 'masters_cities'
};

const STOCK_MODULES = {
  'raw-material': 'inventory_raw_stock',
  'semi-finished': 'inventory_semi_finished_stock',
  'finished-goods': 'inventory_finished_stock'
};

const getPathParts = (req) => String(req.path || req.originalUrl || '')
  .split('?')[0]
  .split('/')
  .filter(Boolean)
  .filter(part => part !== 'api');

const actionForRequest = (req, parts) => {
  const method = req.method.toUpperCase();
  const joined = parts.join('/').toLowerCase();
  if (method === 'GET') return 'read';
  if (joined.includes('search')) return 'read';
  if (method === 'DELETE') return joined.includes('bulk') || joined.includes('selected') ? 'deleteMulti' : 'deleteSingle';
  if (joined.includes('delete') || joined.includes('wipe')) return 'deleteMulti';
  if (joined.includes('import') || joined.includes('bulk')) return 'import';
  if (
    joined.includes('approve')
    || joined.includes('reject')
    || joined.includes('review')
    || joined.includes('lab-approval')
    || joined.includes('process-status')
    || joined.includes('close')
    || joined.includes('short')
    || joined.includes('convert')
    || joined.includes('cancel')
    || joined.includes('generate')
    || joined.includes('rating')
    || joined.includes('status')
  ) return 'execute';
  return 'write';
};

const itemModuleFromType = (type) => {
  const value = String(type || '').toUpperCase();
  if (value === 'RAW_MATERIAL') return 'masters_raw_materials';
  if (value === 'SEMI_FINISHED') return 'masters_semi_finished';
  if (value === 'FINISHED' || value === 'FINISHED_GOOD') return 'masters_finished_goods';
  if (value === 'CONSUMABLE') return 'masters_consumables';
  if (value === 'FIXED_ASSET') return 'masters_fixed_assets';
  if (value === 'TOOLS_FIXTURES') return 'masters_tools_fixtures';
  if (value === 'MEASUREMENT_INSTRUMENT') return 'masters_measurement_instruments';
  if (value === 'SERVICE_ITEM') return 'masters_service_items';
  if (value === 'PACKING_MATERIAL') return 'masters_packing_materials';
  if (value === 'REPAIR_MAINTENANCE') return 'masters_repair_maintenance';
  if (value === 'CNC_TOOLING') return 'masters_cnc_tooling';
  if (value === 'VMC_TOOLING') return 'masters_vmc_tooling';
  if (value === 'TOOLING') return 'masters_tooling';
  if (value === 'WASTAGE_SCRAP') return 'masters_wastage_scrap';
  return 'masters_items';
};

const moduleForRequest = (req, parts) => {
  const [prefix, next, third] = parts;
  if (!prefix) return '';
  if (prefix === 'dashboard') {
    if (next === 'purchase') return 'dashboard_purchase';
    if (next === 'sales') return 'dashboard_sales';
    if (next === 'costing') return 'sales_costing';
    return 'dashboard_main';
  }
  if (prefix === 'ci' && CI_MODULES[next]) return CI_MODULES[next];
  if (prefix === 'locations' && LOCATION_MODULES[next]) return LOCATION_MODULES[next];
  if (prefix === 'stock-summary' && STOCK_MODULES[next]) return STOCK_MODULES[next];
  if (prefix === 'gate-pass' && next === 'outward') return 'gate_outward';
  if (prefix === 'items') return itemModuleFromType(req.query?.type || req.query?.itemType || req.body?.type || req.body?.itemType);
  if (prefix === 'indents' && String(req.query?.type || req.body?.type || '').toUpperCase() === 'PRODUCTION') return 'manufacturing_work_orders';
  if (prefix === 'manufacturing') {
    if (next === 'issue') return 'manufacturing_material_issue';
    if (next === 'qc' || next === 'process-status') return 'qc_process';
    if (next === 'production' || next === 'daily-output') return 'manufacturing_output';
    if (next === 'convert') return 'manufacturing_sfg';
    return API_MODULES[prefix];
  }
  if (prefix === 'qc') {
    if (next === 'parameters') return 'qc_parameters';
    if (next === 'templates' || next === 'reports') {
      const stage = String(third || '').toUpperCase();
      if (stage.includes('FINAL')) return 'qc_final';
      if (stage.includes('PROCESS')) return 'qc_process';
      if (stage.includes('SEMI')) return 'qc_semi_finished';
    }
    return API_MODULES[prefix];
  }
  return API_MODULES[prefix] || '';
};

const hasAction = (permission, action) => {
  if (!permission) return false;
  if (action === 'read') return permission.canRead;
  if (action === 'write') return permission.canWrite;
  if (action === 'execute') return permission.canExecute;
  if (action === 'import') return permission.canImport;
  if (action === 'export') return permission.canExport;
  if (action === 'deleteSingle') return permission.canDeleteSingle || permission.canDeleteMulti;
  if (action === 'deleteMulti') return permission.canDeleteMulti;
  return false;
};

const apiPermissionGuard = (req, res, next) => {
  if (req.user?.role === 'ADMIN') return next();
  const parts = getPathParts(req);
  const prefix = parts[0];
  if (!prefix || PUBLIC_PREFIXES.has(prefix) || LOGGED_IN_ONLY_PREFIXES.has(prefix)) return next();

  const moduleName = moduleForRequest(req, parts);
  if (!moduleName) return next();

  const action = actionForRequest(req, parts);
  const permission = resolvePermission(req.user?.permissions || [], moduleName);
  if (hasAction(permission, action)) return next();

  return res.status(403).json({
    success: false,
    message: `No ${action} permission for ${moduleName}`
  });
};

module.exports = apiPermissionGuard;
