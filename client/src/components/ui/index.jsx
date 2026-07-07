import { Children, Fragment, cloneElement, isValidElement, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { X, Download, Upload, Printer, Trash2, Edit3, Filter, Search, ChevronDown, AlertCircle, CalendarDays, Clock, ArrowUpDown, ArrowUp, ArrowDown, Lock, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import PretextText from './PretextText';
import ExcelFilterControl from './ExcelFilter';
import { usePermissions } from '../../hooks/usePermissions';
import api from '../../services/api';
import { parseCSV } from '../../utils/exportUtils';

const ROUTE_PERMISSION_MODULES = [
  ['/hr/attendance-history', 'hr_attendance'],
  ['/hr/salary-records', 'hr_salary_slips'],
  ['/hr/salary-slips', 'hr_salary_slips'],
  ['/hr/employees', 'hr_employees'],
  ['/hr/departments', 'hr_departments'],
  ['/hr/designations', 'hr_designations'],
  ['/hr/categories', 'hr_categories'],
  ['/hr/attendance', 'hr_attendance'],
  ['/hr/advances', 'hr_advances'],
  ['/hr/recruitment', 'hr_recruitment'],
  ['/hr/leave', 'hr_leaves'],
  ['/hr/performance', 'hr_performance'],
  ['/hr/training', 'hr_training'],
  ['/hr/exit', 'hr_exit'],
  ['/hr/ess-portal', 'hr_ess'],
  ['/gate/inward', 'gate_inward'],
  ['/gate/outward', 'gate_outward'],
  ['/gate/visitor', 'gate_visitor'],
  ['/gate/employee', 'gate_employee'],
  ['/purchase/indent/approvals', 'purchase_indent_approval'],
  ['/purchase/indent', 'purchase_indent'],
  ['/purchase/orders', 'purchase_orders'],
  ['/purchase/quotation-comparison', 'purchase_quotation_comparison'],
  ['/purchase/tracking', 'purchase_tracking'],
  ['/purchase/gate-pass', 'purchase_gate_pass'],
  ['/purchase/bills', 'purchase_bills'],
  ['/purchase/returns', 'purchase_returns'],
  ['/purchase/orders/create', 'purchase_orders'],
  ['/purchase/sap-order-list', 'sap_reports'],
  ['/purchase/sap-report', 'sap_reports'],
  ['/sales/orders', 'sales_orders'],
  ['/costing/jobs', 'sales_costing'],
  ['/masters/items', 'masters_items'],
  ['/masters/raw-materials', 'masters_raw_materials'],
  ['/masters/semi-finished', 'masters_semi_finished'],
  ['/masters/finished', 'masters_finished_goods'],
  ['/masters/consumables', 'masters_consumables'],
  ['/masters/fixed-assets', 'masters_fixed_assets'],
  ['/masters/tools-fixtures', 'masters_tools_fixtures'],
  ['/masters/measurement-instruments', 'masters_measurement_instruments'],
  ['/masters/service-items', 'masters_service_items'],
  ['/masters/packing-materials', 'masters_packing_materials'],
  ['/masters/repair-maintenance', 'masters_repair_maintenance'],
  ['/masters/cnc-tooling', 'masters_cnc_tooling'],
  ['/masters/vmc-tooling', 'masters_vmc_tooling'],
  ['/masters/tooling', 'masters_tooling'],
  ['/masters/wastage-scrap', 'masters_wastage_scrap'],
  ['/masters/terms', 'masters_terms'],
  ['/masters/units', 'masters_units'],
  ['/masters/gst', 'masters_gst'],
  ['/masters/countries', 'masters_countries'],
  ['/masters/states', 'masters_states'],
  ['/masters/cities', 'masters_cities'],
  ['/inventory/stores', 'inventory_stores'],
  ['/inventory/artifacts', 'inventory_products'],
  ['/inventory/products', 'inventory_products'],
  ['/inventory/raw-material-stock', 'inventory_raw_stock'],
  ['/inventory/semi-finished-stock', 'inventory_semi_finished_stock'],
  ['/inventory/finished-goods-stock', 'inventory_finished_stock'],
  ['/inventory/movements', 'inventory_movements'],
  ['/qc/incoming-inspection', 'qc_raw_material'],
  ['/qc/raw-material', 'qc_raw_material'],
  ['/qc/semi-finished', 'qc_semi_finished'],
  ['/qc/process', 'qc_process'],
  ['/qc/final', 'qc_final'],
  ['/qc/item-standards', 'qc_parameters'],
  ['/qc/parameters', 'qc_parameters'],
  ['/manufacturing/material-issue', 'manufacturing_material_issue'],
  ['/manufacturing/issue-history', 'manufacturing_material_issue'],
  ['/manufacturing/work-orders', 'manufacturing_work_orders'],
  ['/manufacturing/demand', 'manufacturing_work_orders'],
  ['/manufacturing/job-card', 'manufacturing_job_card'],
  ['/manufacturing/process-qc', 'qc_process'],
  ['/manufacturing/conversion', 'manufacturing_sfg'],
  ['/manufacturing/output', 'manufacturing_output'],
  ['/manufacturing/bom', 'manufacturing_bom'],
  ['/maintenance/machines', 'maintenance_machines'],
  ['/maintenance/breakdowns', 'maintenance_breakdowns'],
  ['/ci/checklists', 'ci_checklists'],
  ['/ci/kaizens', 'ci_kaizens'],
  ['/ci/pokayokes', 'ci_pokayokes'],
  ['/partners/vendors', 'partners_vendors'],
  ['/partners/customers', 'partners_customers'],
  ['/partners/logistics', 'partners_transporters'],
  ['/partners/unified', 'partners_groups'],
  ['/partners/master', 'partners_groups'],
  ['/partners/groups', 'partners_groups'],
  ['/reports', 'reports'],
  ['/admin/tasks', 'admin_tasks'],
  ['/admin/users', 'admin_users']
].sort((a, b) => b[0].length - a[0].length);

const getRoutePermissionModule = (pathname) => {
  const match = ROUTE_PERMISSION_MODULES.find(([route]) => pathname === route || pathname.startsWith(`${route}/`));
  return match?.[1] || null;
};

const ROUTE_CSV_TEMPLATES = [
  ['/admin/audit-logs', 'record_audit_register_template.csv'],
  ['/admin/tasks', 'task_management_template.csv'],
  ['/admin/users', 'access_matrix_template.csv'],
  ['/ci/checklists', 'checklists_template.csv'],
  ['/ci/kaizens', 'kaizen_records_template.csv'],
  ['/ci/pokayokes', 'poka_yoke_template.csv'],
  ['/costing/jobs', 'costing_register_template.csv'],
  ['/gate/employee', 'employee_gate_pass_template.csv'],
  ['/gate/inward', 'material_inward_template.csv'],
  ['/gate/outward', 'material_outward_template.csv'],
  ['/gate/visitor', 'visitor_register_template.csv'],
  ['/hr/advances', 'employee_advances_template.csv'],
  ['/hr/attendance-history', 'attendance_history_template.csv'],
  ['/hr/attendance', 'attendance_entry_template.csv'],
  ['/hr/categories', 'category_master_template.csv'],
  ['/hr/departments', 'department_master_template.csv'],
  ['/hr/designations', 'designation_master_template.csv'],
  ['/hr/employees', 'employee_master_template.csv'],
  ['/hr/ess-portal', 'ess_portal_template.csv'],
  ['/hr/exit', 'exit_management_template.csv'],
  ['/hr/leave', 'leave_management_template.csv'],
  ['/hr/performance', 'performance_template.csv'],
  ['/hr/recruitment', 'recruitment_template.csv'],
  ['/hr/salary-records', 'salary_history_template.csv'],
  ['/hr/salary-slips', 'salary_slip_generation_template.csv'],
  ['/hr/training', 'training_template.csv'],
  ['/inventory/finished-goods-stock', 'finished_goods_stock_template.csv'],
  ['/inventory/floor-stock', 'floor_stock_opening_template.csv'],
  ['/inventory/item-opening', 'item_opening_template.csv'],
  ['/inventory/artifacts', 'current_stock_template.csv'],
  ['/inventory/movements/in', 'stock_ledger_template.csv'],
  ['/inventory/movements/out', 'stock_ledger_template.csv'],
  ['/inventory/movements', 'stock_ledger_template.csv'],
  ['/inventory/products', 'current_stock_template.csv'],
  ['/inventory/raw-material-stock', 'raw_material_stock_template.csv'],
  ['/inventory/semi-finished-stock', 'semi_finished_stock_template.csv'],
  ['/inventory/stores', 'store_setup_template.csv'],
  ['/maintenance/breakdowns', 'breakdown_reports_template.csv'],
  ['/maintenance/machines', 'machine_master_template.csv'],
  ['/manufacturing/bom', 'manufacturing_formula_registry_template.csv'],
  ['/manufacturing/conversion', 'stock_conversion_template.csv'],
  ['/manufacturing/demand', 'production_demand_template.csv'],
  ['/manufacturing/issue-history', 'issue_history_template.csv'],
  ['/manufacturing/job-card', 'job_route_card_template.csv'],
  ['/manufacturing/material-issue', 'issue_slip_template.csv'],
  ['/manufacturing/output', 'output_recording_template.csv'],
  ['/manufacturing/process-qc', 'process_qc_template.csv'],
  ['/manufacturing/work-orders', 'production_work_order_template.csv'],
  ['/masters/cities', 'city_master_template.csv'],
  ['/masters/cnc-tooling', 'cnc_tooling_template.csv'],
  ['/masters/consumables', 'consumables_template.csv'],
  ['/masters/countries', 'country_master_template.csv'],
  ['/masters/finished', 'finished_goods_template.csv'],
  ['/masters/fixed-assets', 'fixed_assets_template.csv'],
  ['/masters/gst', 'gst_hsn_rates_template.csv'],
  ['/masters/items', 'item_master_template.csv'],
  ['/masters/measurement-instruments', 'measurement_instruments_template.csv'],
  ['/masters/packing-materials', 'packing_material_template.csv'],
  ['/masters/raw-materials', 'raw_materials_template.csv'],
  ['/masters/repair-maintenance', 'repair_maintenance_template.csv'],
  ['/masters/semi-finished', 'semi_finished_template.csv'],
  ['/masters/service-items', 'service_items_template.csv'],
  ['/masters/states', 'state_master_template.csv'],
  ['/masters/terms', 'terms_conditions_template.csv'],
  ['/masters/tooling', 'tooling_template.csv'],
  ['/masters/tools-fixtures', 'tools_fixtures_template.csv'],
  ['/masters/units', 'units_of_measurement_template.csv'],
  ['/masters/vmc-tooling', 'vmc_tooling_template.csv'],
  ['/masters/wastage-scrap', 'wastage_scrap_template.csv'],
  ['/partners/customers', 'customer_directory_template.csv'],
  ['/partners/groups', 'corporate_hierarchy_template.csv'],
  ['/partners/logistics', 'logistics_transporters_template.csv'],
  ['/partners/master', 'master_sku_archive_template.csv'],
  ['/partners/unified', 'partner_consolidated_template.csv'],
  ['/partners/vendors', 'vendor_directory_template.csv'],
  ['/purchase/bills', 'vendor_bills_template.csv'],
  ['/purchase/gate-pass', 'purchase_gate_pass_template.csv'],
  ['/purchase/indent', 'material_acquisition_template.csv'],
  ['/purchase/orders', 'procurement_registry_template.csv'],
  ['/purchase/quotation-comparison', 'procurement_registry_template.csv'],
  ['/purchase/returns', 'purchase_returns_template.csv'],
  ['/purchase/sap-order-list', 'sap_order_list_template.csv'],
  ['/purchase/tracking', 'po_tracker_template.csv'],
  ['/qc/final', 'final_inspection_template.csv'],
  ['/qc/incoming-inspection', 'incoming_inspection_template.csv'],
  ['/qc/item-standards', 'qc_parameters_template.csv'],
  ['/qc/parameters', 'qc_parameters_template.csv'],
  ['/qc/process', 'in_process_qc_template.csv'],
  ['/qc/raw-material', 'rm_quality_template.csv'],
  ['/qc/semi-finished', 'sfg_quality_template.csv'],
  ['/reports', 'reports_catalog_template.csv'],
  ['/sales/orders', 'sales_orders_template.csv']
].sort((a, b) => b[0].length - a[0].length);

const getRouteCsvTemplate = (pathname) => {
  const match = ROUTE_CSV_TEMPLATES.find(([route]) => pathname === route || pathname.startsWith(`${route}/`));
  return match?.[1] || null;
};

const ROUTE_CSV_ENDPOINTS = [
  ['/admin/tasks', { read: '/tasks', write: '/tasks' }],
  ['/admin/users', { read: '/users', write: '/users' }],
  ['/ci/checklists', { read: '/ci/checklists', write: '/ci/checklists' }],
  ['/ci/kaizens', { read: '/ci/kaizens', write: '/ci/kaizens' }],
  ['/ci/pokayokes', { read: '/ci/pokayokes', write: '/ci/pokayokes' }],
  ['/costing/jobs', { read: '/costing', write: '/costing' }],
  ['/gate/employee', { read: '/employee-gate-passes', write: '/employee-gate-passes/bulk' }],
  ['/gate/inward', { read: '/gate-pass', write: '/gate-pass' }],
  ['/gate/outward', { read: '/gate-pass/outward', write: '/gate-pass/outward' }],
  ['/gate/visitor', { read: '/visitor-gate-passes', write: '/visitor-gate-passes' }],
  ['/hr/advances', { read: '/employee-advances', write: '/employee-advances/bulk' }],
  ['/hr/attendance-history', { read: '/attendance', write: '/attendance/bulk' }],
  ['/hr/attendance', { read: '/attendance', write: '/attendance/bulk' }],
  ['/hr/categories', { read: '/employee-categories', write: '/employee-categories/bulk' }],
  ['/hr/departments', { read: '/departments', write: '/departments/bulk' }],
  ['/hr/designations', { read: '/designations', write: '/designations/bulk' }],
  ['/hr/employees', { read: '/employees', write: '/employees/bulk' }],
  ['/hr/exit', { read: '/exits', write: '/exits' }],
  ['/hr/leave', { read: '/leaves', write: '/leaves' }],
  ['/hr/performance', { read: '/performance', write: '/performance' }],
  ['/hr/recruitment', { read: '/jobs', write: '/jobs' }],
  ['/hr/salary-records', { read: '/salary', write: '/salary/bulk' }],
  ['/hr/salary-slips', { read: '/salary', write: '/salary/bulk' }],
  ['/hr/training', { read: '/trainings', write: '/trainings/import' }],
  ['/inventory/movements/in', { read: '/movements', write: '/movements', params: { type: 'IN' }, defaults: { movementType: 'IN' } }],
  ['/inventory/movements/out', { read: '/movements', write: '/movements', params: { type: 'OUT' }, defaults: { movementType: 'OUT' } }],
  ['/inventory/movements', { read: '/movements', write: '/movements' }],
  ['/inventory/floor-stock', { read: '/item-openings', write: '/item-openings/bulk', defaults: { category: 'FLOOR' }, bulkChunkSize: 1000 }],
  ['/inventory/item-opening', { read: '/item-openings', write: '/item-openings/bulk', bulkChunkSize: 1000 }],
  ['/inventory/artifacts/raw-materials', { read: '/products', write: '/products', params: { itemType: 'RAW_MATERIAL' } }],
  ['/inventory/artifacts/semi-finished', { read: '/products', write: '/products', params: { itemType: 'SEMI_FINISHED' } }],
  ['/inventory/artifacts/finished-goods', { read: '/products', write: '/products', params: { itemType: 'FINISHED' } }],
  ['/inventory/artifacts/consumables', { read: '/products', write: '/products', params: { itemType: 'CONSUMABLE' } }],
  ['/inventory/artifacts/fixed-assets', { read: '/products', write: '/products', params: { itemType: 'FIXED_ASSET' } }],
  ['/inventory/artifacts/tools-fixtures', { read: '/products', write: '/products', params: { itemType: 'TOOLS_FIXTURES' } }],
  ['/inventory/artifacts/measurement-instruments', { read: '/products', write: '/products', params: { itemType: 'MEASUREMENT_INSTRUMENT' } }],
  ['/inventory/artifacts/service-items', { read: '/products', write: '/products', params: { itemType: 'SERVICE_ITEM' } }],
  ['/inventory/artifacts/packing-materials', { read: '/products', write: '/products', params: { itemType: 'PACKING_MATERIAL' } }],
  ['/inventory/artifacts/repair-maintenance', { read: '/products', write: '/products', params: { itemType: 'REPAIR_MAINTENANCE' } }],
  ['/inventory/artifacts/cnc-tooling', { read: '/products', write: '/products', params: { itemType: 'CNC_TOOLING' } }],
  ['/inventory/artifacts/vmc-tooling', { read: '/products', write: '/products', params: { itemType: 'VMC_TOOLING' } }],
  ['/inventory/artifacts/tooling', { read: '/products', write: '/products', params: { itemType: 'TOOLING' } }],
  ['/inventory/artifacts/wastage-scrap', { read: '/products', write: '/products', params: { itemType: 'WASTAGE_SCRAP' } }],
  ['/inventory/products', { read: '/products', write: '/products' }],
  ['/inventory/stores', { read: '/stores', write: '/stores' }],
  ['/maintenance/breakdowns', { read: '/breakdowns', write: '/breakdowns' }],
  ['/maintenance/machines', { read: '/machines', write: '/machines' }],
  ['/manufacturing/bom', { read: '/bom', write: '/bom' }],
  ['/manufacturing/conversion', { read: '/manufacturing', write: '/manufacturing/convert' }],
  ['/manufacturing/demand', { read: '/indents', write: '/indents', params: { type: 'PRODUCTION', status: 'APPROVED' } }],
  ['/manufacturing/issue-history', { read: '/manufacturing/issue', write: '/manufacturing/issue' }],
  ['/manufacturing/job-card', { read: '/manufacturing', write: '/manufacturing/production' }],
  ['/manufacturing/material-issue', { read: '/manufacturing/issue', write: '/manufacturing/issue' }],
  ['/manufacturing/output', { read: '/manufacturing', write: '/manufacturing/daily-output' }],
  ['/manufacturing/process-qc', { read: '/qc', write: '/manufacturing/qc' }],
  ['/manufacturing/work-orders', { read: '/manufacturing', write: '/manufacturing' }],
  ['/masters/consumables', { read: '/items', write: '/items', params: { type: 'CONSUMABLE' }, defaults: { itemType: 'CONSUMABLE' } }],
  ['/masters/fixed-assets', { read: '/items', write: '/items', params: { type: 'FIXED_ASSET' }, defaults: { itemType: 'FIXED_ASSET' } }],
  ['/masters/finished', { read: '/items', write: '/items', params: { type: 'FINISHED' }, defaults: { itemType: 'FINISHED' } }],
  ['/masters/gst', { read: '/gst', write: '/gst' }],
  ['/masters/items', { read: '/items', write: '/items' }],
  ['/masters/tools-fixtures', { read: '/items', write: '/items', params: { type: 'TOOLS_FIXTURES' }, defaults: { itemType: 'TOOLS_FIXTURES' } }],
  ['/masters/measurement-instruments', { read: '/items', write: '/items', params: { type: 'MEASUREMENT_INSTRUMENT' }, defaults: { itemType: 'MEASUREMENT_INSTRUMENT' } }],
  ['/masters/service-items', { read: '/items', write: '/items', params: { type: 'SERVICE_ITEM' }, defaults: { itemType: 'SERVICE_ITEM' } }],
  ['/masters/packing-materials', { read: '/items', write: '/items', params: { type: 'PACKING_MATERIAL' }, defaults: { itemType: 'PACKING_MATERIAL' } }],
  ['/masters/repair-maintenance', { read: '/items', write: '/items', params: { type: 'REPAIR_MAINTENANCE' }, defaults: { itemType: 'REPAIR_MAINTENANCE' } }],
  ['/masters/cnc-tooling', { read: '/items', write: '/items', params: { type: 'CNC_TOOLING' }, defaults: { itemType: 'CNC_TOOLING' } }],
  ['/masters/vmc-tooling', { read: '/items', write: '/items', params: { type: 'VMC_TOOLING' }, defaults: { itemType: 'VMC_TOOLING' } }],
  ['/masters/tooling', { read: '/items', write: '/items', params: { type: 'TOOLING' }, defaults: { itemType: 'TOOLING' } }],
  ['/masters/wastage-scrap', { read: '/items', write: '/items', params: { type: 'WASTAGE_SCRAP' }, defaults: { itemType: 'WASTAGE_SCRAP' } }],
  ['/masters/raw-materials', { read: '/items', write: '/items', params: { type: 'RAW_MATERIAL' }, defaults: { itemType: 'RAW_MATERIAL' } }],
  ['/masters/semi-finished', { read: '/items', write: '/items', params: { type: 'SEMI_FINISHED' }, defaults: { itemType: 'SEMI_FINISHED' } }],
  ['/masters/terms', { read: '/terms', write: '/terms' }],
  ['/masters/units', { read: '/units', write: '/units' }],
  ['/partners/customers', { read: '/customers', write: '/customers' }],
  ['/partners/groups', { read: '/groups', write: '/groups' }],
  ['/partners/logistics', { read: '/transporters', write: '/transporters' }],
  ['/partners/master', { read: '/items', write: '/items' }],
  ['/partners/unified', { read: '/groups', write: '/groups' }],
  ['/partners/vendors', { read: '/vendors', write: '/vendors' }],
  ['/purchase/bills', { read: '/purchase-bills', write: '/purchase-bills' }],
  ['/purchase/indent', { read: '/indents', write: '/indents' }],
  ['/purchase/orders', { read: '/purchase-orders', write: '/purchase-orders' }],
  ['/purchase/quotation-comparison', { read: '/purchase-orders', write: '/purchase-orders' }],
  ['/purchase/returns', { read: '/purchase-returns', write: '/purchase-returns' }],
  ['/purchase/sap-order-list', { read: '/purchase-orders', write: '/purchase-orders' }],
  ['/purchase/tracking', { read: '/purchase-orders', write: '/purchase-orders' }],
  ['/qc/final', { read: '/qc', write: '/qc', defaults: { stage: 'FINAL' } }],
  ['/qc/incoming-inspection', { read: '/incoming-inspection', write: '/incoming-inspection' }],
  ['/qc/item-standards', { read: '/item-qc-standards', write: '/item-qc-standards' }],
  ['/qc/parameters', { read: '/qc-parameters', write: '/qc-parameters' }],
  ['/qc/process', { read: '/qc', write: '/qc', defaults: { stage: 'PROCESS' } }],
  ['/qc/raw-material', { read: '/qc', write: '/qc', defaults: { stage: 'RAW_MATERIAL' } }],
  ['/qc/semi-finished', { read: '/qc', write: '/qc', defaults: { stage: 'SEMI_FINISHED' } }],
  ['/sales/orders', { read: '/sales-orders', write: '/sales-orders' }]
].sort((a, b) => b[0].length - a[0].length);

const getRouteCsvEndpoint = (pathname) => {
  const match = ROUTE_CSV_ENDPOINTS.find(([route]) => pathname === route || pathname.startsWith(`${route}/`));
  return match?.[1] || null;
};

const ROUTE_DELETE_ENDPOINTS = [
  ['/admin/tasks', { read: '/tasks', delete: '/tasks' }],
  ['/admin/users', { read: '/users', delete: '/users' }],
  ['/ci/checklists', { read: '/ci/checklists', delete: '/ci/checklists' }],
  ['/ci/kaizens', { read: '/ci/kaizens', delete: '/ci/kaizens' }],
  ['/ci/pokayokes', { read: '/ci/pokayokes', delete: '/ci/pokayokes' }],
  ['/costing/jobs', { read: '/costing', delete: '/costing' }],
  ['/gate/employee', { read: '/employee-gate-passes', delete: '/employee-gate-passes' }],
  ['/gate/inward', { read: '/gate-pass', delete: '/gate-pass' }],
  ['/gate/outward', { read: '/gate-pass/outward', delete: '/gate-pass/outward' }],
  ['/gate/visitor', { read: '/visitor-gate-passes', delete: '/visitor-gate-passes' }],
  ['/hr/advances', { read: '/employee-advances', delete: '/employee-advances' }],
  ['/hr/categories', { read: '/employee-categories', delete: '/employee-categories' }],
  ['/hr/attendance-history', { read: '/attendance', delete: '/attendance', reasonRequired: true }],
  ['/hr/attendance', { read: '/attendance', delete: '/attendance', reasonRequired: true }],
  ['/hr/departments', { read: '/departments', delete: '/departments' }],
  ['/hr/designations', { read: '/designations', delete: '/designations' }],
  ['/hr/employees', { read: '/employees', delete: '/employees' }],
  ['/hr/exit', { read: '/exits', delete: '/exits' }],
  ['/hr/leave', { read: '/leaves', delete: '/leaves' }],
  ['/hr/performance', { read: '/performance', delete: '/performance' }],
  ['/hr/recruitment', { read: '/jobs', delete: '/jobs' }],
  ['/hr/salary-records', { read: '/salary', delete: '/salary' }],
  ['/hr/salary-slips', { read: '/salary', delete: '/salary' }],
  ['/hr/training', { read: '/trainings', delete: '/trainings', reasonRequired: true }],
  ['/inventory/floor-stock', { read: '/item-openings', delete: '/item-openings', params: { category: 'FLOOR' } }],
  ['/inventory/item-opening', { read: '/item-openings', delete: '/item-openings' }],
  ['/inventory/movements/in', { read: '/movements', delete: '/movements', params: { type: 'IN' } }],
  ['/inventory/movements/out', { read: '/movements', delete: '/movements', params: { type: 'OUT' } }],
  ['/inventory/movements', { read: '/movements', delete: '/movements' }],
  ['/inventory/artifacts/raw-materials', { read: '/products', delete: '/products', params: { itemType: 'RAW_MATERIAL' } }],
  ['/inventory/artifacts/semi-finished', { read: '/products', delete: '/products', params: { itemType: 'SEMI_FINISHED' } }],
  ['/inventory/artifacts/finished-goods', { read: '/products', delete: '/products', params: { itemType: 'FINISHED' } }],
  ['/inventory/artifacts/consumables', { read: '/products', delete: '/products', params: { itemType: 'CONSUMABLE' } }],
  ['/inventory/artifacts/fixed-assets', { read: '/products', delete: '/products', params: { itemType: 'FIXED_ASSET' } }],
  ['/inventory/artifacts/tools-fixtures', { read: '/products', delete: '/products', params: { itemType: 'TOOLS_FIXTURES' } }],
  ['/inventory/artifacts/measurement-instruments', { read: '/products', delete: '/products', params: { itemType: 'MEASUREMENT_INSTRUMENT' } }],
  ['/inventory/artifacts/service-items', { read: '/products', delete: '/products', params: { itemType: 'SERVICE_ITEM' } }],
  ['/inventory/artifacts/packing-materials', { read: '/products', delete: '/products', params: { itemType: 'PACKING_MATERIAL' } }],
  ['/inventory/artifacts/repair-maintenance', { read: '/products', delete: '/products', params: { itemType: 'REPAIR_MAINTENANCE' } }],
  ['/inventory/artifacts/cnc-tooling', { read: '/products', delete: '/products', params: { itemType: 'CNC_TOOLING' } }],
  ['/inventory/artifacts/vmc-tooling', { read: '/products', delete: '/products', params: { itemType: 'VMC_TOOLING' } }],
  ['/inventory/artifacts/tooling', { read: '/products', delete: '/products', params: { itemType: 'TOOLING' } }],
  ['/inventory/artifacts/wastage-scrap', { read: '/products', delete: '/products', params: { itemType: 'WASTAGE_SCRAP' } }],
  ['/inventory/products', { read: '/products', delete: '/products' }],
  ['/inventory/stores', { read: '/stores', delete: '/stores' }],
  ['/maintenance/breakdowns', { read: '/breakdowns', delete: '/breakdowns' }],
  ['/maintenance/machines', { read: '/machines', delete: '/machines' }],
  ['/manufacturing/bom', { read: '/bom', delete: '/bom' }],
  ['/manufacturing/demand', { read: '/indents', delete: '/indents', params: { type: 'PRODUCTION', status: 'APPROVED' } }],
  ['/manufacturing/issue-history', { read: '/manufacturing/issue', delete: '/manufacturing/issue' }],
  ['/manufacturing/work-orders', { read: '/manufacturing', delete: '/manufacturing' }],
  ['/masters/consumables', { read: '/items', delete: '/items', params: { type: 'CONSUMABLE' } }],
  ['/masters/fixed-assets', { read: '/items', delete: '/items', params: { type: 'FIXED_ASSET' } }],
  ['/masters/finished', { read: '/items', delete: '/items', params: { type: 'FINISHED' } }],
  ['/masters/gst', { read: '/gst', delete: '/gst' }],
  ['/masters/items', { read: '/items', delete: '/items' }],
  ['/masters/tools-fixtures', { read: '/items', delete: '/items', params: { type: 'TOOLS_FIXTURES' } }],
  ['/masters/measurement-instruments', { read: '/items', delete: '/items', params: { type: 'MEASUREMENT_INSTRUMENT' } }],
  ['/masters/service-items', { read: '/items', delete: '/items', params: { type: 'SERVICE_ITEM' } }],
  ['/masters/packing-materials', { read: '/items', delete: '/items', params: { type: 'PACKING_MATERIAL' } }],
  ['/masters/repair-maintenance', { read: '/items', delete: '/items', params: { type: 'REPAIR_MAINTENANCE' } }],
  ['/masters/cnc-tooling', { read: '/items', delete: '/items', params: { type: 'CNC_TOOLING' } }],
  ['/masters/vmc-tooling', { read: '/items', delete: '/items', params: { type: 'VMC_TOOLING' } }],
  ['/masters/tooling', { read: '/items', delete: '/items', params: { type: 'TOOLING' } }],
  ['/masters/wastage-scrap', { read: '/items', delete: '/items', params: { type: 'WASTAGE_SCRAP' } }],
  ['/masters/raw-materials', { read: '/items', delete: '/items', params: { type: 'RAW_MATERIAL' } }],
  ['/masters/semi-finished', { read: '/items', delete: '/items', params: { type: 'SEMI_FINISHED' } }],
  ['/masters/terms', { read: '/terms', delete: '/terms' }],
  ['/masters/units', { read: '/units', delete: '/units' }],
  ['/masters/countries', { read: '/locations/countries', delete: '/locations/countries' }],
  ['/masters/states', { read: '/locations/states', delete: '/locations/states' }],
  ['/masters/cities', { read: '/locations/cities', delete: '/locations/cities' }],
  ['/partners/customers', { read: '/customers', delete: '/customers' }],
  ['/partners/groups', { read: '/groups', delete: '/groups' }],
  ['/partners/logistics', { read: '/transporters', delete: '/transporters' }],
  ['/partners/master', { read: '/items', delete: '/items' }],
  ['/partners/unified', { read: '/groups', delete: '/groups' }],
  ['/partners/vendors', { read: '/vendors', delete: '/vendors' }],
  ['/purchase/bills', { read: '/purchase-bills', delete: '/purchase-bills' }],
  ['/purchase/gate-pass', { read: '/gate-pass', delete: '/gate-pass' }],
  ['/purchase/grn', { read: '/grn', delete: '/grn' }],
  ['/purchase/indent', { read: '/indents', delete: '/indents' }],
  ['/purchase/orders', { read: '/purchase-orders', delete: '/purchase-orders' }],
  ['/purchase/returns', { read: '/purchase-returns', delete: '/purchase-returns' }],
  ['/purchase/sap-order-list', { read: '/purchase-orders', delete: '/purchase-orders' }],
  ['/purchase/tracking', { read: '/purchase-orders', delete: '/purchase-orders' }],
  ['/qc/final', { read: '/qc/reports', delete: '/qc/reports', params: { stage: 'FINAL' } }],
  ['/qc/incoming-inspection', { read: '/incoming-inspection', delete: '/incoming-inspection' }],
  ['/qc/item-standards', { read: '/item-qc-standards', delete: '/item-qc-standards' }],
  ['/qc/parameters', { read: '/qc-parameters', delete: '/qc-parameters' }],
  ['/qc/process', { read: '/qc/reports', delete: '/qc/reports', params: { stage: 'PROCESS' } }],
  ['/qc/raw-material', { read: '/qc/reports', delete: '/qc/reports', params: { stage: 'RAW_MATERIAL_TEST' } }],
  ['/qc/semi-finished', { read: '/qc/reports', delete: '/qc/reports', params: { stage: 'SEMI_FINISHED' } }],
  ['/sales/orders', { read: '/sales-orders', delete: '/sales-orders' }]
].sort((a, b) => b[0].length - a[0].length);

const getRouteDeleteEndpoint = (pathname) => {
  const match = ROUTE_DELETE_ENDPOINTS.find(([route]) => pathname === route || pathname.startsWith(`${route}/`));
  return match?.[1] || null;
};

const getExactRouteDeleteEndpoint = (pathname) => {
  const match = ROUTE_DELETE_ENDPOINTS.find(([route]) => pathname === route);
  return match?.[1] || null;
};

function normalizeHeaderKey(header) {
  return String(header || '')
    .replace(/&/g, ' and ')
    .replace(/\//g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const IMPORT_HEADER_ALIASES = Object.fromEntries(Object.entries({
  'Employee Code': 'employeeCode',
  'Employee Name': 'employeeName',
  'Full Name': 'name',
  'Father Name': 'fatherName',
  'Employee Type': 'employeeType',
  'Employment Status': 'status',
  Department: 'department',
  'Department Name': 'name',
  Designation: 'designation',
  'Designation Name': 'name',
  Category: 'category',
  'Category Name': 'name',
  'Joining Date': 'joiningDate',
  DOB: 'dob',
  'Date Of Birth': 'dob',
  'Aadhar Number': 'aadharNumber',
  'Aadhaar Number': 'aadharNumber',
  'PAN Number': 'panNumber',
  'Official Email': 'email',
  'Mobile Number': 'phone',
  'Alternative Number': 'alternativeNumber',
  'Biometric ID': 'biometricId',
  'PF / UAN Number': 'pfUanNumber',
  'UAN Number': 'pfUanNumber',
  'Member ID': 'memberId',
  'ESI Number': 'esiNumber',
  'Bank Name': 'bankName',
  'Account Number': 'accountNumber',
  'IFSC Code': 'ifscCode',
  Salary: 'salary',
  'Payment Mode': 'paymentMode',
  'Task Title': 'title',
  'Task Type': 'category',
  'Task Date': 'date',
  'Due Date': 'deadline',
  Priority: 'priority',
  'Assigned To Employee Code': 'assignedTo',
  'Assigned By Employee Code': 'assignedBy',
  Description: 'description',
  Status: 'status',
  'Completion Percent': 'completion',
  'Progress Percent': 'progressPercent',
  'Trainee Employee Code': 'traineeEmployeeCode',
  'Lead Facilitator Employee Code': 'leadFacilitatorEmployeeCode',
  'Learned From / Guide Employee Codes': 'learnedFromGuideEmployeeCodes',
  'What Employee Learned': 'learned',
  'Program Title': 'title',
  'Program Category': 'type',
  'Commencement Date': 'startDate',
  'Conclusion Date': 'endDate',
  'Registry Audit Status': 'status',
  'Program Scope & Objectives': 'scope',
  'Mandate Profile': 'title',
  'Functional Context': 'functionalContext',
  Headcount: 'headcount',
  'Approval Date': 'approvalDate',
  'Leave From': 'startDate',
  'Leave Until': 'endDate',
  'Leave Type': 'leaveType',
  'Justification Reason': 'reason',
  'Exit Classification': 'exitType',
  'Separation Date': 'exitDate',
  'Vendor Name': 'companyName',
  'Customer Name': 'companyName',
  'Client Name': 'companyName',
  'Company Name': 'companyName',
  'Contact Person': 'contactPerson',
  Phone: 'phone',
  Email: 'email',
  Address: 'address',
  'Country Name': 'country',
  Country: 'country',
  'State Name': 'state',
  State: 'state',
  'City Name': 'city',
  City: 'city',
  'City Pin Code': 'pinCode',
  'PIN Code': 'pinCode',
  Pincode: 'pinCode',
  'GST Number': 'gstNumber',
  'Warehouse Code': 'warehouseCode',
  'Warehouse Name': 'warehouseName',
  'Warehouse Type': 'warehouseType',
  'Store Code': 'storeCode',
  'Store Name': 'storeName',
  'Store Type': 'storeType',
  Classification: 'classification',
  'Floor Location': 'floorLocation',
  'Item Code': 'itemCode',
  'Item Name': 'itemName',
  'Item Type': 'itemType',
  'Opening Category': 'category',
  'Entry Date': 'openingDate',
  'Opening Date': 'openingDate',
  'Opening Quantity': 'quantity',
  'Opening Qty': 'quantity',
  'Opening Rate': 'rate',
  'Opening Batch No': 'batchNo',
  'Batch Reference': 'batchNo',
  'Product Barcode': 'productBarcode',
  Barcode: 'barcode',
  'Available Quantity': 'quantity',
  'Current Quantity': 'quantity',
  'Reserved Quantity': 'reservedQuantity',
  'Manufacturing Date': 'mfgDate',
  'MFG Date': 'mfgDate',
  'Expiration Date': 'expDate',
  'Expiry Date': 'expDate',
  'Movement Date': 'date',
  'Movement Type': 'movementType',
  Operation: 'movementType',
  'Source Store Code': 'fromStoreCode',
  'Source Warehouse': 'fromStoreName',
  'From Store': 'fromStoreName',
  'From Store Code': 'fromStoreCode',
  'Destination Store Code': 'toStoreCode',
  'Destination Warehouse': 'toStoreName',
  'To Store': 'toStoreName',
  'To Store Code': 'toStoreCode',
  Reason: 'remark',
  Remarks: 'remark',
  'Audit Notes': 'remark',
  'SKU Code': 'sku',
  Unit: 'unit',
  UOM: 'unit',
  UnitCode: 'unitCode',
  'Unit Code': 'unitCode',
  UnitName: 'unitName',
  'Unit Name': 'unitName',
  DecimalPlaces: 'decimalPlaces',
  'Decimal Places': 'decimalPlaces',
  IsBaseUnit: 'isBaseUnit',
  'Is Base Unit': 'isBaseUnit',
  ConversionFactor: 'conversionFactor',
  'Conversion Factor': 'conversionFactor',
  'GST Rate': 'gstRate',
  'GST Percent': 'gstRate',
  'Item HSN Code': 'hsnCode',
  'Item HSN Name': 'hsnName',
  'HSN Code': 'hsnCode',
  'HSN Name': 'hsnName',
  'SGST Rate': 'sgstRate',
  'CGST Rate': 'cgstRate',
  'IGST Rate': 'igstRate',
  'Minimum Stock': 'minStockLevel',
  'Minimum Stock Level': 'minStockLevel',
  'Maximum Stock': 'maxStockLevel',
  'Maximum Stock Level': 'maxStockLevel',
  'Batch Number Required': 'batchNumberEnabled',
  'Batch Required': 'batchNumberEnabled',
  'Batch No': 'defaultBatchNo',
  'Batch Number': 'defaultBatchNo',
  'Default Batch No': 'defaultBatchNo',
  'Image URL': 'imageUrl',
  'Machine Name': 'name',
  'Machine Code': 'code',
  'Site Location': 'location',
  Location: 'location',
  Quantity: 'quantity',
  Rate: 'rate',
  Amount: 'amount'
}).map(([label, key]) => [normalizeHeaderKey(label), key]));

const toCamelKey = (header) => {
  const words = normalizeHeaderKey(header).split(' ').filter(Boolean);
  if (!words.length) return '';
  return words.map((word, index) => (index === 0 ? word : `${word.charAt(0).toUpperCase()}${word.slice(1)}`)).join('');
};

const getImportKey = (header) => IMPORT_HEADER_ALIASES[normalizeHeaderKey(header)] || toCamelKey(header);

const normalizeImportDate = (value) => {
  const text = String(value || '').trim();
  const match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return text;
  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
};

const normalizeImportCell = (value, key) => {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (/(date|dob|month)$/i.test(key)) return normalizeImportDate(text);
  if (/^is[A-Z]/.test(key)) {
    const lowered = text.toLowerCase();
    if (['true', 'yes', 'y', '1'].includes(lowered)) return true;
    if (['false', 'no', 'n', '0'].includes(lowered)) return false;
  }
  if (/(amount|rate|qty|quantity|count|headcount|hours|percent|salary|stock|limit|days|pay|deduction|gross|net|basic|hra|conveyance|allowance|incentive|tds|pf|esi|price|cost|completion|progressPercent)$/i.test(key)) {
    const number = Number(text.replace(/[₹,\s]/g, ''));
    return Number.isFinite(number) ? number : text;
  }
  return text;
};

const csvRowToPayload = (row, defaults = {}) => {
  const payload = { ...defaults };
  Object.entries(row || {}).forEach(([header, value]) => {
    const key = getImportKey(header);
    if (!key) return;
    const cleaned = normalizeImportCell(value, key);
    if (cleaned !== '') payload[key] = cleaned;
  });
  return payload;
};

const getRowsFromResponse = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.records)) return data.records;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.salarySlips)) return data.salarySlips;
  return [];
};

const getEndpointRequestConfig = (endpoint, extraParams = {}) => {
  const params = {
    ...(endpoint?.params || {}),
    ...extraParams
  };
  Object.keys(params).forEach(key => params[key] === undefined && delete params[key]);
  return Object.keys(params).length ? { params } : undefined;
};

const pickFirstText = (...values) => values
  .map(value => (value === null || value === undefined ? '' : String(value).trim()))
  .find(Boolean) || '';

const getRecordPrimaryText = (record = {}) => pickFirstText(
  record.name,
  record.title,
  record.employeeName,
  record.employee?.name,
  record.companyName,
  record.customerName,
  record.vendorName,
  record.contactPerson,
  record.itemName,
  record.storeName,
  record.issueNo,
  record.woNo,
  record.qcNo,
  record.bomCode,
  record.poNo,
  record.indentNo,
  record.grnNo,
  record.inspectionNo,
  record.billNo,
  record.returnNo,
  record.gatePassNo,
  record.barcode,
  record.visitorName,
  record.machineName,
  record.code,
  record.employeeCode,
  record.id
);

const getRecordSecondaryText = (record = {}) => [
  record.employeeCode,
  record.code,
  record.status,
  record.department,
  record.department?.name,
  record.category,
  record.type,
  record.item?.itemName,
  record.bom?.productName,
  record.workOrder?.woNo,
  record.template?.name,
  record.grn?.grnNo,
  record.po?.poNo,
  record.vendor?.companyName,
  record.email,
  record.phone,
  record.createdAt ? new Date(record.createdAt).toLocaleDateString() : ''
].map(value => (value === null || value === undefined ? '' : String(value).trim())).filter(Boolean).slice(0, 3).join(' • ');

const getRecordSearchText = (record = {}) => [
  getRecordPrimaryText(record),
  getRecordSecondaryText(record),
  record.id
].join(' ').toLowerCase();

export const RECORDS_MUTATED_EVENT = 'nexuserp:records-mutated';
const BULK_IMPORT_CHUNK_SIZE = 5000;
const BULK_DELETE_CHUNK_SIZE = 5000;
const SELECT_DELETE_PAGE_SIZE = 500;

const broadcastMutationFallback = (detail = {}) => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('nexuserp:mutation', {
    detail: {
      method: detail.action || 'mutation',
      url: detail.endpoint || detail.readEndpoint || window.location.pathname,
      at: new Date().toISOString(),
      ...detail
    }
  }));
};

const chunkArray = (items = [], size = 1000) => {
  const chunks = [];
  for (let index = 0; index < items.length; index += size) chunks.push(items.slice(index, index + size));
  return chunks;
};

const clampPercent = (value) => Math.max(0, Math.min(100, Math.round(Number(value) || 0)));

const renderOperationProgress = (label, percent, detail, status = 'running') => {
  const safePercent = clampPercent(percent);
  const isDone = status === 'success';
  const isError = status === 'error';
  const tone = isError
    ? 'from-rose-500 to-red-500'
    : isDone
      ? 'from-emerald-400 to-cyan-400'
      : 'from-blue-500 via-cyan-400 to-emerald-400';

  return (
    <div className="min-w-[320px] max-w-[92vw] rounded-2xl border border-slate-200/80 bg-white/95 p-3 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-[#121824]/95">
      <div className="mb-2 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
            {isDone ? 'Finished' : isError ? 'Stopped' : 'Processing'}
          </p>
          <p className="truncate text-sm font-black text-slate-900 dark:text-white">{label}</p>
          {detail && <p className="mt-0.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">{detail}</p>}
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${isError ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-white'}`}>
          {isDone ? 'Done' : isError ? 'Error' : `${safePercent}%`}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${tone} transition-all duration-300 ease-out`}
          style={{ width: `${safePercent}%` }}
        />
      </div>
    </div>
  );
};

export const createOperationProgress = (label) => {
  let percent = 0;
  const toastOptions = {
    position: 'top-center',
    duration: Infinity,
    style: { background: 'transparent', boxShadow: 'none', padding: 0 }
  };
  const id = toast.loading(renderOperationProgress(label, percent, 'Starting...'), toastOptions);

  return {
    update(nextPercent, detail) {
      percent = Math.max(percent, clampPercent(nextPercent));
      toast.loading(renderOperationProgress(label, percent, detail), { ...toastOptions, id });
    },
    success(detail = 'Finished') {
      percent = 100;
      toast.success(renderOperationProgress(label, percent, detail, 'success'), {
        ...toastOptions,
        id,
        duration: 2400
      });
    },
    error(detail = 'Operation failed') {
      toast.error(renderOperationProgress(label, percent || 100, detail, 'error'), {
        ...toastOptions,
        id,
        duration: 3500
      });
    }
  };
};

const notifyRecordsMutated = (detail = {}) => {
  if (typeof window === 'undefined') return false;
  const event = new CustomEvent(RECORDS_MUTATED_EVENT, {
    cancelable: true,
    detail: {
      path: window.location.pathname,
      ...detail
    }
  });
  return !window.dispatchEvent(event);
};

const reloadAfterUnhandledDelete = (handled) => {
  if (handled || typeof window === 'undefined') return;
  window.setTimeout(() => {
    window.location.reload();
  }, 650);
};

const recordWipeTimers = new WeakMap();

const animateRecordWipe = () => {
  if (typeof document === 'undefined') return;
  const target = document.querySelector('.record-table-card, .record-page-shell table, .record-page-shell .card');
  if (!target) return;

  const previous = {
    transition: target.style.transition,
    opacity: target.style.opacity,
    transform: target.style.transform,
    filter: target.style.filter
  };
  const activeTimer = recordWipeTimers.get(target);
  if (activeTimer) window.clearTimeout(activeTimer);

  target.style.transition = 'opacity 260ms ease, transform 260ms ease, filter 260ms ease';
  target.style.opacity = '0.28';
  target.style.transform = 'translateY(8px) scale(0.995)';
  target.style.filter = 'blur(1px)';

  const timer = window.setTimeout(() => {
    target.style.opacity = previous.opacity;
    target.style.transform = previous.transform;
    target.style.filter = previous.filter;
    target.style.transition = previous.transition;
    recordWipeTimers.delete(target);
  }, 320);
  recordWipeTimers.set(target, timer);
};

const formatExportCell = (value) => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    if ('name' in value) return value.name;
    if ('employeeCode' in value) return value.employeeCode;
    if ('code' in value) return value.code;
    return JSON.stringify(value);
  }
  return value;
};

const exportEndpointRecords = async (endpoint, title) => {
  const progress = createOperationProgress(`Exporting ${title || 'records'}`);
  if (!endpoint?.read) {
    progress.update(35, 'Reading visible table');
    const exported = exportVisibleTable(title);
    if (exported) progress.success('Finished');
    else progress.error('No table records found');
    return;
  }

  try {
    progress.update(10, 'Fetching records');
    const response = await api.get(endpoint.read, getEndpointRequestConfig(endpoint));
    const records = getRowsFromResponse(response.data);
    if (!records.length) {
      progress.error('No records found');
      toast.error('Export ke liye records nahi mile');
      return;
    }

    progress.update(45, `${records.length} records ready`);
    const keys = [...records.reduce((set, record) => {
      Object.keys(record || {}).forEach(key => set.add(key));
      return set;
    }, new Set())];
    const safeTitle = String(title || 'page_export').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'page_export';
    progress.update(75, 'Preparing CSV file');
    const rows = [
      keys,
      ...records.map(record => keys.map(key => formatExportCell(record?.[key])))
    ];
    downloadCsvFile(`${safeTitle}_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    progress.update(100, 'Download started');
    progress.success(`${records.length} records exported`);
    toast.success('All records exported');
  } catch (error) {
    progress.error(error.response?.data?.error || error.response?.data?.message || 'Export failed');
    toast.error(error.response?.data?.error || error.response?.data?.message || 'Export failed');
  }
};

const importEndpointRecords = async (file, endpoint, title) => {
  const progress = createOperationProgress(`Importing ${title || 'records'}`);
  if (!endpoint?.write) {
    progress.error('Import API missing');
    toast.error('Is page ke liye import API configured nahi hai');
    return;
  }

  try {
    progress.update(8, 'Reading CSV file');
    const parsedRows = await parseCSV(file);
    const payloads = parsedRows
      .map(row => csvRowToPayload(row, endpoint.defaults || {}))
      .filter(payload => Object.keys(payload).length);

    if (!payloads.length) {
      progress.error('No valid records found');
      toast.error('Import CSV me records nahi mile');
      return;
    }

    progress.update(22, `${payloads.length} rows validated`);
    if (endpoint.write.endsWith('/bulk')) {
      const chunks = chunkArray(payloads, endpoint.bulkChunkSize || BULK_IMPORT_CHUNK_SIZE);
      for (let index = 0; index < chunks.length; index += 1) {
        await api.post(endpoint.write, endpoint.bulkPayloadKey ? { [endpoint.bulkPayloadKey]: chunks[index] } : chunks[index]);
        const uploaded = Math.min(payloads.length, (index + 1) * (endpoint.bulkChunkSize || BULK_IMPORT_CHUNK_SIZE));
        progress.update(22 + ((index + 1) / chunks.length) * 70, `Uploaded ${uploaded} of ${payloads.length}`);
      }
    } else {
      for (let index = 0; index < payloads.length; index += 1) {
        try {
          await api.post(endpoint.write, payloads[index]);
          progress.update(22 + ((index + 1) / payloads.length) * 70, `Imported ${index + 1} of ${payloads.length}`);
        } catch (error) {
          const message = error.response?.data?.error || error.response?.data?.message || error.message || 'Import failed';
          progress.error(`Row ${index + 2}: ${message}`);
          throw new Error(`Row ${index + 2}: ${message}`);
        }
      }
    }

    progress.update(96, 'Refreshing page data');
    const handled = notifyRecordsMutated({ action: 'import', endpoint: endpoint.write, title });
    if (!handled) broadcastMutationFallback({ action: 'import', endpoint: endpoint.write, title });
    progress.success(`${payloads.length} records imported`);
    toast.success(`${title || 'Records'} imported`);
  } catch (error) {
    progress.error(error.response?.data?.error || error.response?.data?.message || error.message || 'Import failed');
    throw error;
  }
};

const legacyDeleteEndpointRecords = async (endpoint, title, progress) => {
  progress.update(8, 'Counting records');
  const response = await api.get(endpoint.read, getEndpointRequestConfig(endpoint, { all: 'true' }));
  const records = getRowsFromResponse(response.data).filter(record => record?.id);
  if (!records.length) {
    progress.error('No records found');
    toast.error('Delete ke liye records nahi mile');
    return;
  }

  progress.update(14, `${records.length} records found`);
  const phrase = `DELETE ${records.length}`;
  const confirmation = window.prompt(`Ye ${records.length} ${title || 'records'} permanently delete karega. Confirm karne ke liye "${phrase}" type karein.`);
  if (confirmation !== phrase) {
    progress.error('Delete cancelled');
    return;
  }

  let reason = '';
  if (endpoint.reasonRequired) {
    reason = window.prompt('Delete reason required hai. Reason enter karein:')?.trim() || '';
    if (!reason) {
      progress.error('Delete reason missing');
      toast.error('Delete reason required hai');
      return;
    }
  }

  progress.update(18, 'Deleting records');
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    await api.delete(`${endpoint.delete}/${record.id}`, reason ? { data: { reason } } : undefined);
    progress.update(18 + ((index + 1) / records.length) * 76, `Deleted ${index + 1} of ${records.length}`);
  }

  progress.update(98, 'Refreshing page data');
  const handled = notifyRecordsMutated({ action: 'delete-all', endpoint: endpoint.delete, readEndpoint: endpoint.read, title, count: records.length });
  if (!handled) {
    animateRecordWipe();
    broadcastMutationFallback({ action: 'delete-all', endpoint: endpoint.delete, readEndpoint: endpoint.read, title, count: records.length });
  }
  progress.success(`${records.length} records deleted`);
  toast.success(`${records.length} records deleted`);
  reloadAfterUnhandledDelete(handled);
};

const deleteEndpointRecords = async (endpoint, title) => {
  const progress = createOperationProgress(`Deleting ${title || 'records'}`);
  if (!endpoint?.read || !endpoint?.delete) {
    progress.error('Delete API missing');
    toast.error('Is page ke liye delete all API configured nahi hai');
    return;
  }

  try {
    progress.update(8, 'Counting records on server');
    const preview = await api.post('/bulk-operations/delete', {
      endpoint: endpoint.delete,
      all: true,
      dryRun: true,
      filters: endpoint.params || {}
    });
    const total = Number(preview.data?.count || 0);
    if (!total) {
      progress.error('No records found');
      toast.error('Delete ke liye records nahi mile');
      return;
    }

    progress.update(14, `${total} records found`);
    const phrase = `DELETE ${total}`;
    const confirmation = window.prompt(`Ye ${total} ${title || 'records'} permanently delete karega. Confirm karne ke liye "${phrase}" type karein.`);
    if (confirmation !== phrase) {
      progress.error('Delete cancelled');
      return;
    }

    let reason = '';
    if (endpoint.reasonRequired) {
      reason = window.prompt('Delete reason required hai. Reason enter karein:')?.trim() || '';
      if (!reason) {
        progress.error('Delete reason missing');
        toast.error('Delete reason required hai');
        return;
      }
    }

    progress.update(22, 'Deleting records in bulk');
    const response = await api.post('/bulk-operations/delete', {
      endpoint: endpoint.delete,
      all: true,
      filters: endpoint.params || {},
      reason
    });
    const deleted = Number(response.data?.deleted ?? total);

    progress.update(98, 'Refreshing page data');
    const handled = notifyRecordsMutated({ action: 'delete-all', endpoint: endpoint.delete, readEndpoint: endpoint.read, title, count: deleted });
    if (!handled) {
      animateRecordWipe();
      broadcastMutationFallback({ action: 'delete-all', endpoint: endpoint.delete, readEndpoint: endpoint.read, title, count: deleted });
    }
    progress.success(`${deleted} records deleted`);
    toast.success(`${deleted} records deleted`);
    reloadAfterUnhandledDelete(handled);
  } catch (error) {
    if (error.response?.status === 404) {
      try {
        await legacyDeleteEndpointRecords(endpoint, title, progress);
      } catch (legacyError) {
        progress.error(legacyError.response?.data?.error || legacyError.response?.data?.message || legacyError.message || 'Delete all failed');
        toast.error(legacyError.response?.data?.error || legacyError.response?.data?.message || legacyError.message || 'Delete all failed');
      }
      return;
    }
    progress.error(error.response?.data?.error || error.response?.data?.message || error.message || 'Delete all failed');
    toast.error(error.response?.data?.error || error.response?.data?.message || error.message || 'Delete all failed');
  }
};

const deleteSelectedEndpointRecords = async (endpoint, title, ids = []) => {
  const cleanIds = [...new Set((ids || []).filter(Boolean))];
  const progress = createOperationProgress(`Deleting selected ${title || 'records'}`);
  if (!endpoint?.delete) {
    progress.error('Delete API missing');
    toast.error('Is page ke liye delete API configured nahi hai');
    return false;
  }

  if (!cleanIds.length) {
    progress.error('No records selected');
    toast.error('Delete ke liye record select karein');
    return false;
  }

  try {
    progress.update(8, `${cleanIds.length} records selected`);
    const phrase = `DELETE ${cleanIds.length}`;
    const confirmation = window.prompt(`Selected ${cleanIds.length} ${title || 'records'} permanently delete karega. Confirm karne ke liye "${phrase}" type karein.`);
    if (confirmation !== phrase) {
      progress.error('Delete cancelled');
      return false;
    }

    let reason = '';
    if (endpoint.reasonRequired) {
      reason = window.prompt('Delete reason required hai. Reason enter karein:')?.trim() || '';
      if (!reason) {
        progress.error('Delete reason missing');
        toast.error('Delete reason required hai');
        return false;
      }
    }

    progress.update(14, 'Deleting selected records');
    try {
      const chunks = chunkArray(cleanIds, BULK_DELETE_CHUNK_SIZE);
      for (let index = 0; index < chunks.length; index += 1) {
        await api.post('/bulk-operations/delete', {
          endpoint: endpoint.delete,
          ids: chunks[index],
          filters: endpoint.params || {},
          reason
        });
        const deleted = Math.min(cleanIds.length, (index + 1) * BULK_DELETE_CHUNK_SIZE);
        progress.update(14 + ((index + 1) / chunks.length) * 80, `Deleted ${deleted} of ${cleanIds.length}`);
      }
    } catch (bulkError) {
      if (bulkError.response?.status !== 404) throw bulkError;
      for (let index = 0; index < cleanIds.length; index += 1) {
        await api.delete(`${endpoint.delete}/${cleanIds[index]}`, reason ? { data: { reason } } : undefined);
        progress.update(14 + ((index + 1) / cleanIds.length) * 80, `Deleted ${index + 1} of ${cleanIds.length}`);
      }
    }

    progress.update(98, 'Refreshing page data');
    const handled = notifyRecordsMutated({ action: 'delete-selected', endpoint: endpoint.delete, readEndpoint: endpoint.read, title, count: cleanIds.length, ids: cleanIds });
    if (!handled) {
      animateRecordWipe();
      broadcastMutationFallback({ action: 'delete-selected', endpoint: endpoint.delete, readEndpoint: endpoint.read, title, count: cleanIds.length, ids: cleanIds });
    }
    progress.success(`${cleanIds.length} selected records deleted`);
    toast.success(`${cleanIds.length} selected records deleted`);
    reloadAfterUnhandledDelete(handled);
    return true;
  } catch (error) {
    progress.error(error.response?.data?.error || error.response?.data?.message || error.message || 'Selected delete failed');
    toast.error(error.response?.data?.error || error.response?.data?.message || error.message || 'Selected delete failed');
    return false;
  }
};

const hasComponentInNode = (node, component) => {
  if (!node) return false;
  return Children.toArray(node).some((child) => {
    if (!isValidElement(child)) return false;
    if (child.type === component) return true;
    return hasComponentInNode(child.props?.children, component);
  });
};

const getNodePlainText = (node) => Children.toArray(node).map(child => {
  if (typeof child === 'string' || typeof child === 'number') return String(child);
  if (!isValidElement(child)) return '';
  return getNodePlainText(child.props?.children);
}).join(' ');

const getNativeActionText = (element) => {
  if (!isValidElement(element)) return { text: '', title: '' };
  return {
    text: getNodePlainText(element.props?.children).toLowerCase().replace(/\s+/g, ' ').trim(),
    title: String(element.props?.title || element.props?.['aria-label'] || '').toLowerCase().replace(/\s+/g, ' ').trim()
  };
};

const hasNativeHeaderAction = (node, action) => {
  if (!node) return false;
  return Children.toArray(node).some((child) => {
    if (!isValidElement(child)) return false;
    const type = typeof child.type === 'string' ? child.type : '';
    if (['button', 'a', 'label'].includes(type)) {
      const { text, title } = getNativeActionText(child);
      if (action === 'export' && (text === 'export' || text === 'export csv' || title.includes('export'))) return true;
      if (action === 'import' && (text === 'import' || text === 'import csv' || title.includes('import from csv'))) return true;
    }
    return hasNativeHeaderAction(child.props?.children, action);
  });
};

const isBlockedHeaderAction = (element) => {
  if (!isValidElement(element)) return false;
  const type = typeof element.type === 'string' ? element.type : '';
  const className = String(element.props?.className || '');
  if (type === 'div' && className.includes('w-px') && className.includes('h-4')) return true;
  if (!['button', 'a', 'label'].includes(type)) return false;
  const { text, title } = getNativeActionText(element);
  const haystack = `${title} ${text}`;
  return haystack.includes('print preview')
    || haystack.includes('download template')
    || text === 'template'
    || text === 'get template';
};

const cleanHeaderActions = (node) => {
  if (!node) return node;
  const cleaned = Children.toArray(node).map(child => {
    if (!isValidElement(child)) return child;
    if (isBlockedHeaderAction(child)) return null;
    if (!child.props?.children) return child;
    const children = cleanHeaderActions(child.props.children);
    if (!children) return null;
    return cloneElement(child, undefined, children);
  }).filter(Boolean);
  if (!cleaned.length) return null;
  return cleaned.length === 1 ? cleaned[0] : cleaned;
};

const flattenHeaderActions = (node) => {
  if (!node) return [];
  return Children.toArray(node).flatMap(child => {
    if (!isValidElement(child)) return child ? [child] : [];
    if (child.type === Fragment) return flattenHeaderActions(child.props?.children);
    return [child];
  }).filter(Boolean);
};

const getHeaderActionKind = (element) => {
  if (!isValidElement(element)) return 'other';
  if (element.type === ExportButton) return 'export';
  if (element.type === ImportButton) return 'import';

  const type = typeof element.type === 'string' ? element.type : '';
  const { text, title } = getNativeActionText(element);
  const className = String(element.props?.className || '').toLowerCase();
  const haystack = `${title} ${text} ${className}`.replace(/\s+/g, ' ');

  if (haystack.includes('delete selected') || haystack.includes('selected delete') || haystack.includes('btn-danger')) return 'delete';
  if (haystack.includes('refresh') || haystack.includes('reset feed') || haystack.includes('reload')) return 'refresh';
  if (haystack.includes('print')) return 'print';
  if (haystack.includes('export') || haystack.includes('download csv')) return 'export';
  if (haystack.includes('import') || haystack.includes('upload csv')) return 'import';
  if (haystack.includes('btn-primary')) return 'add';
  if (
    haystack.includes('add ')
    || haystack.startsWith('add')
    || haystack.includes('create ')
    || haystack.includes('raise ')
    || haystack.includes('register ')
    || haystack.includes('initialize ')
    || haystack.includes('establish ')
    || haystack.includes('new ')
    || haystack.includes(' log ')
  ) return 'add';
  return 'other';
};

const normalizeHeaderAction = (element) => {
  if (!isValidElement(element)) return element;
  const type = typeof element.type === 'string' ? element.type : '';
  if (!['button', 'a', 'label'].includes(type)) return element;
  const kind = getHeaderActionKind(element);
  const className = [
    element.props?.className,
    'header-action',
    `header-action-${kind}`
  ].filter(Boolean).join(' ');
  return cloneElement(element, { className });
};

const orderHeaderActions = (node) => {
  const order = { delete: 0, import: 10, export: 20, print: 25, refresh: 30, add: 40, other: 50 };
  return flattenHeaderActions(node)
    .map((child, index) => ({ child: normalizeHeaderAction(child), kind: getHeaderActionKind(child), index }))
    .sort((left, right) => (order[left.kind] - order[right.kind]) || (left.index - right.index))
    .map(item => item.child);
};

const csvEscape = (value) => {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const downloadCsvFile = (filename, rows) => {
  const csv = rows.map(row => row.map(csvEscape).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

const exportVisibleTable = (title) => {
  const scope = document.querySelector('.record-page-shell') || document.querySelector('main') || document.body;
  const table = scope?.querySelector('table');
  if (!table) {
    toast.error('Is page par export ke liye table data nahi mila');
    return false;
  }

  const headers = Array.from(table.querySelectorAll('thead th'))
    .map(cell => cell.innerText.trim())
    .filter(Boolean);
  const rows = Array.from(table.querySelectorAll('tbody tr'))
    .map(row => Array.from(row.querySelectorAll('td')).map(cell => cell.innerText.trim()).filter(Boolean))
    .filter(row => row.length && !row.join(' ').toLowerCase().includes('no operational data found'));

  if (!rows.length) {
    toast.error('Export ke liye records nahi mile');
    return false;
  }

  const safeTitle = String(title || 'page_export').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'page_export';
  downloadCsvFile(`${safeTitle}_${new Date().toISOString().slice(0, 10)}.csv`, [headers.length ? headers : rows[0].map((_, index) => `Column ${index + 1}`), ...rows]);
  toast.success('Page records exported');
  return true;
};

const htmlEscape = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

const getVisibleTableData = () => {
  const scope = document.querySelector('.record-page-shell') || document.querySelector('main') || document.body;
  const table = scope?.querySelector('table');
  if (!table) return null;

  const headers = Array.from(table.querySelectorAll('thead th'))
    .map(cell => cell.innerText.trim())
    .filter(text => text && !/^actions?$/i.test(text));
  const rows = Array.from(table.querySelectorAll('tbody tr[data-record-id], tbody tr'))
    .map(row => Array.from(row.querySelectorAll('td'))
      .map(cell => cell.innerText.trim())
      .filter((text, index, cells) => text && index < cells.length - 1))
    .filter(row => row.length && !row.join(' ').toLowerCase().includes('no operational data found'));

  return { headers, rows };
};

export const printHtmlDocument = ({ title = 'Print Preview', subtitle = '', bodyHtml = '' } = {}) => {
  const printWindow = window.open('', '_blank', 'width=980,height=1200');
  if (!printWindow) {
    toast.error('Print preview window open nahi ho paayi');
    return false;
  }

  printWindow.document.write(`<!doctype html>
    <html>
      <head>
        <title>${htmlEscape(title)}</title>
        <style>
          *{box-sizing:border-box}
          body{margin:0;background:#eef2f7;color:#0f172a;font-family:Arial,Helvetica,sans-serif}
          .toolbar{position:sticky;top:0;z-index:10;display:flex;justify-content:flex-end;gap:10px;padding:12px 18px;background:#111827;border-bottom:1px solid #334155}
          .toolbar button{border:0;border-radius:8px;padding:10px 16px;font-size:12px;font-weight:800;text-transform:uppercase;cursor:pointer}
          .print-btn{background:#2563eb;color:#fff}
          .close-btn{background:#e5e7eb;color:#111827}
          .sheet{width:210mm;min-height:297mm;margin:18px auto;background:#fff;padding:12mm;box-shadow:0 18px 55px rgba(15,23,42,.18)}
          .company{border:2px solid #111827;text-align:center;padding:8px 10px;margin-bottom:10px}
          .company h1{margin:0;font-size:22px;letter-spacing:.04em}
          .company p{margin:3px 0 0;font-size:11px;font-weight:700;text-transform:uppercase}
          .doc-title{display:flex;justify-content:space-between;gap:12px;border:1px solid #111827;padding:7px 9px;margin-bottom:10px;font-size:11px;font-weight:800;text-transform:uppercase}
          table{width:100%;border-collapse:collapse;font-size:10.5px}
          th,td{border:1px solid #111827;padding:6px 7px;text-align:left;vertical-align:top}
          th{background:#e5e7eb;font-size:10px;text-transform:uppercase}
          .status-pill{display:inline-block;border:1px solid #334155;border-radius:999px;padding:3px 8px;font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:.04em}
          .status-approved{border-color:#047857;background:#ecfdf5;color:#047857}
          .status-rejected{border-color:#be123c;background:#fff1f2;color:#be123c}
          .status-pending{border-color:#b45309;background:#fffbeb;color:#b45309}
          .meta-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:10px 0}
          .meta{border:1px solid #111827;padding:6px 7px;font-size:10px}
          .meta b{display:block;color:#475569;font-size:9px;text-transform:uppercase}
          .meta span{display:block;margin-top:3px;font-weight:800;text-transform:uppercase}
          .total-row td{font-weight:900;background:#f8fafc}
          @media print{
            @page{size:A4;margin:10mm}
            body{background:#fff;print-color-adjust:exact;-webkit-print-color-adjust:exact}
            .toolbar{display:none}
            .sheet{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}
          }
        </style>
      </head>
      <body>
        <div class="toolbar">
          <button class="close-btn" onclick="window.close()">Close</button>
          <button class="print-btn" onclick="window.print()">Print</button>
        </div>
        <main class="sheet">
          <header class="company">
            <h1>NU-CORK PRODUCTS (P) LTD.</h1>
            <p>Manufacturing ERP Document Preview</p>
          </header>
          <section class="doc-title">
            <span>${htmlEscape(title)}</span>
            <span>${htmlEscape(subtitle || new Date().toLocaleDateString('en-IN'))}</span>
          </section>
          ${bodyHtml}
        </main>
      </body>
    </html>`);
  printWindow.document.close();
  return true;
};

const printVisibleTable = (title) => {
  const data = getVisibleTableData();
  if (!data?.rows?.length) {
    toast.error('Print ke liye records nahi mile');
    return false;
  }

  const headers = data.headers.length ? data.headers : data.rows[0].map((_, index) => `Column ${index + 1}`);
  const statusColumnIndexes = headers
    .map((header, index) => (/status|state/i.test(header) ? index : -1))
    .filter(index => index >= 0);
  const getStatusClass = (value) => {
    const normalized = String(value || '').trim().toUpperCase();
    if (['APPROVED', 'ACTIVE', 'PASS', 'VERIFIED'].includes(normalized)) return ' status-approved';
    if (['REJECTED', 'DECLINED', 'FAIL', 'INACTIVE'].includes(normalized)) return ' status-rejected';
    if (['PENDING', 'OPEN'].includes(normalized)) return ' status-pending';
    return '';
  };
  const tableHtml = `<table><thead><tr>${headers.map(header => `<th>${htmlEscape(header)}</th>`).join('')}</tr></thead><tbody>${data.rows.map(row => `<tr>${row.map((cell, index) => {
    const statusClass = statusColumnIndexes.includes(index) ? getStatusClass(cell) : '';
    return `<td>${statusClass ? `<span class="status-pill${statusClass}">${htmlEscape(cell)}</span>` : htmlEscape(cell)}</td>`;
  }).join('')}</tr>`).join('')}</tbody></table>`;
  return printHtmlDocument({
    title,
    subtitle: `Total Records: ${data.rows.length}`,
    bodyHtml: tableHtml
  });
};

function SelectableDeleteModal({ open, onClose, endpoint, title, canDeleteMulti = true }) {
  const [records, setRecords] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const loadRecords = async () => {
      setLoading(true);
      setSelectedIds(new Set());
      try {
        const response = await api.get(endpoint.read, getEndpointRequestConfig(endpoint, { page: 1, pageSize: SELECT_DELETE_PAGE_SIZE }));
        if (!cancelled) setRecords(getRowsFromResponse(response.data).filter(record => record?.id));
      } catch (error) {
        if (!cancelled) toast.error(error.response?.data?.message || 'Records load nahi hue');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadRecords();
    return () => { cancelled = true; };
  }, [open, endpoint]);

  const filteredRecords = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return records;
    return records.filter(record => getRecordSearchText(record).includes(term));
  }, [records, search]);

  const selectedCount = selectedIds.size;
  const visibleIds = filteredRecords.map(record => record.id);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every(id => selectedIds.has(id));

  const toggleRecord = (id) => {
    setSelectedIds(previous => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleVisible = () => {
    setSelectedIds(previous => {
      const next = new Set(previous);
      if (allVisibleSelected) visibleIds.forEach(id => next.delete(id));
      else visibleIds.forEach(id => next.add(id));
      return next;
    });
  };

  const handleDeleteSelected = async () => {
    if (!selectedCount) {
      toast.error('Pehle record select karein');
      return;
    }
    if (selectedCount > 1 && !canDeleteMulti) {
      toast.error('Multiple delete permission nahi hai');
      return;
    }
    setDeleting(true);
    const deleted = await deleteSelectedEndpointRecords(endpoint, title, [...selectedIds]);
    setDeleting(false);
    if (deleted) {
      setRecords(previous => previous.filter(record => !selectedIds.has(record.id)));
      setSelectedIds(new Set());
      onClose?.();
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Delete Records - ${title || 'Records'}`} size="lg">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative min-w-0 flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search records..."
              className="h-11 w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-4 text-sm font-bold text-slate-800 outline-none transition focus:border-blue-400 dark:border-white/10 dark:bg-slate-950/40 dark:text-white"
            />
          </div>
          <button type="button" onClick={toggleVisible} disabled={!visibleIds.length || loading} className="btn-secondary h-11 px-4 disabled:cursor-not-allowed disabled:opacity-50">
            {allVisibleSelected ? 'Clear Visible' : 'Select Visible'}
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 dark:border-white/10 dark:bg-slate-950/30">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/10">
            <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              {selectedCount} selected
            </p>
            <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              {filteredRecords.length} shown
            </p>
          </div>

          <div className="custom-scrollbar max-h-[48vh] overflow-y-auto p-2">
            {loading ? (
              <Spinner size="sm" />
            ) : filteredRecords.length ? (
              <div className="space-y-2">
                {filteredRecords.map(record => {
                  const checked = selectedIds.has(record.id);
                  return (
                    <button
                      key={record.id}
                      type="button"
                      onClick={() => toggleRecord(record.id)}
                      className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left transition ${checked ? 'border-cyan-300 bg-cyan-50/80 shadow-sm dark:border-cyan-300/40 dark:bg-cyan-400/10' : 'border-slate-200 bg-white hover:border-blue-300 dark:border-white/10 dark:bg-white/5 dark:hover:border-cyan-300/30'}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRecord(record.id)}
                        onClick={(event) => event.stopPropagation()}
                        className="h-4 w-4 shrink-0 rounded border-slate-300 accent-cyan-500"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-black text-slate-900 dark:text-white">{getRecordPrimaryText(record)}</p>
                        <p className="mt-0.5 truncate text-[11px] font-bold text-slate-500 dark:text-slate-400">{getRecordSecondaryText(record) || record.id}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <Empty message="No records found" />
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-slate-200 pt-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
            Ek record ya multiple records select karke delete kar sakte hain. Large pages me pehle {SELECT_DELETE_PAGE_SIZE} records load hote hain.
          </p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn-secondary h-11 px-4">Cancel</button>
            <button
              type="button"
              onClick={handleDeleteSelected}
              disabled={!selectedCount || deleting || (selectedCount > 1 && !canDeleteMulti)}
              className="btn-secondary h-11 border-rose-200 bg-rose-50 px-4 text-rose-600 hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-400/20 dark:bg-rose-500/10"
            >
              <Trash2 size={14} />
              <span>{deleting ? 'Deleting...' : `Delete Selected (${selectedCount})`}</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function AutoCsvTools({ actions, title }) {
  const location = useLocation();
  const permissionModule = getRoutePermissionModule(location.pathname);
  const templateFile = getRouteCsvTemplate(location.pathname);
  const endpoint = getRouteCsvEndpoint(location.pathname);
  const { canImport, canExport } = usePermissions(permissionModule);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const hasImport = hasComponentInNode(actions, ImportButton) || hasNativeHeaderAction(actions, 'import');
  const hasExport = hasComponentInNode(actions, ExportButton) || hasNativeHeaderAction(actions, 'export');
  const showGenericImport = templateFile && endpoint?.write && !hasImport && (!permissionModule || canImport);
  const showQuickExport = templateFile && !hasExport && (!permissionModule || canExport);

  if (!showGenericImport && !showQuickExport) return null;

  const handleImportFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setImporting(true);
      await importEndpointRecords(file, endpoint, title);
    } catch (error) {
      toast.error(error.message || 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleExport = async () => {
    try {
      setExporting(true);
      await exportEndpointRecords(endpoint, title);
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      {showGenericImport && (
        <label className={`header-action header-action-import btn-secondary h-10 shrink-0 cursor-pointer px-3 text-[11px] ${importing ? 'opacity-70 pointer-events-none' : ''}`} title="Import CSV file">
          <Upload size={14} />
          <span>{importing ? 'Importing...' : 'Import CSV'}</span>
          <input type="file" accept=".csv,text/csv" onChange={handleImportFile} className="hidden" disabled={importing} />
        </label>
      )}
      {showQuickExport && (
        <button type="button" onClick={handleExport} disabled={exporting} className="header-action header-action-export btn-secondary h-10 shrink-0 px-3 text-[11px] disabled:cursor-not-allowed disabled:opacity-60">
          <Download size={14} />
          <span>{exporting ? 'Exporting...' : 'Export'}</span>
        </button>
      )}
    </>
  );
}

function AutoTableDeleteSelection({ title }) {
  const location = useLocation();
  const permissionModule = getRoutePermissionModule(location.pathname);
  const endpoint = getExactRouteDeleteEndpoint(location.pathname);
  const { canDeleteMulti } = usePermissions(permissionModule);
  const [selectedIds, setSelectedIds] = useState([]);
  const selectedRef = useRef(new Set());

  const enabled = Boolean(endpoint?.delete && (!permissionModule || canDeleteMulti));

  const syncDomSelection = () => {
    if (typeof document === 'undefined') return;
    const selected = selectedRef.current;
    document.querySelectorAll('.nexus-auto-row-select').forEach(input => {
      const id = input.getAttribute('data-record-id');
      input.checked = Boolean(id && selected.has(id));
    });
    document.querySelectorAll('.nexus-auto-select-all').forEach(input => {
      const table = input.closest('table');
      const rowInputs = Array.from(table?.querySelectorAll('.nexus-auto-row-select') || []);
      const checkedCount = rowInputs.filter(item => item.checked).length;
      input.checked = rowInputs.length > 0 && checkedCount === rowInputs.length;
      input.indeterminate = checkedCount > 0 && checkedCount < rowInputs.length;
    });
  };

  useEffect(() => {
    selectedRef.current = new Set(selectedIds);
    syncDomSelection();
  }, [selectedIds]);

  useEffect(() => {
    selectedRef.current = new Set();
    setSelectedIds([]);
  }, [location.pathname]);

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return undefined;

    const enhanceTables = () => {
      const tables = Array.from(document.querySelectorAll('.record-table-card table'));
      tables.forEach(table => {
        const dataRows = Array.from(table.querySelectorAll('tbody tr[data-record-id]'))
          .filter(row => row.querySelectorAll(':scope > td').length > 0);
        if (!dataRows.length) return;

        const headRow = table.querySelector('thead tr');
        if (!headRow) return;
        const firstHeadCell = headRow.querySelector(':scope > th');
        const firstBodyCell = dataRows[0]?.querySelector(':scope > td');
        const hasManualHeadSelection = Boolean(
          firstHeadCell?.querySelector('input[type="checkbox"]') &&
          !firstHeadCell.classList.contains('nexus-auto-select-cell')
        );
        const hasManualBodySelection = Boolean(
          firstBodyCell?.querySelector('input[type="checkbox"]') &&
          !firstBodyCell.classList.contains('nexus-auto-select-cell')
        );
        if (hasManualHeadSelection || hasManualBodySelection) return;

        if (!headRow.querySelector(':scope > th.nexus-auto-select-cell')) {
          const th = document.createElement('th');
          th.className = 'nexus-auto-select-cell px-6 py-3 w-10';
          th.innerHTML = '<input type="checkbox" class="nexus-auto-select-all accent-indigo-600 w-4 h-4" title="Select visible records" />';
          headRow.insertBefore(th, headRow.firstChild);
        }

        dataRows.forEach(row => {
          if (row.querySelector(':scope > td.nexus-auto-select-cell')) return;
          const id = row.getAttribute('data-record-id');
          if (!id) return;
          const td = document.createElement('td');
          td.className = 'nexus-auto-select-cell px-6 py-4';
          td.innerHTML = `<input type="checkbox" class="nexus-auto-row-select accent-indigo-600 w-4 h-4" data-record-id="${id.replace(/"/g, '&quot;')}" title="Select record" />`;
          row.insertBefore(td, row.firstChild);
        });
      });
      syncDomSelection();
    };

    const handleChange = (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) return;
      if (target.classList.contains('nexus-auto-row-select')) {
        const id = target.getAttribute('data-record-id');
        if (!id) return;
        setSelectedIds(previous => {
          const next = new Set(previous);
          if (target.checked) next.add(id);
          else next.delete(id);
          return [...next];
        });
      }
      if (target.classList.contains('nexus-auto-select-all')) {
        const table = target.closest('table');
        const ids = Array.from(table?.querySelectorAll('.nexus-auto-row-select') || [])
          .map(input => input.getAttribute('data-record-id'))
          .filter(Boolean);
        setSelectedIds(previous => {
          const next = new Set(previous);
          ids.forEach(id => {
            if (target.checked) next.add(id);
            else next.delete(id);
          });
          return [...next];
        });
      }
    };

    enhanceTables();
    const observer = new MutationObserver(enhanceTables);
    observer.observe(document.querySelector('main') || document.body, { childList: true, subtree: true });
    document.addEventListener('change', handleChange);

    return () => {
      observer.disconnect();
      document.removeEventListener('change', handleChange);
    };
  }, [enabled, location.pathname]);

  const handleDeleteSelected = async () => {
    const ids = [...selectedRef.current];
    if (!ids.length) {
      toast.error('Delete ke liye record select karein');
      return;
    }
    const deleted = await deleteSelectedEndpointRecords(endpoint, title, ids);
    if (deleted) {
      selectedRef.current = new Set();
      setSelectedIds([]);
    }
  };

  if (!enabled || !selectedIds.length) return null;

  return (
    <button
      type="button"
      onClick={handleDeleteSelected}
      className="header-action header-action-delete btn-danger h-[42px] shrink-0 px-4"
    >
      <Trash2 size={14} />
      <span>Delete Selected ({selectedIds.length})</span>
    </button>
  );
}

function AutoRefreshAction({ title }) {
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = () => {
    setRefreshing(true);
    const detail = {
      action: 'refresh',
      endpoint: window.location.pathname,
      title,
      at: new Date().toISOString()
    };
    window.dispatchEvent(new CustomEvent(RECORDS_MUTATED_EVENT, { detail }));
    window.dispatchEvent(new CustomEvent('nexuserp:mutation', { detail }));
    toast.success('Records refresh requested');
    window.setTimeout(() => setRefreshing(false), 650);
  };

  return (
    <button
      type="button"
      onClick={handleRefresh}
      className="header-action header-action-refresh btn-secondary h-10 shrink-0 px-3 text-[11px]"
      title="Refresh records"
    >
      <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
      <span>Refresh</span>
    </button>
  );
}

function AutoPrintAction({ title }) {
  return (
    <button
      type="button"
      onClick={() => printVisibleTable(title)}
      className="header-action header-action-print btn-secondary h-10 shrink-0 px-3 text-[11px]"
      title="Print visible records"
    >
      <Printer size={14} />
      <span>Print</span>
    </button>
  );
}

function hasExistingSummaryCards(headerElement) {
  if (!headerElement) return false;
  let sibling = headerElement.nextElementSibling;
  let checked = 0;
  while (sibling && checked < 4) {
    checked += 1;
    if (sibling.classList?.contains('record-auto-stats-grid')) return true;
    const text = String(sibling.innerText || '').toLowerCase();
    const directBlocks = sibling.querySelectorAll(':scope > .card, :scope > div, :scope > button');
    const hasSummaryWords =
      text.includes('all records') ||
      text.includes('pending') ||
      text.includes('approved') ||
      text.includes('rejected') ||
      text.includes('active') ||
      text.includes('inactive') ||
      text.includes('total') ||
      text.includes('records') ||
      text.includes('updates') ||
      text.includes('material ingredients') ||
      text.includes('product verticals');
    const isLikelySummary =
      (sibling.classList?.contains('card') || sibling.classList?.contains('grid') || sibling.className?.includes?.('grid')) &&
      directBlocks.length >= 2 &&
      hasSummaryWords &&
      !sibling.querySelector('table') &&
      !sibling.querySelector('input') &&
      !sibling.querySelector('textarea');
    if (isLikelySummary) return true;
    sibling = sibling.nextElementSibling;
  }
  return false;
}

const AUTO_STAT_TONES = ['blue', 'cyan', 'emerald', 'amber'];

const getValueByPath = (row, path) => path.split('.').reduce((value, key) => value?.[key], row);

const getDistinctCount = (rows, paths) => {
  const values = new Set();
  rows.forEach(row => {
    paths.forEach(path => {
      const value = getValueByPath(row, path);
      if (value !== undefined && value !== null && String(value).trim()) values.add(String(value).trim());
    });
  });
  return values.size;
};

const getRowStatus = (row) => {
  const rawStatus = row.status || row.authorityState || row.approvalStatus || (row.isActive === false ? 'INACTIVE' : 'ACTIVE');
  return String(rawStatus || 'ACTIVE').toUpperCase().replace(/_/g, ' ');
};

const buildAutoStatCards = (rows) => {
  const total = rows.length;
  const cards = [{ label: 'Total Records', value: total, tone: 'blue' }];
  const hasBooleanActive = rows.some(row => typeof row.isActive === 'boolean');

  if (hasBooleanActive) {
    const active = rows.filter(row => row.isActive !== false).length;
    cards.push({ label: 'Active', value: active, tone: 'emerald' });
    cards.push({ label: 'Inactive', value: Math.max(total - active, 0), tone: 'amber' });
  }

  const statusCounts = rows.reduce((acc, row) => {
    const status = getRowStatus(row);
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {});

  Object.entries(statusCounts)
    .filter(([label]) => !(hasBooleanActive && ['ACTIVE', 'INACTIVE'].includes(label)))
    .sort((a, b) => b[1] - a[1])
    .forEach(([label, value]) => {
      if (cards.length < 4) cards.push({ label, value, tone: label.includes('APPROVED') || label.includes('ACTIVE') ? 'emerald' : label.includes('PENDING') ? 'amber' : 'cyan' });
    });

  const departmentCount = getDistinctCount(rows, ['department', 'department.name', 'departmentName', 'originatorPortfolio']);
  const typeCount = getDistinctCount(rows, ['employeeType', 'itemType', 'type', 'category', 'category.name', 'modality']);
  const itemCount = getDistinctCount(rows, ['itemId', 'item.id', 'itemCode', 'code', 'sku', 'reference']);

  [
    { label: 'Departments', value: departmentCount, tone: 'cyan' },
    { label: 'Types', value: typeCount, tone: 'cyan' },
    { label: 'Unique Items', value: itemCount, tone: 'amber' }
  ].forEach(card => {
    if (cards.length < 4 && card.value) cards.push(card);
  });

  while (cards.length < 4) {
    const fallback = [
      { label: 'Visible Rows', value: total, tone: 'cyan' },
      { label: 'Live Records', value: total, tone: 'emerald' },
      { label: 'Current Page', value: 1, tone: 'amber' }
    ][cards.length - 1] || { label: 'Records', value: total, tone: 'cyan' };
    cards.push(fallback);
  }

  return cards.slice(0, 4).map((card, index) => ({ ...card, tone: card.tone || AUTO_STAT_TONES[index] }));
};

function AutoRecordStats({ headerRef, title }) {
  const location = useLocation();
  const endpoint = getRouteCsvEndpoint(location.pathname) || getRouteDeleteEndpoint(location.pathname);
  const [visible, setVisible] = useState(false);
  const [cards, setCards] = useState([]);

  useEffect(() => {
    if (!endpoint?.read) return undefined;
    let cancelled = false;
    const refresh = async () => {
      window.setTimeout(async () => {
        if (cancelled || hasExistingSummaryCards(headerRef.current)) {
          if (!cancelled) setVisible(false);
          return;
        }
        try {
          const response = await api.get(endpoint.read, getEndpointRequestConfig(endpoint, { page: 1, pageSize: 1000 }));
          const rows = getRowsFromResponse(response.data);
          if (cancelled || !rows.length) return;
          setCards(buildAutoStatCards(rows));
          setVisible(true);
        } catch {
          if (!cancelled) setVisible(false);
        }
      }, 0);
    };

    refresh();
    window.addEventListener(RECORDS_MUTATED_EVENT, refresh);
    window.addEventListener('nexuserp:mutation', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(RECORDS_MUTATED_EVENT, refresh);
      window.removeEventListener('nexuserp:mutation', refresh);
    };
  }, [endpoint?.read, location.pathname, headerRef]);

  if (!visible || !cards.length) return null;

  return (
    <div className="record-auto-stats-grid grid gap-2">
      {cards.map(card => (
        <div key={`${title}-${card.label}`} data-tone={card.tone} className="record-auto-stat-card card min-h-[54px] rounded-xl px-4 py-2.5">
          <div className="flex h-full items-center justify-between gap-3">
            <span className="min-w-0 truncate text-[10px] font-black uppercase tracking-widest">{card.label}</span>
            <span className="text-lg font-black text-slate-950 dark:text-white">{card.value}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

// Simple Modal
export function Modal({ open, onClose, title, children, size = 'md', autoFocusFirst = false }) {
  const modalRef = useRef(null);

  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      if (!autoFocusFirst) {
        modalRef.current?.focus({ preventScroll: true });
        return;
      }
      const focusable = getFocusableElements();
      if (focusable.length && !modalRef.current?.contains(document.activeElement)) {
        const preferred = focusable.find((el) => ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName));
        (preferred || focusable[0]).focus();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, autoFocusFirst]);

  if (!open) return null;

  const widths = { sm:'max-w-md', md:'max-w-2xl', lg:'max-w-4xl', xl:'max-w-[min(1100px,96vw)]', '2xl':'max-w-[min(1280px,96vw)]', full:'max-w-[min(1480px,98vw)]' };
  const isFull = size === 'full';
  const framePadding = isFull
    ? 'px-2 py-2 sm:px-3 sm:py-3 lg:px-4 lg:py-4'
    : 'px-3 pb-6 pt-0 sm:px-5 sm:pb-8 sm:pt-0 lg:px-8 lg:pb-10 lg:pt-0';
  const frameHeight = isFull
    ? 'max-h-[calc(100vh-1rem)] sm:max-h-[calc(100vh-1.5rem)] lg:max-h-[calc(100vh-2rem)]'
    : 'max-h-[calc(100vh-2rem)] sm:max-h-[calc(100vh-3rem)] lg:max-h-[calc(100vh-4rem)]';
  const bodyClass = isFull
    ? 'custom-scrollbar min-h-0 max-h-[calc(100vh-5.5rem)] overflow-y-auto px-3 pb-4 pt-4 sm:max-h-[calc(100vh-6rem)] sm:px-5 sm:pb-5 sm:pt-5 lg:max-h-[calc(100vh-6.5rem)]'
    : 'custom-scrollbar min-h-0 max-h-[calc(100vh-8rem)] overflow-y-auto px-4 pb-7 pt-6 sm:max-h-[calc(100vh-9rem)] sm:px-6 sm:pb-9 sm:pt-8 lg:max-h-[calc(100vh-10rem)]';

  const getFocusableElements = () => {
    if (!modalRef.current) return [];
    const selector = [
      'a[href]',
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])'
    ].join(',');
    return Array.from(modalRef.current.querySelectorAll(selector)).filter((el) => {
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
    });
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      onClose?.();
      return;
    }

    if (event.key !== 'Tab') return;

    const focusable = getFocusableElements();
    if (!focusable.length) {
      event.preventDefault();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (!modalRef.current?.contains(active)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div className={`fixed inset-0 z-[999] flex items-center justify-center overflow-y-auto ${framePadding}`} style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
      <div 
        onClick={onClose}
          className="fixed inset-0 z-[999] bg-slate-950/50 backdrop-blur-sm dark:bg-slate-950/80"
      />
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        className={`relative flex w-full ${widths[size]} ${frameHeight} flex-col overflow-hidden rounded-[24px] border border-slate-200/80 bg-white/95 shadow-[0_32px_120px_rgba(0,0,0,0.35)] backdrop-blur-2xl dark:border-white/10 dark:bg-[#141922]/95`}
      >
        <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-white/10 sm:px-6 sm:py-4 shrink-0">
          <h2 className="text-sm font-black uppercase tracking-[0.16em] text-slate-900 dark:text-white">{title}</h2>
          <button onClick={onClose} className="rounded-2xl border border-transparent p-2 text-slate-400 transition-colors hover:border-slate-200 hover:bg-slate-100 hover:text-slate-900 dark:hover:border-white/10 dark:hover:bg-white/10 dark:hover:text-white">
            <X size={18} />
          </button>
        </div>
        <div className={bodyClass}>
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}

// Simple Status Badge
export function Badge({ status, variant, children }) {
  const map = {
    PENDING:   'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20',
    APPROVED:  'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20',
    REJECTED:  'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20',
    DECLINED:  'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20',
    IN:        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20',
    OUT:       'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20',
    RETURNED:  'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/20',
    ACTIVE:    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20',
    INACTIVE:  'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20',
    IN_PROGRESS: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20',
    COMPLETED: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/20',
    FAILED:    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20',
    OPEN:      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20',
    CLOSED:    'bg-gray-50 text-gray-700 border-gray-200 dark:bg-gray-500/10 dark:text-gray-500 dark:border-gray-500/20',
    PRESENT:   'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20',
    ABSENT:    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20',
    HALF_DAY:  'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20',
    LATE:      'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/10 dark:text-orange-400 dark:border-orange-500/20',
    LEAVE:     'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/20',
    WEEKOFF:   'bg-gray-100 text-gray-700 border-gray-300 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700',
    HOLIDAY:   'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/10 dark:text-purple-400 dark:border-purple-500/20',
  }

  const variantMap = {
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20',
    blue: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20',
    cyan: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-300 dark:border-cyan-500/20',
    purple: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/10 dark:text-purple-400 dark:border-purple-500/20',
    violet: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-500/20',
    amber: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/20',
    rose: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20',
  }
  
  const label = children || (status ? status.replace('_', ' ') : 'UNKNOWN');
  const style = variant ? (variantMap[variant] || map.PENDING) : (map[status] || map.PENDING);

  return (
    <span className={`rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider shadow-sm ${style}`}>
      {label}
    </span>
  );
}

// Simple Spinner
export function Spinner({ size = 'md' }) {
  const s = { sm:'w-5 h-5 border-2', md:'w-10 h-10 border-2', lg:'w-16 h-16 border-4' }
  return (
    <div className="flex justify-center items-center p-12">
      <div className={`${s[size]} animate-spin rounded-full border-blue-600/10 border-t-blue-600 dark:border-cyan-300/10 dark:border-t-cyan-300`} />
    </div>
  );
}

function PageHeaderClock() {
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-')
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map(value => String(value).padStart(2, '0'))
    .join(':')

  return (
    <div className="flex h-[42px] shrink-0 items-center gap-3 rounded-2xl border border-slate-200/80 bg-white/80 px-3 text-xs font-black text-slate-700 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-white/5 dark:text-white">
      <span className="flex items-center gap-2 whitespace-nowrap">
        <CalendarDays size={14} className="text-indigo-500" />
        {date}
      </span>
      <span className="h-5 w-px bg-slate-200 dark:bg-white/10" />
      <span className="flex items-center gap-2 whitespace-nowrap tabular-nums">
        <Clock size={14} className="text-blue-500" />
        {time}
      </span>
    </div>
  )
}

// Simple Page Header
export function PageHeader({ title, subtitle, icon, actions, showClock = false, compact = true, hideAutoStats = false }) {
  const location = useLocation();
  const hasAutoCsvTools = Boolean(getRouteCsvTemplate(location.pathname));
  const cleanedActions = cleanHeaderActions(actions);
  const orderedActions = orderHeaderActions(cleanedActions);
  const leadingActions = orderedActions.filter(action => getHeaderActionKind(action) !== 'add');
  const addActions = orderedActions.filter(action => getHeaderActionKind(action) === 'add');
  const hasAutoDeleteSelection = Boolean(getExactRouteDeleteEndpoint(location.pathname));
  const headerRef = useRef(null);
  const hasRecordEndpoint = Boolean(getRouteCsvEndpoint(location.pathname)?.read || getRouteDeleteEndpoint(location.pathname)?.read);

  return (
    <>
      <div ref={headerRef} className={`${compact ? 'mb-2 gap-3 pb-3' : 'mb-6 gap-5 pb-6'} flex flex-col justify-between border-b border-slate-200/80 dark:border-white/10 xl:flex-row xl:items-center`}>
        <div className={`${compact ? 'gap-3' : 'gap-4'} flex min-w-0 flex-1 items-center`}>
          {icon && (
            <div className={`${compact ? 'h-11 w-11 rounded-xl' : 'h-14 w-14 rounded-2xl'} flex shrink-0 items-center justify-center border border-slate-200/80 bg-white/80 text-blue-600 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-white/5 dark:text-violet-200`}>
               {icon}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className={`${compact ? 'text-xl' : 'text-2xl'} font-black tracking-tight text-slate-950 dark:text-white`}>{title}</h1>
            {subtitle && (
              <PretextText
                as="p"
                text={subtitle}
                className={`${compact ? 'mt-0.5' : 'mt-1'} max-w-2xl text-xs font-semibold text-slate-500 dark:text-slate-400`}
                fontSize={12}
                fontWeight={500}
                lineHeight={compact ? 16 : 18}
                wrapBelowWidth={360}
              />
            )}
          </div>
        </div>
        {(showClock || cleanedActions || hasAutoCsvTools || hasAutoDeleteSelection || hasRecordEndpoint) && (
          <div className={`${compact ? 'gap-2' : 'gap-3'} flex w-full min-w-0 flex-wrap items-center justify-start xl:w-auto xl:flex-nowrap xl:justify-end`}>
            {showClock && <PageHeaderClock />}
            {hasAutoDeleteSelection && <AutoTableDeleteSelection title={title} />}
            {(orderedActions.length > 0 || hasAutoCsvTools || hasRecordEndpoint) && (
              <div className={`page-header-actions ${compact ? 'gap-2' : 'gap-3'} flex min-w-0 flex-wrap items-center [&>*]:max-w-full [&>*]:shrink-0 xl:flex-nowrap`}>
                {leadingActions}
                {hasAutoCsvTools && <AutoCsvTools actions={actions} title={title} />}
                {hasRecordEndpoint && <AutoPrintAction title={title} />}
                {hasRecordEndpoint && <AutoRefreshAction title={title} />}
                {addActions}
              </div>
            )}
          </div>
        )}
      </div>
      {!hideAutoStats && hasRecordEndpoint && <AutoRecordStats headerRef={headerRef} title={title} />}
    </>
  );
}

// Simple Stats Card
export function StatCard({ label, value, color = 'blue', icon }) {
  const colors = {
    blue:   'text-blue-600',
    green:  'text-emerald-600',
    emerald:'text-emerald-600',
    orange: 'text-orange-600',
    amber:  'text-amber-600',
    rose:   'text-rose-600',
    purple: 'text-violet-600',
    indigo: 'text-indigo-600',
  }
  
  return (
    <div className="card flex items-start justify-between p-6">
      <div>
        <p className="mb-2 text-[10px] font-black uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">{label}</p>
        <h3 className="text-3xl font-black tracking-tight text-slate-950 dark:text-white">{value ?? '0'}</h3>
      </div>
      <div className={`rounded-2xl border border-slate-200/80 bg-white/80 p-3 shadow-sm dark:border-white/10 dark:bg-white/5 ${colors[color]}`}>
        {icon}
      </div>
    </div>
  );
}

const readSortValue = (row, key) => {
  if (typeof key === 'function') return key(row);
  return String(key || '').split('.').reduce((value, part) => value?.[part], row);
};

const normalizeSortValue = (value) => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  const text = String(value).trim();
  const numeric = Number(text.replace(/,/g, ''));
  if (text !== '' && !Number.isNaN(numeric) && /^-?\d+(\.\d+)?$/.test(text.replace(/,/g, ''))) return numeric;
  const time = Date.parse(text);
  if (!Number.isNaN(time) && /\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}\s+[a-z]{3,}/i.test(text)) return time;
  return text.toLowerCase();
};

export function useTableSort(records = [], initialSort = null) {
  const [sortConfig, setSortConfig] = useState(initialSort);

  const requestSort = (key) => {
    setSortConfig(previous => {
      if (previous?.key === key) {
        return { key, direction: previous.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: 'asc' };
    });
  };

  const sortedRecords = useMemo(() => {
    if (!sortConfig?.key) return records;
    const direction = sortConfig.direction === 'desc' ? -1 : 1;
    return [...records].sort((left, right) => {
      const a = normalizeSortValue(readSortValue(left, sortConfig.key));
      const b = normalizeSortValue(readSortValue(right, sortConfig.key));
      if (a === b) return 0;
      if (a === '') return 1;
      if (b === '') return -1;
      return a > b ? direction : -direction;
    });
  }, [records, sortConfig]);

  return { sortedRecords, sortConfig, requestSort };
}

export function SortableHeader({ label, sortKey, sortConfig, onSort, className = '', align = 'left' }) {
  const active = sortConfig?.key === sortKey;
  const Icon = !active ? ArrowUpDown : sortConfig.direction === 'asc' ? ArrowUp : ArrowDown;
  const justify = align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start';

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onSort?.(sortKey);
      }}
      className={`group inline-flex w-full items-center gap-1.5 text-[10px] font-black uppercase tracking-widest transition-colors ${justify} ${active ? 'text-blue-600 dark:text-cyan-300' : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'} ${className}`}
    >
      <span>{label}</span>
      <Icon size={12} className={active ? 'opacity-100' : 'opacity-45 group-hover:opacity-100'} />
    </button>
  );
}

export const todayLocalDate = () => {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());
    const byType = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${byType.year}-${byType.month}-${byType.day}`;
  } catch {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
};

export function LockedTodayField({ label = 'Request Date', value, hint = 'Auto set to today and locked', className = '' }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      <div className="relative">
        <CalendarDays size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-500 dark:text-cyan-300" />
        <input
          className="input-field cursor-not-allowed pl-9 pr-10 font-black uppercase text-slate-700 dark:text-slate-100"
          value={value || todayLocalDate()}
          readOnly
          aria-readonly="true"
          tabIndex={-1}
        />
        <Lock size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
      </div>
      {hint && <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{hint}</p>}
    </div>
  );
}

const defaultRecordLabel = (record = {}) => {
  const primary = record.name || record.companyName || record.transporterName || record.itemName || record.productName || record.poNo || record.indentNo || record.passNo || record.gatePassNo || record.id;
  const secondary = record.employeeCode || record.itemCode || record.registrationNo || record.contactPerson || record.department || record.status || record.type || record.category;
  return [primary, secondary].filter(Boolean).join(' - ') || 'Record';
};

export function RecordSearchFilter({
  label = 'Record Search',
  records = [],
  value,
  onChange,
  getLabel = defaultRecordLabel,
  placeholder = 'All Records',
  multiple = true,
  className = '',
  compact = false
}) {
  const options = useMemo(() => records.map(record => ({
    label: getLabel(record),
    value: record.id
  })).filter(option => option.value), [records, getLabel]);

  return (
    <div className={className}>
      <ExcelFilterControl
        label={label}
        options={options}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        multiple={multiple}
        compact={compact}
      />
    </div>
  );
}

// Simple Export/Import Buttons
export function ExportButton({ onClick, loading, moduleName, bypassPermission = false }) {
  const location = useLocation();
  const permissionModule = moduleName || getRoutePermissionModule(location.pathname);
  const { canExport } = usePermissions(permissionModule);
  if (!bypassPermission && permissionModule && !canExport) return null;

  return (
    <button 
      onClick={onClick}
      disabled={loading}
      className="header-action header-action-export btn-secondary h-10 px-3 text-[11px]"
    >
      <Download size={14} />
      <span>{loading ? 'Processing...' : 'Export'}</span>
    </button>
  );
}

export function ImportButton({ onFileSelect, onClick, loading, accept = '.csv,.xlsx', label = 'Import', moduleName, bypassPermission = false }) {
  const location = useLocation();
  const permissionModule = moduleName || getRoutePermissionModule(location.pathname);
  const { canImport } = usePermissions(permissionModule);
  if (!bypassPermission && permissionModule && !canImport) return null;

  if (onClick) {
    return (
      <button onClick={onClick} disabled={loading} className="header-action header-action-import btn-secondary h-10 px-3 text-[11px]">
        <Upload size={14} />
        <span>{loading ? 'Processing...' : label}</span>
      </button>
    );
  }

  return (
    <label className={`header-action header-action-import btn-secondary h-10 px-3 text-[11px] ${loading ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}>
      <Upload size={14} />
      <span>{loading ? 'Processing...' : label}</span>
      <input
        type="file"
        className="hidden"
        onChange={e => {
          onFileSelect?.(e.target.files[0])
          e.target.value = ''
        }}
        accept={accept}
        disabled={loading}
      />
    </label>
  );
}

// Simple Empty State
export function Empty({ message = 'No operational data found' }) {
  return (
    <div className="empty-state flex flex-col items-center justify-center rounded-[22px] border border-dashed border-slate-200/80 py-20 text-center dark:border-white/10">
      <AlertCircle size={32} className="mb-4 text-slate-300 dark:text-slate-600" />
      <p className="text-sm font-bold text-slate-500 dark:text-slate-400">{message}</p>
    </div>
  );
}

// Simple Form Row
export function FormRow({ cols = 2, children }) {
  const gridCols = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 md:grid-cols-2',
    3: 'grid-cols-1 md:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-4'
  }
  return <div className={`grid ${gridCols[cols] || gridCols[2]} gap-6 mb-6`}>{children}</div>;
}

export { CalendarPicker } from './CalendarPicker'
export { default as QCReportTemplate } from './QCReportTemplate'
export { default as SalarySlipTemplate } from './SalarySlipTemplate'
export { default as NuCorkSalarySlipTemplate } from './NuCorkSalarySlipTemplate'
export { default as HRRegisterPrintTemplate } from './HRRegisterPrintTemplate'
export { default as LiveMeter } from './LiveMeter'
export { SearchableSelect } from './SearchableSelect'
export { default as LocationFields } from './LocationFields'
export { default as ExcelFilter } from './ExcelFilter'
export { default as FlipClock } from './FlipClock'
export { default as PretextText } from './PretextText'
export { default as RecordPagination, useRecordPagination } from './RecordPagination'
export { default as ModuleCommandDashboard } from './ModuleCommandDashboard'
