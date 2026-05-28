import { useEffect, useState, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import api from "../../services/api";
import toast from "react-hot-toast";
import { 
  Edit2, Trash2, ShieldCheck, UserPlus, Mail, 
  Shield, User as UserIcon, Zap, CheckCircle2, 
  XCircle, ChevronRight, Lock, Key, Layout,
  Activity, ShoppingCart, Package, Settings,
  Eye, Save, X, RotateCcw, Filter, MoreVertical, Search, Upload, Download
} from "lucide-react";
import {
  Modal, Badge, PageHeader, Spinner, 
  Empty, ExcelFilter, FormRow, RecordPagination, SearchableSelect, useRecordPagination
} from "../../components/ui";
import { RECORD_DEPARTMENT_PREFIX, RECORD_SCOPE_PREFIX } from "../../utils/accessScope";

const MODULE_GROUPS = [
  {
    category: "Strategic Command (Dashboards)",
    modules: [
      { key: "dashboard_user", label: "Employee Self Service" },
      { key: "dashboard_main", label: "Enterprise Command Center" },
      { key: "dashboard_hr", label: "People & Payroll Suite" },
      { key: "dashboard_purchase", label: "Procurement Control" },
      { key: "dashboard_sales", label: "Sales Operations" },
      { key: "dashboard_inventory", label: "Inventory Control" },
      { key: "dashboard_manufacturing", label: "Manufacturing Control" },
      { key: "dashboard_qc", label: "Quality Assurance" },
      { key: "dashboard_gate", label: "Gate & Access Control" },
      { key: "dashboard_maintenance", label: "Maintenance Control" },
      { key: "dashboard_masters", label: "Master Data Center" }
    ]
  },
  {
    category: "Admin",
    modules: [
      { key: "admin_users", label: "Users & Access Matrix" },
      { key: "admin_tasks", label: "Task Master" },
      { key: "admin_audit_logs", label: "Record Audit Register" },
    ]
  },
  {
    category: "HR",
    modules: [
      { key: "hr_employees", label: "Employees" },
      { key: "hr_departments", label: "Departments" },
      { key: "hr_designations", label: "Designations" },
      { key: "hr_categories", label: "Employee Categories" },
      { key: "hr_attendance", label: "Attendance" },
      { key: "hr_leaves", label: "Leave Management" },
      { key: "hr_salary_slips", label: "Salary Slips & Payroll" },
      { key: "hr_advances", label: "Employee Advances" },
      { key: "hr_recruitment", label: "Recruitment" },
      { key: "hr_training", label: "Training" },
      { key: "hr_exit", label: "Exit Management" },
      { key: "hr_ess", label: "ESS Portal" }
    ]
  },
  {
    category: "Gate",
    modules: [
      { key: "gate_inward", label: "Inward Gate Pass" },
      { key: "gate_outward", label: "Outward Gate Pass" },
      { key: "gate_visitor", label: "Visitor Pass" },
      { key: "gate_employee", label: "Employee Gate Pass" }
    ]
  },
  {
    category: "Purchase",
    modules: [
      { key: "purchase_indent", label: "Material Acquisition" },
      { key: "purchase_indent_approval", label: "Material Indent Approval" },
      { key: "purchase_orders", label: "Purchase Orders" },
      { key: "purchase_quotation_comparison", label: "Quotation Comparison" },
      { key: "purchase_tracking", label: "PO Tracker" },
      { key: "purchase_gate_pass", label: "Purchase Gate Pass" },
      { key: "purchase_grn", label: "GRN" },
      { key: "purchase_bills", label: "Purchase Bills" },
      { key: "purchase_returns", label: "Purchase Returns" }
    ]
  },
  {
    category: "Inventory",
    modules: [
      { key: "inventory_stores", label: "Stores" },
      { key: "inventory_products", label: "Products" },
      { key: "inventory_item_opening", label: "Item Opening" },
      { key: "inventory_floor_stock", label: "Floor Stock Opening" },
      { key: "inventory_raw_stock", label: "Raw Material Stock" },
      { key: "inventory_semi_finished_stock", label: "Semi Finished Stock" },
      { key: "inventory_finished_stock", label: "Finished Goods Stock" },
      { key: "inventory_movements", label: "Stock Movements" }
    ]
  },
  {
    category: "Manufacturing",
    modules: [
      { key: "manufacturing_bom", label: "BOM Management" },
      { key: "manufacturing_work_orders", label: "Work Orders" },
      { key: "manufacturing_job_card", label: "Job Card" },
      { key: "manufacturing_material_issue", label: "Material Issue" },
      { key: "manufacturing_process_qc", label: "Process QC" },
      { key: "manufacturing_output", label: "Production Output" },
      { key: "manufacturing_sfg", label: "SFG Conversion" }
    ]
  },
  {
    category: "Quality Control (QC)",
    modules: [
      { key: "qc_parameters", label: "QC Parameters / Item Standards" },
      { key: "qc_incoming", label: "Incoming QC" },
      { key: "qc_raw_material", label: "Incoming Inspection" },
      { key: "qc_semi_finished", label: "Semi Finished QC" },
      { key: "qc_process", label: "Process QC" },
      { key: "qc_final", label: "Final QC" }
    ]
  },
  {
    category: "Sales",
    modules: [
      { key: "sales_orders", label: "Sales Orders" },
      { key: "sales_costing", label: "Costing Jobs" }
    ]
  },
  {
    category: "Masters",
    modules: [
      { key: "masters_items", label: "Items" },
      { key: "masters_raw_materials", label: "Raw Materials" },
      { key: "masters_semi_finished", label: "Semi Finished Goods" },
      { key: "masters_finished_goods", label: "Finished Goods" },
      { key: "masters_consumables", label: "Consumables" },
      { key: "masters_fixed_assets", label: "Fixed Assets" },
      { key: "masters_tools_fixtures", label: "Tools & Fixtures" },
      { key: "masters_measurement_instruments", label: "Measurement Instruments" },
      { key: "masters_service_items", label: "Service Items" },
      { key: "masters_packing_materials", label: "Packing Materials" },
      { key: "masters_repair_maintenance", label: "Repair & Maintenance" },
      { key: "masters_cnc_tooling", label: "CNC Tooling" },
      { key: "masters_vmc_tooling", label: "VMC Tooling" },
      { key: "masters_tooling", label: "Tooling" },
      { key: "masters_wastage_scrap", label: "Wastage & Scrap" },
      { key: "masters_units", label: "Units of Measurement" },
      { key: "masters_gst", label: "GST Rates" },
      { key: "masters_terms", label: "Terms & Conditions" },
      { key: "masters_countries", label: "Country Master" },
      { key: "masters_states", label: "State Master" },
      { key: "masters_cities", label: "City Master" }
    ]
  },
  {
    category: "Partners",
    modules: [
      { key: "partners_vendors", label: "Vendor Directory" },
      { key: "partners_customers", label: "Customers" },
      { key: "partners_transporters", label: "Transporters" },
      { key: "partners_groups", label: "Group Master" }
    ]
  },
  {
    category: "Optimization",
    modules: [
      { key: "ci_checklists", label: "CI Checklists" },
      { key: "ci_kaizens", label: "Kaizens" },
      { key: "ci_pokayokes", label: "Poka Yokes" }
    ]
  },
  {
    category: "SAP Analytics",
    modules: [
      { key: "sap_reports", label: "SAP Reports" }
    ]
  },
  {
    category: "System",
    modules: [
      { key: "reports", label: "MIS Reports" }
    ]
  },
  {
    category: "Maintenance",
    modules: [
      { key: "maintenance_machines", label: "Machine Master" },
      { key: "maintenance_breakdowns", label: "Breakdown Reports" }
    ]
  }
];

const ALL_MODULES = MODULE_GROUPS.flatMap(g => g.modules);
const DEFAULT_DASHBOARD_PREFIX = 'default_dashboard:';
const DASHBOARD_OPTIONS = [
  { key: 'dashboard_user', label: 'Employee Self Service' },
  { key: 'dashboard_main', label: 'Enterprise Command Center' },
  { key: 'dashboard_hr', label: 'People & Payroll Suite' },
  { key: 'dashboard_purchase', label: 'Procurement Control' },
  { key: 'dashboard_sales', label: 'Sales Operations' },
  { key: 'dashboard_inventory', label: 'Inventory Control' },
  { key: 'dashboard_manufacturing', label: 'Manufacturing Control' },
  { key: 'dashboard_qc', label: 'Quality Assurance' },
  { key: 'dashboard_gate', label: 'Gate & Access Control' },
  { key: 'dashboard_maintenance', label: 'Maintenance Control' },
  { key: 'dashboard_masters', label: 'Master Data Center' }
];
const DASHBOARD_MODULE_KEYS = new Set(DASHBOARD_OPTIONS.map(item => item.key));
const CUSTOM_ACCESS_LEVEL_PREFIX = 'custom_access_level:';
const OTHER_ACCESS_LEVEL_VALUE = '__OTHER_ACCESS_LEVEL__';
const SYSTEM_ACCESS_LEVEL_OPTIONS = [
  { label: 'User', value: 'USER' },
  { label: 'Admin', value: 'ADMIN' },
  { label: 'HOD', value: 'HOD' },
  { label: 'Manager', value: 'MANAGER' },
  { label: 'Superwiser', value: 'SUPERVISOR' },
  { label: 'HR', value: 'HR' },
  { label: 'QC', value: 'QC' },
  { label: 'Gate', value: 'GATE' },
  { label: 'Store', value: 'STORE' },
  { label: 'Purchase', value: 'PURCHASE' },
  { label: 'Sales', value: 'SALES' },
  { label: 'Maintenance', value: 'MAINTENANCE' },
  { label: 'Staff', value: 'STAFF' }
];
const RECORD_SCOPE_OPTIONS = [
  { label: 'Self only', value: 'self' },
  { label: 'Own department', value: 'department' },
  { label: 'Selected departments', value: 'departments' },
  { label: 'All employees', value: 'all' }
];
const isDashboardModule = (moduleName) => DASHBOARD_MODULE_KEYS.has(moduleName);
const isCustomAccessLevel = (accessLevel) => String(accessLevel || '').startsWith('CUSTOM_');
const toStoredRole = (accessLevel) => {
  if (accessLevel === 'USER' || isCustomAccessLevel(accessLevel)) return 'STAFF';
  return accessLevel;
};
const getDefaultRecordScope = (accessLevel) => {
  if (accessLevel === 'ADMIN') return 'all';
  if (accessLevel === 'USER') return 'self';
  if (['HOD', 'MANAGER', 'SUPERVISOR', 'HR'].includes(accessLevel)) return 'department';
  return 'self';
};
const getSavedRecordScope = (permissions = [], role = 'STAFF') => {
  if (role === 'ADMIN') return 'all';
  const row = permissions.find((item) => String(item.moduleName || '').startsWith(RECORD_SCOPE_PREFIX));
  const scope = String(row?.moduleName || '').replace(RECORD_SCOPE_PREFIX, '').toLowerCase();
  if (['self', 'department', 'departments', 'all'].includes(scope)) return scope;
  return getDefaultRecordScope(role);
};
const getSavedRecordDepartments = (permissions = []) => permissions
  .filter((item) => String(item.moduleName || '').startsWith(RECORD_DEPARTMENT_PREFIX))
  .map((item) => String(item.moduleName || '').replace(RECORD_DEPARTMENT_PREFIX, '').trim())
  .filter(Boolean);
const getAccessLevelLabel = (user) => {
  const custom = user?.permissions?.find((item) => String(item.moduleName || '').startsWith(CUSTOM_ACCESS_LEVEL_PREFIX));
  if (custom?.moduleName) return String(custom.moduleName).replace(CUSTOM_ACCESS_LEVEL_PREFIX, '');
  const role = user?.role || 'STAFF';
  const scope = getSavedRecordScope(user?.permissions || [], role);
  return role === 'STAFF' && scope === 'self' ? 'USER' : role;
};
const defaultPerms = () => ALL_MODULES.map((m) => ({ 
  moduleName: m.key, 
  canRead: false, 
  canWrite: false, 
  canExecute: false,
  canImport: false,
  canExport: false,
  canDeleteSingle: false,
  canDeleteMulti: false
}));

export default function Users() {
  const [list, setList] = useState([]);
  const [operatorFilters, setOperatorFilters] = useState({ records: null, roles: null, statuses: null });
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [customAccessLevels, setCustomAccessLevels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ employeeId: "", name: "", email: "", password: "", confirmPassword: "", newPassword: "", confirmNewPassword: "", accessLevel: "USER", role: "STAFF", recordScope: "self", recordDepartments: [], isActive: true });
  const [perms, setPerms] = useState(defaultPerms());
  const [editing, setEditing] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [pageFilter, setPageFilter] = useState("All");
  const [departmentPick, setDepartmentPick] = useState("");
  const [accessLevelPanel, setAccessLevelPanel] = useState(null);
  const [newAccessLevel, setNewAccessLevel] = useState("");
  const [deleteAccessLevel, setDeleteAccessLevel] = useState(null);
  const accessLevelClicksRef = useRef({ count: 0, lastAt: 0 });

  const load = async () => {
    setLoading(true);
    try {
      const [userRes, employeeRes, departmentRes, accessLevelRes] = await Promise.all([
        api.get("/users"),
        api.get("/employees?list=true"),
        api.get("/departments").catch(() => ({ data: { data: [] } })),
        api.get("/users/access-levels").catch(() => ({ data: { data: [] } }))
      ]);
      setList(userRes.data.data || []);
      setEmployees(employeeRes.data.data || []);
      setDepartments(departmentRes.data.data || []);
      setCustomAccessLevels(accessLevelRes.data.data || []);
    } catch (e) {
      toast.error("User Directory Sync Failure");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const accessLevelOptions = useMemo(() => {
    const customOptions = customAccessLevels.map(level => ({
      label: level.label,
      value: level.value,
      subLabel: 'Custom access level'
    }));
    return [
      ...SYSTEM_ACCESS_LEVEL_OPTIONS,
      ...customOptions,
      { label: 'Other', value: OTHER_ACCESS_LEVEL_VALUE, subLabel: 'Add new access level' }
    ];
  }, [customAccessLevels]);

  const getAccessLevelDisplay = (value) => (
    accessLevelOptions.find(option => option.value === value)?.label || String(value || '').replace(/^CUSTOM_/, '').replace(/_/g, ' ')
  );

  // Update available pages based on category filter
  const availablePages = useMemo(() => {
    if (categoryFilter === "All") return [];
    const group = MODULE_GROUPS.find(g => g.category === categoryFilter);
    return group ? group.modules : [];
  }, [categoryFilter]);

  // Reset page filter when category changes
  useEffect(() => {
    setPageFilter("All");
  }, [categoryFilter]);

  const openAdd = () => {
    const accessLevel = "USER";
    setForm({ employeeId: "", name: "", email: "", password: "", confirmPassword: "", newPassword: "", confirmNewPassword: "", accessLevel, role: toStoredRole(accessLevel), recordScope: getDefaultRecordScope(accessLevel), recordDepartments: [], isActive: true });
    setPerms(defaultPerms());
    setEditing(null);
    setCategoryFilter("All");
    setPageFilter("All");
    setDepartmentPick("");
    setAccessLevelPanel(null);
    setDeleteAccessLevel(null);
    setModal(true);
  };

  const openEdit = (u) => {
    const recordScope = getSavedRecordScope(u.permissions || [], u.role);
    const recordDepartments = getSavedRecordDepartments(u.permissions || []);
    const accessLevel = getAccessLevelLabel(u);
    setForm({ employeeId: u.employee?.id || "", name: u.name, email: u.email, password: "", confirmPassword: "", newPassword: "", confirmNewPassword: "", accessLevel, role: toStoredRole(accessLevel), recordScope, recordDepartments, isActive: u.isActive });
    const restoredPerms = defaultPerms().map((def) => {
      const existing = u.permissions?.find((x) => x.moduleName === def.moduleName);
      return existing ? { 
        ...def, 
        canRead: !!existing.canRead, 
        canWrite: isDashboardModule(def.moduleName) ? false : !!existing.canWrite,
        canExecute: isDashboardModule(def.moduleName) ? false : !!existing.canExecute,
        canImport: isDashboardModule(def.moduleName) ? false : !!existing.canImport,
        canExport: isDashboardModule(def.moduleName) ? false : !!existing.canExport,
        canDeleteSingle: isDashboardModule(def.moduleName) ? false : !!existing.canDeleteSingle,
        canDeleteMulti: isDashboardModule(def.moduleName) ? false : !!existing.canDeleteMulti
      } : def;
    });
    setPerms(restoredPerms);
    setEditing(u.id);
    setCategoryFilter("All");
    setPageFilter("All");
    setDepartmentPick("");
    setAccessLevelPanel(null);
    setDeleteAccessLevel(null);
    setModal(true);
  };

  const employeeOptions = useMemo(() => {
    return employees
      .filter(emp => !emp.userId || emp.userId === editing || emp.id === form.employeeId)
      .map(emp => ({
        label: `${emp.employeeCode || 'NO CODE'} - ${emp.name}`,
        value: emp.id,
        subLabel: [emp.department, emp.designation, emp.email].filter(Boolean).join(' / ')
      }));
  }, [employees, editing, form.employeeId]);

  const departmentOptions = useMemo(() => {
    const names = new Set();
    departments.forEach(dep => {
      const name = typeof dep === 'string' ? dep : dep?.name;
      if (name) names.add(name);
    });
    employees.forEach(emp => {
      if (emp.department) names.add(emp.department);
    });
    return Array.from(names)
      .sort((a, b) => a.localeCompare(b))
      .map(name => ({ label: name, value: name }));
  }, [departments, employees]);

  const availableRecordDepartmentOptions = useMemo(() => {
    const selected = new Set(form.recordDepartments || []);
    return departmentOptions.filter(option => !selected.has(option.value));
  }, [departmentOptions, form.recordDepartments]);

  const selectEmployee = (employeeId) => {
    const employee = employees.find(emp => emp.id === employeeId);
    if (!employee) {
      setForm(p => ({ ...p, employeeId: "", name: "", email: "" }));
      return;
    }
    setForm(p => ({
      ...p,
      employeeId: employee.id,
      name: employee.name || "",
      email: employee.email || p.email || ""
    }));
  };

  const setAccessLevel = (accessLevel) => {
    const nextAccessLevel = accessLevel || 'USER';
    if (nextAccessLevel === OTHER_ACCESS_LEVEL_VALUE) {
      setNewAccessLevel("");
      setDeleteAccessLevel(null);
      setAccessLevelPanel("add");
      return;
    }
    const role = toStoredRole(nextAccessLevel);
    const recordScope = ['USER', 'ADMIN'].includes(nextAccessLevel)
      ? getDefaultRecordScope(nextAccessLevel)
      : getDefaultRecordScope(nextAccessLevel);
    setForm(p => ({ ...p, accessLevel: nextAccessLevel, role, recordScope, recordDepartments: recordScope === 'departments' ? p.recordDepartments : [] }));
    setPageFilter("All");
  };

  const createCustomAccessLevel = async () => {
    const label = newAccessLevel.replace(/\s+/g, " ").trim();
    if (!label) return toast.error("Access Level name is required");
    const duplicate = accessLevelOptions.some(option => option.value !== OTHER_ACCESS_LEVEL_VALUE && option.label.toLowerCase() === label.toLowerCase());
    if (duplicate) return toast.error("Access Level already exists");

    const tid = toast.loading("Adding Access Level...");
    try {
      const res = await api.post("/users/access-levels", { label });
      const created = res.data.data;
      setCustomAccessLevels(prev => [...prev, created].sort((a, b) => a.label.localeCompare(b.label)));
      setAccessLevelPanel(null);
      setNewAccessLevel("");
      setAccessLevel(created.value);
      toast.success("Access Level added", { id: tid });
    } catch (e) {
      toast.error(e.response?.data?.message || "Access Level add nahi ho paya", { id: tid });
    }
  };

  const requestDeleteAccessLevel = (accessLevel) => {
    if (!isCustomAccessLevel(accessLevel)) {
      toast.error("System Access Level delete nahi ho sakta");
      return;
    }
    const option = accessLevelOptions.find(item => item.value === accessLevel);
    setDeleteAccessLevel(option || { label: getAccessLevelDisplay(accessLevel), value: accessLevel });
    setAccessLevelPanel("delete");
  };

  const handleAccessLevelRapidClick = () => {
    const now = Date.now();
    const lastAt = accessLevelClicksRef.current.lastAt;
    const count = now - lastAt < 850 ? accessLevelClicksRef.current.count + 1 : 1;
    accessLevelClicksRef.current = { count, lastAt: now };
    if (count >= 5) {
      accessLevelClicksRef.current = { count: 0, lastAt: 0 };
      requestDeleteAccessLevel(form.accessLevel);
    }
  };

  const confirmDeleteAccessLevel = async () => {
    if (!deleteAccessLevel?.value) return;
    const tid = toast.loading("Checking Access Level assignment...");
    try {
      await api.delete(`/users/access-levels/${encodeURIComponent(deleteAccessLevel.value)}`);
      setCustomAccessLevels(prev => prev.filter(item => item.value !== deleteAccessLevel.value));
      if (form.accessLevel === deleteAccessLevel.value) setAccessLevel("USER");
      setDeleteAccessLevel(null);
      setAccessLevelPanel(null);
      toast.success("Access Level deleted", { id: tid });
    } catch (e) {
      toast.error(e.response?.data?.message || "Access Level delete nahi ho paya", { id: tid });
    }
  };

  const setRecordScope = (recordScope) => {
    setDepartmentPick("");
    setForm(p => {
      if (p.accessLevel === 'USER') return { ...p, recordScope: 'self', recordDepartments: [] };
      if (p.accessLevel === 'ADMIN') return { ...p, recordScope: 'all', recordDepartments: [] };
      const nextScope = recordScope || getDefaultRecordScope(p.accessLevel);
      return { ...p, recordScope: nextScope, recordDepartments: nextScope === 'departments' ? p.recordDepartments : [] };
    });
  };

  const addRecordDepartment = (departmentName) => {
    if (!departmentName) return;
    setForm(p => {
      const current = Array.isArray(p.recordDepartments) ? p.recordDepartments : [];
      if (current.includes(departmentName)) return p;
      return { ...p, recordDepartments: [...current, departmentName] };
    });
    setDepartmentPick("");
  };

  const removeRecordDepartment = (departmentName) => {
    setForm(p => ({
      ...p,
      recordDepartments: (p.recordDepartments || []).filter(name => name !== departmentName)
    }));
    setDepartmentPick("");
  };

  const toggleRecordDepartment = (departmentName) => {
    setForm(p => {
      const current = Array.isArray(p.recordDepartments) ? p.recordDepartments : [];
      const exists = current.includes(departmentName);
      return {
        ...p,
        recordDepartments: exists
          ? current.filter(name => name !== departmentName)
          : [...current, departmentName]
      };
    });
  };

  const setPermVal = (moduleKey, key, val) => {
    if (isDashboardModule(moduleKey) && (key === 'canWrite' || key === 'canExecute' || key === 'canImport' || key === 'canExport' || key === 'canDeleteSingle' || key === 'canDeleteMulti')) return;
    setPerms(prev => prev.map(m => {
      if (m.moduleName !== moduleKey) return m;
      const updated = { ...m, [key]: val };
      if (updated.canWrite || updated.canExecute || updated.canImport || updated.canExport || updated.canDeleteSingle || updated.canDeleteMulti) updated.canRead = true;
      if (isDashboardModule(moduleKey)) {
        updated.canWrite = false;
        updated.canExecute = false;
        updated.canImport = false;
        updated.canExport = false;
        updated.canDeleteSingle = false;
        updated.canDeleteMulti = false;
      }
      return updated;
    }));
  };

  const getVisibleModules = () => {
    let modules = [];
    if (categoryFilter === 'All') {
      modules = ALL_MODULES.map(m => m.key);
    } else {
      const group = MODULE_GROUPS.find(g => g.category === categoryFilter);
      modules = group ? group.modules.map(m => m.key) : [];
    }
    if (pageFilter !== 'All') {
      modules = modules.filter(m => m === pageFilter);
    }
    return modules;
  };

  const bulkToggle = (key) => {
    let visibleModules = getVisibleModules();
    if (key === 'canWrite' || key === 'canExecute' || key === 'canImport' || key === 'canExport' || key === 'canDeleteSingle' || key === 'canDeleteMulti') {
      visibleModules = visibleModules.filter(moduleName => !isDashboardModule(moduleName));
    }
    if (!visibleModules.length) return;
    
    // Check if all visible modules currently have this permission
    const allChecked = visibleModules.every(moduleName => {
      const p = perms.find(m => m.moduleName === moduleName);
      return p && p[key] === true;
    });

    // If all are checked, uncheck them. Otherwise, check them all.
    const newVal = !allChecked;
    
    setPerms(prev => prev.map(m => {
      if (!visibleModules.includes(m.moduleName)) return m;
      const updated = { ...m, [key]: newVal };
      if ((key === 'canWrite' || key === 'canExecute' || key === 'canImport' || key === 'canExport' || key === 'canDeleteSingle' || key === 'canDeleteMulti') && newVal) {
        updated.canRead = true;
      }
      if (isDashboardModule(m.moduleName)) {
        updated.canWrite = false;
        updated.canExecute = false;
        updated.canImport = false;
        updated.canExport = false;
        updated.canDeleteSingle = false;
        updated.canDeleteMulti = false;
      }
      return updated;
    }));
  };

  const save = async () => {
    if (!editing && !form.password.trim()) return toast.error("Password is required");
    if (!editing && form.password !== form.confirmPassword) return toast.error("Password and confirm password must match");
    if (editing && (form.newPassword || form.confirmNewPassword) && form.newPassword !== form.confirmNewPassword) return toast.error("New password and confirm password must match");
    if (['self', 'department'].includes(form.recordScope) && !form.employeeId) {
      return toast.error("Operator Employee is required for self/department access");
    }
    if (form.recordScope === 'departments' && (!Array.isArray(form.recordDepartments) || form.recordDepartments.length === 0)) {
      return toast.error("Select at least one department for department access");
    }

    const tid = toast.loading("Authorizing Access Policies...");
    try {
      const sanitizedPerms = perms.map((p) => isDashboardModule(p.moduleName)
        ? { ...p, canWrite: false, canExecute: false, canImport: false, canExport: false, canDeleteSingle: false, canDeleteMulti: false }
        : p
      );
      const basePermissions = sanitizedPerms
        .filter((p) => p.canRead || p.canWrite || p.canExecute || p.canImport || p.canExport || p.canDeleteSingle || p.canDeleteMulti);
      const payload = { 
        ...form, 
        role: toStoredRole(form.accessLevel),
        permissions: [
          ...basePermissions,
          { moduleName: `${RECORD_SCOPE_PREFIX}${form.recordScope || getDefaultRecordScope(form.accessLevel)}`, canRead: true },
          ...(form.recordScope === 'departments'
            ? (form.recordDepartments || []).map(departmentName => ({ moduleName: `${RECORD_DEPARTMENT_PREFIX}${departmentName}`, canRead: true }))
            : []),
          ...(isCustomAccessLevel(form.accessLevel)
            ? [{ moduleName: `${CUSTOM_ACCESS_LEVEL_PREFIX}${form.accessLevel}`, canRead: true }]
            : [])
        ] 
      };
      delete payload.accessLevel;
      delete payload.recordScope;
      delete payload.recordDepartments;
      delete payload.confirmPassword;
      delete payload.newPassword;
      delete payload.confirmNewPassword;
      
      if (editing && form.newPassword) {
        payload.password = form.newPassword;
      }

      if (editing) await api.put(`/users/${editing}`, payload);
      else await api.post("/users", payload);
      
      toast.success(editing ? "Access Policies Re-indexed" : "Operator Successfully Registered", { id: tid });
      setModal(false);
      load();
    } catch (e) { toast.error(e.response?.data?.message || "Authorization synchronization failed", { id: tid }); }
  };

  const currentVisibleModules = getVisibleModules();
  const showDeleteControls = currentVisibleModules.some(moduleName => !isDashboardModule(moduleName));
  const operatorOptions = useMemo(() => list.map(operator => ({
    id: operator.id,
    label: `${operator.name || 'Operator'} - ${operator.email || ''}`
  })), [list]);
  const operatorRoleOptions = useMemo(() => [...new Set(list.map(operator => getAccessLevelDisplay(getAccessLevelLabel(operator))).filter(Boolean))]
    .map(role => ({ label: role, value: role })), [list]);
  const operatorStatusOptions = useMemo(() => [
    { label: 'Active', value: 'ACTIVE' },
    { label: 'Inactive', value: 'INACTIVE' }
  ], []);
  const filteredOperators = useMemo(() => list.filter(operator => {
    const role = getAccessLevelDisplay(getAccessLevelLabel(operator));
    const status = operator.isActive ? 'ACTIVE' : 'INACTIVE';
    const matchRecord = !operatorFilters.records || operatorFilters.records.includes(operator.id);
    const matchRole = !operatorFilters.roles || operatorFilters.roles.includes(role);
    const matchStatus = !operatorFilters.statuses || operatorFilters.statuses.includes(status);
    return matchRecord && matchRole && matchStatus;
  }), [list, operatorFilters]);
  const operatorPagination = useRecordPagination(filteredOperators, {
    resetKey: JSON.stringify(operatorFilters)
  });
  const resetOperatorFilters = () => setOperatorFilters({ records: null, roles: null, statuses: null });

  return (
    <div className="animate-fade-in space-y-10 pb-20 h-full overflow-y-auto custom-scrollbar">
      <PageHeader
        title="Access Matrix Control"
        subtitle="Manage encrypted identity protocols, departmental authorities, and secure module access policies."
        icon={<ShieldCheck className="text-blue-600" size={28} />}
        actions={<button onClick={openAdd} className="btn-primary"><UserPlus size={16} /> Register Operator</button>}
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-end">
          <div className="md:col-span-2">
            <ExcelFilter
              label="Operator Search"
              options={operatorOptions}
              value={operatorFilters.records}
              labelKey="label"
              valueKey="id"
              onChange={values => setOperatorFilters(prev => ({ ...prev, records: values }))}
              placeholder="All Operators"
            />
          </div>
          <ExcelFilter
            label="Access Level"
            options={operatorRoleOptions}
            value={operatorFilters.roles}
            onChange={values => setOperatorFilters(prev => ({ ...prev, roles: values }))}
            placeholder="All Roles"
          />
          <ExcelFilter
            label="Status"
            options={operatorStatusOptions}
            value={operatorFilters.statuses}
            onChange={values => setOperatorFilters(prev => ({ ...prev, statuses: values }))}
            placeholder="All Status"
          />
          <button className="btn-secondary h-[42px] px-3 mt-auto" onClick={resetOperatorFilters} title="Reset Filters"><RotateCcw size={16}/></button>
        </div>
      </div>

      {loading ? <Spinner size="lg" /> : (
        <div className="record-table-card card overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  {['System Identity','Security Role','Authorized Modules','Lifecycle','Actions'].map(h => (
                    <th key={h} className="table-th text-white uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                <AnimatePresence>
                  {filteredOperators.length === 0 ? (
                    <tr><td colSpan={5}><Empty /></td></tr>
                  ) : operatorPagination.pageRecords.map((u, idx) => (
                    <motion.tr 
                      key={u.id} 
                      data-record-id={u.id}
                      initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }} transition={{ delay: idx * 0.02 }}
                      className="group hover:bg-blue-50/40 dark:hover:bg-blue-600/5 transition-all duration-300"
                    >
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white font-black text-xs shadow-xl shadow-blue-500/20">{u.name[0]}</div>
                          <div>
                            <p className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-tight leading-none">{u.name}</p>
                            <p className="text-[9px] font-bold text-slate-400 mt-1.5 tracking-tighter uppercase">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-3">
                        <span className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/10 bg-white/50 dark:bg-white/5 text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">
                          {getAccessLevelDisplay(getAccessLevelLabel(u))}
                        </span>
                      </td>
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-3">
                           <div className="w-7 h-7 rounded-lg bg-blue-600/10 text-blue-600 flex items-center justify-center"><Shield size={12}/></div>
                           <span className="text-[10px] font-black text-slate-900 dark:text-white uppercase">{u.permissions?.filter(p => !String(p.moduleName || '').startsWith(DEFAULT_DASHBOARD_PREFIX) && !String(p.moduleName || '').startsWith(RECORD_SCOPE_PREFIX) && !String(p.moduleName || '').startsWith(RECORD_DEPARTMENT_PREFIX) && !String(p.moduleName || '').startsWith(CUSTOM_ACCESS_LEVEL_PREFIX)).length || 0} SECTORS</span>
                        </div>
                      </td>
                      <td className="px-6 py-3"><Badge status={u.isActive ? "ACTIVE" : "INACTIVE"} /></td>
                      <td className="px-6 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button onClick={() => openEdit(u)} className="p-2.5 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:bg-blue-600 hover:text-white transition-all shadow-sm"><Edit2 size={14} /></button>
                          <button onClick={() => { if(confirm('Authorize permanent termination?')) api.delete(`/users/${u.id}`).then(load) }} className="p-2.5 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:bg-rose-600 hover:text-white transition-all shadow-sm"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={operatorPagination.page}
            totalRecords={operatorPagination.totalRecords}
            pageSize={operatorPagination.pageSize}
            onPageChange={operatorPagination.setPage}
            label="operators"
          />
        </div>
      )}

      {/* ACCESS MODAL */}
      <Modal open={modal} onClose={() => setModal(false)} title={editing ? "Refine Access Policies" : "Operator Authorization Protocol"} size="full">
        <div className="grid h-[calc(100vh-10rem)] max-h-[720px] min-h-[520px] grid-rows-[minmax(0,220px)_auto_minmax(0,1fr)_auto] gap-3 overflow-hidden">
          {/* HEADER: Identity & Universal Toggles */}
          <div className="min-h-0 max-h-[220px] space-y-3 overflow-y-auto border-b border-slate-100 pb-3 pr-1 custom-scrollbar dark:border-white/5">
            <div className="rounded-3xl border border-blue-500/10 bg-blue-600/5 p-4 shadow-inner">
               <p className="mb-3 flex items-center gap-3 text-[10px] font-black uppercase tracking-[0.3em] text-blue-600"><UserIcon size={16}/> Identity Registry</p>
               <FormRow cols={4}>
                 <SearchableSelect
                   label="Operator Employee *"
                   options={employeeOptions}
                   value={form.employeeId}
                   onChange={selectEmployee}
                   placeholder="Select employee..."
                 />
                 <div><label className="label">Login Email *</label><input className="input-field font-black" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value.toLowerCase() }))} /></div>
                <div onClick={handleAccessLevelRapidClick}>
                  <label className="label">Access Level *</label>
                  <SearchableSelect options={accessLevelOptions} value={form.accessLevel} onChange={setAccessLevel} />
                  <p className="mt-1 truncate px-1 text-[8px] font-black uppercase tracking-widest text-slate-400">
                    Other = add, 5 fast clicks = delete custom.
                  </p>
                </div>
                 <div><label className="label">Record Scope *</label>
                   <SearchableSelect
                     options={RECORD_SCOPE_OPTIONS}
                     value={form.recordScope}
                     onChange={setRecordScope}
                     disabled={form.accessLevel === 'USER' || form.accessLevel === 'ADMIN'}
                   />
                 </div>
               </FormRow>
               {form.recordScope === 'departments' && (
                 <div className="mt-3 rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-3">
                   <div className="mb-2 flex items-center justify-between gap-3">
                     <div>
                       <p className="text-[10px] font-black uppercase tracking-[0.25em] text-cyan-500">Allowed Departments</p>
                       <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Dropdown se department select karo, selected list me add hota jayega.</p>
                     </div>
                     <span className="rounded-full bg-cyan-500/15 px-3 py-1 text-[9px] font-black uppercase tracking-widest text-cyan-500">
                       {(form.recordDepartments || []).length} selected
                     </span>
                   </div>
                   {departmentOptions.length ? (
                     <div className="grid gap-3 lg:grid-cols-[minmax(240px,360px)_1fr] lg:items-start">
                       <SearchableSelect
                         label="Select Department"
                         options={availableRecordDepartmentOptions}
                         value={departmentPick}
                         onChange={addRecordDepartment}
                         placeholder={availableRecordDepartmentOptions.length ? "Select department..." : "All selected"}
                       />
                       <div className="min-h-[50px] rounded-2xl border border-cyan-500/15 bg-slate-950/5 p-2 dark:bg-black/10">
                         {(form.recordDepartments || []).length ? (
                           <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto pr-1 custom-scrollbar">
                             {(form.recordDepartments || []).map(name => (
                               <button
                                 key={name}
                                 type="button"
                                 onClick={() => removeRecordDepartment(name)}
                                 className="flex max-w-full items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-left text-[10px] font-black uppercase tracking-wider text-cyan-600 transition-all hover:border-rose-400 hover:bg-rose-500/10 hover:text-rose-500 dark:text-cyan-300"
                               >
                                 <CheckCircle2 size={13} className="shrink-0" />
                                 <span className="truncate">{name}</span>
                                 <X size={12} className="shrink-0 opacity-70" />
                               </button>
                             ))}
                           </div>
                         ) : (
                           <p className="px-3 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400">No department selected</p>
                         )}
                       </div>
                     </div>
                   ) : (
                     <p className="rounded-xl border border-dashed border-slate-300 p-4 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:border-white/10">
                       No department records found. Create departments first or import employees with department names.
                     </p>
                   )}
                 </div>
               )}
               
               {/* PASSWORDS */}
               <div className="mt-3">
                 {!editing ? (
                   <FormRow cols={2}>
                     <div>
                       <label className="label">Password *</label>
                       <input type="password" placeholder="Create login password..." className="input-field font-black" value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} />
                     </div>
                     <div>
                       <label className="label">Confirm Password *</label>
                       <input type="password" placeholder="Confirm login password..." className="input-field font-black" value={form.confirmPassword} onChange={e => setForm(p => ({ ...p, confirmPassword: e.target.value }))} />
                     </div>
                   </FormRow>
                 ) : (
                   <FormRow cols={2}>
                     <div>
                       <label className="label">New Password</label>
                       <input type="password" placeholder="Enter new password if needed..." className="input-field font-black" value={form.newPassword} onChange={e => setForm(p => ({ ...p, newPassword: e.target.value }))} />
                     </div>
                     <div>
                       <label className="label">Confirm New Password</label>
                       <input type="password" placeholder="Confirm new password..." className="input-field font-black" value={form.confirmNewPassword} onChange={e => setForm(p => ({ ...p, confirmNewPassword: e.target.value }))} />
                     </div>
                   </FormRow>
                 )}
               </div>
            </div>
          </div>

            {/* POLICY VECTOR & FILTERS */}
            <div className="grid grid-cols-1 gap-3 rounded-3xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/5 xl:grid-cols-[minmax(360px,1fr)_minmax(520px,auto)] xl:items-center">
              <div className="flex w-full min-w-0 items-center gap-3">
                <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-500/20 sm:flex"><Layout size={18}/></div>
                <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                   <div>
                     <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Policy Vector Module</p>
                     <div className="mt-0.5 min-w-0"><SearchableSelect minimal={true} options={[{ label: 'ALL MODULES', value: 'All' }, ...MODULE_GROUPS.map(g => ({ label: g.category.toUpperCase(), value: g.category }))]} value={categoryFilter} onChange={v => setCategoryFilter(v)} /></div>
                   </div>
                   
                   {/* DYNAMIC PAGE SELECTOR */}
                   {categoryFilter !== 'All' && (
                     <motion.div className="min-w-0" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
                       <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Target Page</p>
                       <div className="mt-0.5 min-w-0">
                         <SearchableSelect 
                            minimal={true} 
                            options={[{ label: 'ALL PAGES', value: 'All' }, ...availablePages.map(p => ({ label: p.label.toUpperCase(), value: p.key }))]} 
                            value={pageFilter} 
                            onChange={v => setPageFilter(v)} 
                         />
                       </div>
                     </motion.div>
                   )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:flex 2xl:flex-wrap 2xl:justify-end">
                <button onClick={() => bulkToggle('canRead')} className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-2.5 py-2 text-[9px] font-black uppercase tracking-widest text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700"><Eye size={12}/> View</button>
                <button onClick={() => bulkToggle('canWrite')} className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-emerald-600 px-2.5 py-2 text-[9px] font-black uppercase tracking-widest text-white shadow-md shadow-emerald-500/20 transition-all hover:bg-emerald-700"><Edit2 size={12}/> Edit</button>
                <button onClick={() => bulkToggle('canExecute')} className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-indigo-600 px-2.5 py-2 text-[9px] font-black uppercase tracking-widest text-white shadow-md shadow-indigo-500/20 transition-all hover:bg-indigo-700"><Zap size={12}/> Action</button>
                <button onClick={() => bulkToggle('canImport')} className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-cyan-600 px-2.5 py-2 text-[9px] font-black uppercase tracking-widest text-white shadow-md shadow-cyan-500/20 transition-all hover:bg-cyan-700"><Upload size={12}/> Import</button>
                <button onClick={() => bulkToggle('canExport')} className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-sky-600 px-2.5 py-2 text-[9px] font-black uppercase tracking-widest text-white shadow-md shadow-sky-500/20 transition-all hover:bg-sky-700"><Download size={12}/> Export</button>
                {showDeleteControls && (
                  <>
                    <button onClick={() => bulkToggle('canDeleteSingle')} className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-rose-500 px-2.5 py-2 text-[9px] font-black uppercase tracking-widest text-white shadow-md shadow-rose-500/20 transition-all hover:bg-rose-600"><Trash2 size={12}/> Delete One</button>
                    <button onClick={() => bulkToggle('canDeleteMulti')} className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-rose-700 px-2.5 py-2 text-[9px] font-black uppercase tracking-widest text-white shadow-md shadow-rose-500/20 transition-all hover:bg-rose-800"><Trash2 size={12}/> Delete Multi</button>
                  </>
                )}
                <button onClick={() => setPerms(defaultPerms())} className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-200 px-2.5 py-2 text-[9px] font-black uppercase tracking-widest text-slate-500 transition-all hover:bg-rose-600 hover:text-white dark:bg-white/10 dark:text-slate-400"><RotateCcw size={12}/> Reset</button>
              </div>
            </div>

          {/* SCROLLABLE: Permission Matrix */}
          <div className="min-h-0 overflow-hidden">
            <div className="h-full overflow-auto rounded-[2rem] border border-slate-200 shadow-sm custom-scrollbar dark:border-white/10">
              <table className="w-full min-w-[900px] text-left">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#171d26]">
                  <tr>
                    <th className="px-6 py-3.5 text-[9px] font-black text-slate-400 uppercase tracking-widest">System Module</th>
                    <th className="px-3 py-3.5 text-[9px] font-black text-slate-400 uppercase tracking-widest text-center">View</th>
                    <th className="px-3 py-3.5 text-[9px] font-black text-slate-400 uppercase tracking-widest text-center">Edit</th>
                    <th className="px-3 py-3.5 text-[9px] font-black text-slate-400 uppercase tracking-widest text-center">Action</th>
                    <th className="px-3 py-3.5 text-[9px] font-black text-cyan-500 uppercase tracking-widest text-center">Import</th>
                    <th className="px-3 py-3.5 text-[9px] font-black text-sky-500 uppercase tracking-widest text-center">Export</th>
                    {showDeleteControls && (
                      <>
                        <th className="px-3 py-3.5 text-[9px] font-black text-rose-500 uppercase tracking-widest text-center border-l border-slate-200 dark:border-white/10">Del (Single)</th>
                        <th className="px-3 py-3.5 text-[9px] font-black text-rose-500 uppercase tracking-widest text-center">Del (Multi)</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {MODULE_GROUPS
                    .filter(g => categoryFilter === 'All' || g.category === categoryFilter)
                    .flatMap(g => g.modules)
                    .filter(mod => pageFilter === 'All' || mod.key === pageFilter)
                    .map((mod) => {
                      const p = perms.find(x => x.moduleName === mod.key) || {};
                      const isDashboard = isDashboardModule(mod.key);
                      const isViewRequired = (!isDashboard && (p.canWrite || p.canExecute || p.canImport || p.canExport || p.canDeleteSingle || p.canDeleteMulti));

                      return (
                        <motion.tr 
                          layout
                          key={mod.key} 
                          className={`group transition-all duration-300 ${isViewRequired ? 'bg-blue-50/40 dark:bg-blue-600/5' : 'bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/5'}`}
                        >
                          <td className="px-6 py-2.5">
                            <div className="flex items-center gap-4">
                              <div className={`p-2 rounded-lg ${isViewRequired ? 'bg-blue-600/10 text-blue-600' : 'bg-slate-100 dark:bg-white/5 text-slate-400'}`}>
                                <Shield size={12}/>
                              </div>
                              <div>
                                  <p className="text-[10px] font-black text-slate-900 dark:text-white uppercase tracking-tighter flex items-center gap-2">
                                    {mod.label}
                                  </p>
                                  <p className="text-[8px] font-bold text-slate-400 uppercase mt-0.5 tracking-widest">{mod.key.replace(/_/g, ' • ')}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <label className={`relative inline-flex items-center ${isViewRequired ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
                               <input type="checkbox" checked={p.canRead || false} disabled={isViewRequired} onChange={e => setPermVal(mod.key, "canRead", e.target.checked)} className="sr-only peer" />
                               <div className="w-8 h-4 bg-slate-200 dark:bg-white/10 rounded-full peer peer-checked:bg-blue-600 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                            </label>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {isDashboard ? (
                              <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">N/A</span>
                            ) : (
                              <label className="relative inline-flex items-center cursor-pointer">
                                 <input type="checkbox" checked={p.canWrite || false} onChange={e => setPermVal(mod.key, "canWrite", e.target.checked)} className="sr-only peer" />
                                 <div className="w-8 h-4 bg-slate-200 dark:bg-white/10 rounded-full peer peer-checked:bg-emerald-600 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                              </label>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {isDashboard ? (
                              <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">N/A</span>
                            ) : (
                              <label className="relative inline-flex items-center cursor-pointer">
                                 <input type="checkbox" checked={p.canExecute || false} onChange={e => setPermVal(mod.key, "canExecute", e.target.checked)} className="sr-only peer" />
                                 <div className="w-8 h-4 bg-slate-200 dark:bg-white/10 rounded-full peer peer-checked:bg-indigo-600 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                              </label>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {isDashboard ? (
                              <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">N/A</span>
                            ) : (
                              <label className="relative inline-flex items-center cursor-pointer">
                                 <input type="checkbox" checked={p.canImport || false} onChange={e => setPermVal(mod.key, "canImport", e.target.checked)} className="sr-only peer" />
                                 <div className="w-8 h-4 bg-slate-200 dark:bg-white/10 rounded-full peer peer-checked:bg-cyan-600 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                              </label>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {isDashboard ? (
                              <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">N/A</span>
                            ) : (
                              <label className="relative inline-flex items-center cursor-pointer">
                                 <input type="checkbox" checked={p.canExport || false} onChange={e => setPermVal(mod.key, "canExport", e.target.checked)} className="sr-only peer" />
                                 <div className="w-8 h-4 bg-slate-200 dark:bg-white/10 rounded-full peer peer-checked:bg-sky-600 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                              </label>
                            )}
                          </td>
                          
                          {showDeleteControls && (
                            <>
                              <td className="px-3 py-2.5 text-center border-l border-slate-200 dark:border-white/10">
                                {isDashboard ? (
                                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">N/A</span>
                                ) : (
                                  <label className="relative inline-flex items-center cursor-pointer">
                                     <input type="checkbox" checked={p.canDeleteSingle || false} onChange={e => setPermVal(mod.key, "canDeleteSingle", e.target.checked)} className="sr-only peer" />
                                     <div className="w-8 h-4 bg-slate-200 dark:bg-white/10 rounded-full peer peer-checked:bg-rose-500 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                                  </label>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                {isDashboard ? (
                                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">N/A</span>
                                ) : (
                                  <label className="relative inline-flex items-center cursor-pointer">
                                     <input type="checkbox" checked={p.canDeleteMulti || false} onChange={e => setPermVal(mod.key, "canDeleteMulti", e.target.checked)} className="sr-only peer" />
                                     <div className="w-8 h-4 bg-slate-200 dark:bg-white/10 rounded-full peer peer-checked:bg-rose-600 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                                  </label>
                                )}
                              </td>
                            </>
                          )}
                        </motion.tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* FOOTER */}
          <div className="flex shrink-0 flex-col-reverse gap-3 border-t border-slate-100 pt-3 dark:border-white/5 sm:flex-row sm:items-center sm:justify-end">
            <button className="rounded-2xl border border-slate-200 px-6 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white" onClick={() => setModal(false)}>Discard Changes</button>
            <button className="btn-primary min-w-full justify-center shadow-blue-500/30 sm:min-w-[240px]" onClick={save}>AUTHORIZE POLICY MATRIX</button>
          </div>
        </div>
      </Modal>

      <AnimatePresence>
        {modal && accessLevelPanel && (
          <motion.div
            initial={{ opacity: 0, x: 32, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 32, scale: 0.96 }}
            className="fixed right-8 top-28 z-[10001] w-[360px] rounded-[28px] border border-slate-200 bg-white p-5 shadow-[0_32px_80px_-24px_rgba(15,23,42,0.55)] dark:border-white/10 dark:bg-[#111720]"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.35em] text-blue-500">Access Level</p>
                <h3 className="mt-1 text-lg font-black text-slate-950 dark:text-white">
                  {accessLevelPanel === "add" ? "Add New Field" : "Delete Field"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => { setAccessLevelPanel(null); setDeleteAccessLevel(null); }}
                className="rounded-xl border border-slate-200 p-2 text-slate-400 transition-colors hover:text-rose-500 dark:border-white/10"
              >
                <X size={16} />
              </button>
            </div>

            {accessLevelPanel === "add" ? (
              <div className="space-y-4">
                <div>
                  <label className="label">Access Level *</label>
                  <input
                    className="input-field font-black"
                    value={newAccessLevel}
                    onChange={e => setNewAccessLevel(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        createCustomAccessLevel();
                      }
                    }}
                    placeholder="Example: Line Supervisor"
                    autoFocus
                  />
                </div>
                <p className="rounded-2xl border border-blue-500/15 bg-blue-500/10 p-3 text-[10px] font-bold uppercase leading-relaxed tracking-wider text-blue-500">
                  Add karne ke baad ye Access Level dropdown me turant show hoga.
                </p>
                <button type="button" onClick={createCustomAccessLevel} className="btn-primary w-full justify-center">
                  <Save size={15} /> Add Access Level
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-rose-500">Confirm Delete</p>
                  <p className="mt-2 text-sm font-black text-slate-900 dark:text-white">
                    Do you want to delete "{deleteAccessLevel?.label}"?
                  </p>
                  <p className="mt-2 text-[10px] font-bold uppercase leading-relaxed tracking-wider text-slate-500 dark:text-slate-400">
                    Agar ye kisi user ko assigned hai to delete nahi hoga aur error show hoga.
                  </p>
                </div>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => { setAccessLevelPanel(null); setDeleteAccessLevel(null); }}
                    className="flex-1 rounded-2xl border border-slate-200 px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500 transition-colors hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={confirmDeleteAccessLevel}
                    className="flex-1 rounded-2xl bg-rose-600 px-4 py-3 text-[10px] font-black uppercase tracking-widest text-white shadow-lg shadow-rose-500/25 transition-colors hover:bg-rose-700"
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
