const DASHBOARD_MODULES = new Set([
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
]);

const MODULE_CATALOG = [
  { key: 'dashboard_user', label: 'Employee Self Service', category: 'Strategic Command' },
  { key: 'dashboard_main', label: 'Enterprise Command Center', category: 'Strategic Command' },
  { key: 'dashboard_hr', label: 'People & Payroll Suite', category: 'Strategic Command' },
  { key: 'dashboard_purchase', label: 'Procurement Control', category: 'Strategic Command' },
  { key: 'dashboard_sales', label: 'Sales Operations', category: 'Strategic Command' },
  { key: 'dashboard_inventory', label: 'Inventory Control', category: 'Strategic Command' },
  { key: 'dashboard_manufacturing', label: 'Manufacturing Control', category: 'Strategic Command' },
  { key: 'dashboard_qc', label: 'Quality Assurance', category: 'Strategic Command' },
  { key: 'dashboard_gate', label: 'Gate & Access Control', category: 'Strategic Command' },
  { key: 'dashboard_maintenance', label: 'Maintenance Control', category: 'Strategic Command' },
  { key: 'dashboard_masters', label: 'Master Data Center', category: 'Strategic Command' },

  { key: 'admin_users', label: 'Users & Access Matrix', category: 'Admin' },
  { key: 'admin_tasks', label: 'Task Master', category: 'Admin' },
  { key: 'admin_audit_logs', label: 'Record Audit Register', category: 'Admin' },

  { key: 'hr_employees', label: 'Employees', category: 'HR' },
  { key: 'hr_departments', label: 'Departments', category: 'HR' },
  { key: 'hr_designations', label: 'Designations', category: 'HR' },
  { key: 'hr_categories', label: 'Employee Categories', category: 'HR' },
  { key: 'hr_attendance', label: 'Attendance', category: 'HR' },
  { key: 'hr_leaves', label: 'Leave Management', category: 'HR' },
  { key: 'hr_salary_slips', label: 'Salary Slips & Payroll', category: 'HR' },
  { key: 'hr_advances', label: 'Employee Advances', category: 'HR' },
  { key: 'hr_recruitment', label: 'Recruitment', category: 'HR' },
  { key: 'hr_training', label: 'Training', category: 'HR' },
  { key: 'hr_exit', label: 'Exit Management', category: 'HR' },
  { key: 'hr_ess', label: 'ESS Portal', category: 'HR' },
  { key: 'hr_performance', label: 'Performance', category: 'HR' },

  { key: 'gate_inward', label: 'Inward Gate Pass', category: 'Gate' },
  { key: 'gate_outward', label: 'Outward Gate Pass', category: 'Gate' },
  { key: 'gate_visitor', label: 'Visitor Pass', category: 'Gate' },
  { key: 'gate_employee', label: 'Employee Gate Pass', category: 'Gate' },

  { key: 'purchase_indent', label: 'Material Acquisition', category: 'Purchase' },
  { key: 'purchase_indent_approval', label: 'Material Indent Approval', category: 'Purchase' },
  { key: 'purchase_orders', label: 'Purchase Order Registry', category: 'Purchase' },
  { key: 'purchase_quotation_comparison', label: 'Quotation Comparison', category: 'Purchase' },
  { key: 'purchase_tracking', label: 'PO Tracker', category: 'Purchase' },
  { key: 'purchase_gate_pass', label: 'Purchase Gate Pass', category: 'Purchase' },
  { key: 'purchase_grn', label: 'GRN', category: 'Purchase' },
  { key: 'purchase_bills', label: 'Purchase Bills', category: 'Purchase' },
  { key: 'purchase_returns', label: 'Purchase Returns', category: 'Purchase' },
  { key: 'sap_reports', label: 'SAP Reports', category: 'Purchase' },

  { key: 'inventory_stores', label: 'Stores', category: 'Inventory' },
  { key: 'inventory_products', label: 'Products', category: 'Inventory' },
  { key: 'inventory_raw_stock', label: 'Raw Material Stock', category: 'Inventory' },
  { key: 'inventory_semi_finished_stock', label: 'Semi Finished Stock', category: 'Inventory' },
  { key: 'inventory_finished_stock', label: 'Finished Goods Stock', category: 'Inventory' },
  { key: 'inventory_item_opening', label: 'Item Opening Stock', category: 'Inventory' },
  { key: 'inventory_floor_stock', label: 'Floor Stock Opening', category: 'Inventory' },
  { key: 'inventory_movements', label: 'Stock Movements', category: 'Inventory' },

  { key: 'manufacturing_bom', label: 'BOM Management', category: 'Manufacturing' },
  { key: 'manufacturing_work_orders', label: 'Work Orders', category: 'Manufacturing' },
  { key: 'manufacturing_job_card', label: 'Job Card', category: 'Manufacturing' },
  { key: 'manufacturing_material_issue', label: 'Material Issue', category: 'Manufacturing' },
  { key: 'manufacturing_output', label: 'Production Output', category: 'Manufacturing' },
  { key: 'manufacturing_sfg', label: 'SFG Conversion', category: 'Manufacturing' },

  { key: 'qc_parameters', label: 'QC Parameters', category: 'Quality Control' },
  { key: 'qc_raw_material', label: 'Raw Material QC', category: 'Quality Control' },
  { key: 'qc_semi_finished', label: 'Semi Finished QC', category: 'Quality Control' },
  { key: 'qc_process', label: 'Process QC', category: 'Quality Control' },
  { key: 'qc_final', label: 'Final QC', category: 'Quality Control' },

  { key: 'sales_orders', label: 'Sales Orders', category: 'Sales' },
  { key: 'sales_costing', label: 'Costing Jobs', category: 'Sales' },

  { key: 'masters_items', label: 'Items', category: 'Masters' },
  { key: 'masters_raw_materials', label: 'Raw Materials', category: 'Masters' },
  { key: 'masters_semi_finished', label: 'Semi Finished Goods', category: 'Masters' },
  { key: 'masters_finished_goods', label: 'Finished Goods', category: 'Masters' },
  { key: 'masters_consumables', label: 'Consumables', category: 'Masters' },
  { key: 'masters_fixed_assets', label: 'Fixed Assets', category: 'Masters' },
  { key: 'masters_tools_fixtures', label: 'Tools & Fixtures', category: 'Masters' },
  { key: 'masters_measurement_instruments', label: 'Measurement Instruments', category: 'Masters' },
  { key: 'masters_service_items', label: 'Service Items', category: 'Masters' },
  { key: 'masters_packing_materials', label: 'Packing Materials', category: 'Masters' },
  { key: 'masters_repair_maintenance', label: 'Repair & Maintenance', category: 'Masters' },
  { key: 'masters_cnc_tooling', label: 'CNC Tooling', category: 'Masters' },
  { key: 'masters_vmc_tooling', label: 'VMC Tooling', category: 'Masters' },
  { key: 'masters_tooling', label: 'Tooling', category: 'Masters' },
  { key: 'masters_wastage_scrap', label: 'Wastage & Scrap', category: 'Masters' },
  { key: 'masters_units', label: 'Units of Measurement', category: 'Masters' },
  { key: 'masters_gst', label: 'GST Rates', category: 'Masters' },
  { key: 'masters_terms', label: 'Terms & Conditions', category: 'Masters' },
  { key: 'masters_countries', label: 'Country Master', category: 'Masters' },
  { key: 'masters_states', label: 'State Master', category: 'Masters' },
  { key: 'masters_cities', label: 'City Master', category: 'Masters' },

  { key: 'partners_vendors', label: 'Vendor Directory', category: 'Partners' },
  { key: 'partners_customers', label: 'Customers', category: 'Partners' },
  { key: 'partners_transporters', label: 'Transporters', category: 'Partners' },
  { key: 'partners_groups', label: 'Group Master', category: 'Partners' },

  { key: 'ci_checklists', label: 'CI Checklists', category: 'Optimization' },
  { key: 'ci_kaizens', label: 'Kaizens', category: 'Optimization' },
  { key: 'ci_pokayokes', label: 'Poka Yokes', category: 'Optimization' },

  { key: 'maintenance_machines', label: 'Machine Master', category: 'Maintenance' },
  { key: 'maintenance_breakdowns', label: 'Breakdown Reports', category: 'Maintenance' },

  { key: 'reports', label: 'MIS Reports', category: 'System' }
];

const MODULE_KEYS = MODULE_CATALOG.map(module => module.key);
const MODULE_KEY_SET = new Set(MODULE_KEYS);

const LEGACY_MODULE_ALIASES = {
  Dashboard: 'dashboard_main',
  Admin: 'admin_users',
  USER: 'dashboard_user',
  HOD: 'dashboard_hr',
  HR: 'dashboard_hr',
  PURCHASE: 'dashboard_purchase',
  STORE: 'dashboard_inventory',
  QC: 'dashboard_qc',
  GATE: 'dashboard_gate',
  SALES: 'dashboard_sales',
  MAINTENANCE: 'dashboard_maintenance',
  attendance_audit: 'admin_audit_logs',
  admin_audit_logs: 'admin_audit_logs',
  main_dashboard: 'dashboard_main',
  admin_dashboard: 'admin_users',
  partners_access: 'partners_groups',
  partners_unified: 'partners_groups',
  partners_master: 'partners_groups',
  partners_logistics: 'partners_transporters',
  purchase_quotation_comparison: 'purchase_orders',
  purchase_gate_pass: 'purchase_gate_pass',
  inventory_grn: 'purchase_grn',
  inventory_incoming_inspection: 'qc_raw_material',
  manufacturing_conversion: 'manufacturing_sfg',
  costing_analysis: 'sales_costing',
  qc_raw: 'qc_raw_material',
  qc_semifinished: 'qc_semi_finished',
  masters_vendors: 'partners_vendors'
};

const normalizeModuleName = (moduleName = '') => {
  const raw = String(moduleName || '').trim();
  return LEGACY_MODULE_ALIASES[raw] || raw;
};

const getEquivalentModuleNames = (moduleName = '') => {
  const canonical = normalizeModuleName(moduleName);
  const aliases = Object.entries(LEGACY_MODULE_ALIASES)
    .filter(([, target]) => target === canonical)
    .map(([alias]) => alias);
  return Array.from(new Set([canonical, moduleName, ...aliases].filter(Boolean)));
};

const resolvePermission = (permissions = [], moduleName = '') => {
  const candidates = getEquivalentModuleNames(moduleName);
  return permissions.find(permission => candidates.includes(permission.moduleName));
};

const mergePermission = (existing, fallback) => ({
  canRead: Boolean(existing?.canRead ?? fallback.canRead),
  canWrite: Boolean(existing?.canWrite ?? fallback.canWrite),
  canExecute: Boolean(existing?.canExecute ?? fallback.canExecute),
  canImport: Boolean(existing?.canImport ?? fallback.canImport),
  canExport: Boolean(existing?.canExport ?? fallback.canExport),
  canDeleteSingle: Boolean(existing?.canDeleteSingle ?? fallback.canDeleteSingle),
  canDeleteMulti: Boolean(existing?.canDeleteMulti ?? fallback.canDeleteMulti)
});

const adminDefaultsFor = (moduleName) => ({
  canRead: true,
  canWrite: true,
  canExecute: true,
  canImport: !DASHBOARD_MODULES.has(moduleName),
  canExport: !DASHBOARD_MODULES.has(moduleName),
  canDeleteSingle: !DASHBOARD_MODULES.has(moduleName),
  canDeleteMulti: !DASHBOARD_MODULES.has(moduleName)
});

const emptyDefaults = {
  canRead: false,
  canWrite: false,
  canExecute: false,
  canImport: false,
  canExport: false,
  canDeleteSingle: false,
  canDeleteMulti: false
};

const syncModulePermissionCatalog = async (prisma, logger = console) => {
  const users = await prisma.user.findMany({ include: { permissions: true } });
  let created = 0;

  for (const user of users) {
    const existingNames = new Set(user.permissions.map(permission => permission.moduleName));
    const rows = [];

    for (const moduleName of MODULE_KEYS) {
      if (existingNames.has(moduleName)) continue;
      const inherited = resolvePermission(user.permissions, moduleName);
      const fallback = user.role === 'ADMIN' ? adminDefaultsFor(moduleName) : emptyDefaults;
      rows.push({
        userId: user.id,
        moduleName,
        ...mergePermission(inherited, fallback)
      });
    }

    if (rows.length) {
      const result = await prisma.modulePermission.createMany({
        data: rows,
        skipDuplicates: true
      });
      created += result.count;
    }
  }

  if (created) logger.info?.(`Module permission catalog synced: ${created} missing page permission rows created`);
  return created;
};

module.exports = {
  MODULE_CATALOG,
  MODULE_KEYS,
  MODULE_KEY_SET,
  DASHBOARD_MODULES,
  LEGACY_MODULE_ALIASES,
  normalizeModuleName,
  getEquivalentModuleNames,
  resolvePermission,
  syncModulePermissionCatalog
};
