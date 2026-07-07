import { lazy, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Toaster } from 'react-hot-toast'
import { fetchMe } from './store/slices/authSlice'
import Layout from './components/layout/Layout'
import Login from './pages/auth/Login'
import { Agentation } from 'agentation'
import { hasModuleRead } from './utils/moduleAliases'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Profile = lazy(() => import('./pages/Profile'))
const Employees = lazy(() => import('./pages/hr/Employees'))
const Departments = lazy(() => import('./pages/hr/Departments'))
const Designations = lazy(() => import('./pages/hr/Designations'))
const EmployeeCategories = lazy(() => import('./pages/hr/EmployeeCategories'))
const Attendance = lazy(() => import('./pages/hr/Attendance'))
const AttendanceHistory = lazy(() => import('./pages/hr/AttendanceHistory'))
const SalarySlips = lazy(() => import('./pages/hr/SalarySlips'))
const SalaryRecords = lazy(() => import('./pages/hr/SalaryRecords'))
const EmployeeAdvances = lazy(() => import('./pages/hr/EmployeeAdvances'))
const LeaveManagement = lazy(() => import('./pages/hr/LeaveManagement'))
const Recruitment = lazy(() => import('./pages/hr/Recruitment'))
const Performance = lazy(() => import('./pages/hr/Performance'))
const Training = lazy(() => import('./pages/hr/Training'))
const ExitManagement = lazy(() => import('./pages/hr/ExitManagement'))
const ESSPortal = lazy(() => import('./pages/hr/ESSPortal'))
const EmployeeGatePass = lazy(() => import('./pages/hr/EmployeeGatePass'))
const InwardGatePass = lazy(() => import('./pages/gate/InwardGatePass'))
const OutwardGatePass = lazy(() => import('./pages/gate/OutwardGatePass'))
const VisitorPass = lazy(() => import('./pages/gate/VisitorPass'))
const GateDashboard = lazy(() => import('./pages/gate/GateDashboard'))
const Items = lazy(() => import('./pages/masters/Items'))
const RawMaterials = lazy(() => import('./pages/masters/RawMaterials'))
const SemiFinished = lazy(() => import('./pages/masters/SemiFinished'))
const FinishedGoods = lazy(() => import('./pages/masters/FinishedGoods'))
const OtherItemsMaster = lazy(() => import('./pages/masters/OtherItemsMaster'))
const Categories = lazy(() => import('./pages/masters/Categories'))
const Units = lazy(() => import('./pages/masters/Units'))
const GSTRates = lazy(() => import('./pages/masters/GSTRates'))
const Terms = lazy(() => import('./pages/masters/Terms'))
const Country = lazy(() => import('./pages/masters/Country'))
const State = lazy(() => import('./pages/masters/State'))
const City = lazy(() => import('./pages/masters/City'))
const MastersDashboard = lazy(() => import('./pages/masters/MastersDashboard'))
const Stores = lazy(() => import('./pages/inventory/Stores'))
const Products = lazy(() => import('./pages/inventory/Products'))
const ItemOpening = lazy(() => import('./pages/inventory/ItemOpening'))
const StockByType = lazy(() => import('./pages/inventory/StockByType'))
const StockMovements = lazy(() => import('./pages/inventory/StockMovements'))
const StockRequestApprovals = lazy(() => import('./pages/inventory/StockRequestApprovals'))
const InventoryDashboard = lazy(() => import('./pages/inventory/InventoryDashboard'))
const Indents = lazy(() => import('./pages/purchase/Indents'))
const CreateIndent = lazy(() => import('./pages/purchase/CreateIndent'))
const IndentApprovals = lazy(() => import('./pages/purchase/IndentApprovals'))
const PurchaseOrders = lazy(() => import('./pages/purchase/PurchaseOrders'))
const GRN = lazy(() => import('./pages/purchase/GRN'))
const IncomingInspectionPage = lazy(() => import('./pages/qc/IncomingInspection'))
const PurchaseBills = lazy(() => import('./pages/purchase/PurchaseBills'))
const PurchaseReturns = lazy(() => import('./pages/purchase/PurchaseReturns'))
const PurchaseTracking = lazy(() => import('./pages/purchase/PurchaseTracking'))
const QuotationComparison = lazy(() => import('./pages/purchase/QuotationComparison'))
const PurchaseGatePass = lazy(() => import('./pages/purchase/GatePass'))
const PurchaseOrderList = lazy(() => import('./pages/purchase/purchase-order/PurchaseOrderList'))
const CreatePurchaseOrder = lazy(() => import('./pages/purchase/purchase-order/CreatePurchaseOrder'))
const PurchaseReportViewer = lazy(() => import('./pages/purchase/PurchaseReportViewer'))
const CostingDashboard = lazy(() => import('./pages/costing/CostingDashboard'))
const CostingJobs = lazy(() => import('./pages/costing/CostingJobs'))
const SalesDashboard = lazy(() => import('./pages/sales/SalesDashboard'))
const SalesOrders = lazy(() => import('./pages/sales/SalesOrders'))
const SalesWorkflow = lazy(() => import('./pages/sales/SalesWorkflow'))
const QCSemiFinished = lazy(() => import('./pages/qc/QCSemiFinished'))
const QCProcess = lazy(() => import('./pages/qc/QCProcess'))
const QCFinal = lazy(() => import('./pages/qc/QCFinal'))
const QCParameters = lazy(() => import('./pages/qc/QCParameters'))
const ItemQCStandards = lazy(() => import('./pages/qc/ItemQCStandards'))
const MachineMaster = lazy(() => import('./pages/maintenance/MachineMaster'))
const BreakdownReports = lazy(() => import('./pages/maintenance/BreakdownReports'))
const Reports = lazy(() => import('./pages/reports'))
const BOMManagement = lazy(() => import('./pages/manufacturing/BOMManagement'))
const WorkOrders = lazy(() => import('./pages/manufacturing/WorkOrders'))
const FormulaReviews = lazy(() => import('./pages/manufacturing/FormulaReviews'))
const JobCard = lazy(() => import('./pages/manufacturing/JobCard'))
const MaterialIssue = lazy(() => import('./pages/manufacturing/MaterialIssue'))
const IssueHistory = lazy(() => import('./pages/manufacturing/IssueHistory'))
const ProductionDemand = lazy(() => import('./pages/manufacturing/ProductionDemand'))
const ProcessQC = lazy(() => import('./pages/manufacturing/ProcessQC'))
const ProductionOutput = lazy(() => import('./pages/manufacturing/ProductionOutput'))
const SFGConversion = lazy(() => import('./pages/manufacturing/SFGConversion'))
const ChecklistMaster = lazy(() => import('./pages/ci/ChecklistMaster'))
const KaizenMaster = lazy(() => import('./pages/ci/KaizenMaster'))
const PokaYokeMaster = lazy(() => import('./pages/ci/PokaYokeMaster'))
const CIDashboard = lazy(() => import('./pages/ci/CIDashboard'))
const TaskMaster = lazy(() => import('./pages/admin/TaskMaster'))
const TaskModuleDashboard = lazy(() => import('./pages/admin/TaskModuleDashboard'))
const ManufacturingDashboard = lazy(() => import('./pages/manufacturing/ManufacturingDashboard'))
const QCDashboard = lazy(() => import('./pages/qc/QCDashboard'))
const MaintenanceDashboard = lazy(() => import('./pages/maintenance/MaintenanceDashboard'))
const HRModuleDashboard = lazy(() => import('./pages/hr/HRModuleDashboard'))
const PurchaseModuleDashboard = lazy(() => import('./pages/purchase/PurchaseModuleDashboard'))
const Users = lazy(() => import('./pages/admin/Users'))
const AuditLogs = lazy(() => import('./pages/admin/AuditLogs'))
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const VendorList = lazy(() => import('./pages/partners/VendorList'))
const CustomerList = lazy(() => import('./pages/partners/CustomerList'))
const PartnerConsolidated = lazy(() => import('./pages/partners/PartnerConsolidated'))
const MasterRegistry = lazy(() => import('./pages/partners/MasterRegistry'))
const GroupMaster = lazy(() => import('./pages/partners/GroupMaster'))
const TransportersMaster = lazy(() => import('./pages/partners/TransportersMaster'))
const NotFound = lazy(() => import('./pages/NotFound'))

const DynamicReport = () => {
  const { reportName } = useParams()
  const removedReports = new Set(['Purchase Budgets', 'Purchase Analysis'])
  if (removedReports.has(reportName)) return <Navigate to="/purchase/orders" replace />
  return <PurchaseReportViewer reportName={reportName} onBack={() => window.history.back()} />
}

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
])

const ROUTE_BY_MODULE = {
  dashboard_user: '/',
  dashboard_main: '/',
  dashboard_hr: '/hr',
  dashboard_purchase: '/purchase',
  dashboard_sales: '/sales',
  dashboard_inventory: '/inventory',
  dashboard_manufacturing: '/manufacturing',
  dashboard_qc: '/qc',
  dashboard_gate: '/gate',
  dashboard_maintenance: '/maintenance',
  dashboard_masters: '/masters',
  admin_users: '/admin/users',
  admin_tasks: '/admin/tasks',
  attendance_audit: '/admin/audit-logs',
  hr_employees: '/hr/employees',
  hr_departments: '/hr/departments',
  hr_designations: '/hr/designations',
  hr_categories: '/hr/categories',
  hr_attendance: '/hr/attendance',
  hr_leaves: '/hr/leave',
  hr_salary_slips: '/hr/salary-slips',
  hr_advances: '/hr/advances',
  hr_recruitment: '/hr/recruitment',
  hr_training: '/hr/training',
  hr_exit: '/hr/exit',
  hr_ess: '/hr/ess-portal',
  gate_inward: '/gate/inward',
  gate_outward: '/gate/outward',
  gate_visitor: '/gate/visitor',
  gate_employee: '/gate/employee',
  purchase_indent: '/purchase/indent',
  purchase_indent_approval: '/purchase/indent/approvals',
  purchase_orders: '/purchase/orders',
  purchase_quotation_comparison: '/purchase/quotation-comparison',
  purchase_tracking: '/purchase/tracking',
  purchase_gate_pass: '/purchase/gate-pass',
  purchase_bills: '/purchase/bills',
  purchase_returns: '/purchase/returns',
  sap_reports: '/purchase/sap-order-list',
  sales_orders: '/sales/orders',
  sales_costing: '/costing/jobs',
  masters_items: '/masters/items',
  masters_raw_materials: '/masters/raw-materials',
  masters_semi_finished: '/masters/semi-finished',
  masters_finished_goods: '/masters/finished',
  masters_consumables: '/masters/consumables',
  masters_fixed_assets: '/masters/fixed-assets',
  masters_tools_fixtures: '/masters/tools-fixtures',
  masters_measurement_instruments: '/masters/measurement-instruments',
  masters_service_items: '/masters/service-items',
  masters_packing_materials: '/masters/packing-materials',
  masters_repair_maintenance: '/masters/repair-maintenance',
  masters_cnc_tooling: '/masters/cnc-tooling',
  masters_vmc_tooling: '/masters/vmc-tooling',
  masters_tooling: '/masters/tooling',
  masters_wastage_scrap: '/masters/wastage-scrap',
  masters_terms: '/masters/terms',
  masters_units: '/masters/units',
  masters_gst: '/masters/gst',
  masters_countries: '/masters/countries',
  masters_states: '/masters/states',
  masters_cities: '/masters/cities',
  inventory_stores: '/inventory/stores',
  inventory_products: '/inventory/products',
  inventory_raw_stock: '/inventory/raw-material-stock',
  inventory_semi_finished_stock: '/inventory/semi-finished-stock',
  inventory_finished_stock: '/inventory/finished-goods-stock',
  inventory_other_stock: '/inventory/other-items-stock',
  inventory_item_opening: '/inventory/item-opening',
  inventory_floor_stock: '/inventory/floor-stock',
  inventory_movements: '/inventory/movements',
  qc_parameters: '/qc/parameters',
  qc_incoming: '/qc/incoming-inspection',
  qc_raw_material: '/qc/incoming-inspection',
  qc_semi_finished: '/qc/semi-finished',
  qc_process: '/qc/process',
  qc_final: '/qc/final',
  manufacturing_bom: '/manufacturing/bom',
  manufacturing_work_orders: '/manufacturing/work-orders',
  manufacturing_formula_reviews: '/manufacturing/formula-reviews',
  manufacturing_job_card: '/manufacturing/job-card',
  manufacturing_material_issue: '/manufacturing/material-issue',
  manufacturing_process_qc: '/manufacturing/process-qc',
  manufacturing_output: '/manufacturing/output',
  manufacturing_sfg: '/manufacturing/conversion',
  maintenance_machines: '/maintenance/machines',
  maintenance_breakdowns: '/maintenance/breakdowns',
  ci_checklists: '/ci/checklists',
  ci_kaizens: '/ci/kaizens',
  ci_pokayokes: '/ci/pokayokes',
  partners_vendors: '/partners/vendors',
  partners_customers: '/partners/customers',
  partners_transporters: '/partners/logistics',
  partners_groups: '/partners/unified',
  reports: '/reports'
}

const MODULE_FALLBACKS = {
  hr: ['hr_employees', 'hr_attendance', 'hr_leaves', 'hr_salary_slips', 'hr_advances', 'hr_recruitment', 'hr_training', 'hr_exit', 'hr_ess', 'hr_departments', 'hr_designations', 'hr_categories'],
  gate: ['gate_inward', 'gate_outward', 'gate_visitor', 'gate_employee'],
  purchase: ['purchase_indent', 'purchase_indent_approval', 'purchase_orders', 'purchase_quotation_comparison', 'purchase_tracking', 'purchase_gate_pass', 'purchase_grn', 'purchase_bills', 'purchase_returns', 'sap_reports'],
  sales: ['sales_orders'],
  inventory: ['inventory_stores', 'inventory_products', 'inventory_item_opening', 'inventory_floor_stock', 'inventory_raw_stock', 'inventory_semi_finished_stock', 'inventory_finished_stock', 'inventory_other_stock', 'inventory_movements'],
  manufacturing: ['manufacturing_bom', 'manufacturing_work_orders', 'manufacturing_job_card', 'manufacturing_material_issue', 'manufacturing_output', 'manufacturing_sfg', 'qc_process'],
  qc: ['qc_parameters', 'qc_raw_material', 'qc_semi_finished', 'qc_process', 'qc_final'],
  maintenance: ['maintenance_machines', 'maintenance_breakdowns'],
  masters: ['masters_items', 'masters_raw_materials', 'masters_semi_finished', 'masters_finished_goods', 'masters_consumables', 'masters_fixed_assets', 'masters_tools_fixtures', 'masters_measurement_instruments', 'masters_service_items', 'masters_packing_materials', 'masters_repair_maintenance', 'masters_cnc_tooling', 'masters_vmc_tooling', 'masters_tooling', 'masters_wastage_scrap', 'masters_units', 'masters_gst', 'masters_terms', 'masters_countries', 'masters_states', 'masters_cities']
}

const canReadModule = (user, moduleName) => {
  if (!moduleName) return true
  if (user?.role === 'ADMIN') return true
  return hasModuleRead(user, moduleName)
}

const hasDashboardAccess = (user) => {
  if (user?.role === 'ADMIN') return true
  return user?.permissions?.some(p => DASHBOARD_MODULES.has(p.moduleName) && p.canRead)
}

const getFirstAccessibleRoute = (user, moduleNames = Object.keys(ROUTE_BY_MODULE)) => {
  if (!user) return ''
  const allowed = moduleNames.filter(moduleName => ROUTE_BY_MODULE[moduleName] && !DASHBOARD_MODULES.has(moduleName))
  const match = allowed.find(moduleName => canReadModule(user, moduleName))
  return match ? ROUTE_BY_MODULE[match] : ''
}

const NoAccess = () => (
  <div className="flex h-full items-center justify-center">
    <div className="max-w-md rounded-[28px] border border-slate-200 bg-white p-8 text-center shadow-xl dark:border-white/10 dark:bg-[#111722]">
      <p className="text-xs font-black uppercase tracking-[0.24em] text-blue-600 dark:text-cyan-300">No Workspace Access</p>
      <h1 className="mt-3 text-2xl font-black text-slate-950 dark:text-white">No workspace assigned</h1>
      <p className="mt-2 text-sm font-semibold text-slate-500 dark:text-slate-400">Admin se workspace ya page permission assign karwani hogi.</p>
    </div>
  </div>
)

const limitNumericValueToThreeDecimals = (value) => {
  if (!value) return value
  const cleanValue = String(value).replace(/[eE+]/g, '')
  const sign = cleanValue.startsWith('-') ? '-' : ''
  const unsigned = sign ? cleanValue.slice(1) : cleanValue
  const [whole, ...decimalParts] = unsigned.split('.')
  if (!decimalParts.length) return `${sign}${whole}`
  return `${sign}${whole}.${decimalParts.join('').slice(0, 3)}`
}

const shouldLimitNumericInput = (element) => (
  element instanceof HTMLInputElement &&
  element.type === 'number' &&
  element.dataset.decimalUnlimited !== 'true'
)

const DashboardEntry = () => {
  const { user } = useSelector(s => s.auth)
  if (user && user.role !== 'ADMIN' && !hasDashboardAccess(user)) {
    const fallbackRoute = getFirstAccessibleRoute(user)
    return fallbackRoute ? <Navigate to={fallbackRoute} replace /> : <NoAccess />
  }
  return <Dashboard />
}

const ModuleDashboardRoute = ({ dashboardModule, fallbackModules = [], children }) => {
  const { user } = useSelector(s => s.auth)
  if (!user || canReadModule(user, dashboardModule)) return children
  const fallbackRoute = getFirstAccessibleRoute(user, fallbackModules)
  return fallbackRoute ? <Navigate to={fallbackRoute} replace /> : <Navigate to="/" replace />
}

const ProtectedRoute = ({ children, roles, module }) => {
  const { user, token } = useSelector(s => s.auth)
  if (!token) return <Navigate to="/login" replace />
  
  if (user) {
    if (user.role === 'ADMIN') return children;
    if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />
    
    if (module) {
      const hasAccess = canReadModule(user, module);
      if (!hasAccess) return <Navigate to="/" replace />
    }
  }
  
  return children
}

export default function App() {
  const dispatch = useDispatch()
  const { token } = useSelector(s => s.auth)

  useEffect(() => {
    const theme = localStorage.getItem('theme')
    document.documentElement.classList.toggle('dark', theme !== 'light')
  }, [])

  useEffect(() => {
    const handleBeforeInput = (event) => {
      const input = event.target
      if (!shouldLimitNumericInput(input) || !event.data) return
      const start = input.selectionStart ?? input.value.length
      const end = input.selectionEnd ?? input.value.length
      const nextValue = `${input.value.slice(0, start)}${event.data}${input.value.slice(end)}`
      if (limitNumericValueToThreeDecimals(nextValue) !== nextValue.replace(/[eE+]/g, '')) {
        event.preventDefault()
      }
    }

    const handleInput = (event) => {
      const input = event.target
      if (!shouldLimitNumericInput(input)) return
      const limited = limitNumericValueToThreeDecimals(input.value)
      if (limited !== input.value) input.value = limited
    }

    document.addEventListener('beforeinput', handleBeforeInput, true)
    document.addEventListener('input', handleInput, true)
    return () => {
      document.removeEventListener('beforeinput', handleBeforeInput, true)
      document.removeEventListener('input', handleInput, true)
    }
  }, [])

  useEffect(() => { 
    let cancelled = false
    if (token) {
      dispatch(fetchMe())
      import('./services/socket').then(({ connectSocket }) => {
        if (!cancelled) connectSocket(token)
      })
    } else {
      import('./services/socket').then(({ disconnectSocket }) => disconnectSocket())
    }
    return () => { cancelled = true }
  }, [token])

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Toaster position="top-right" toastOptions={{ duration: 3000 }} />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route index element={<DashboardEntry />} />
          <Route path="profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          
          {/* HR */}
          <Route path="hr" element={<ModuleDashboardRoute dashboardModule="dashboard_hr" fallbackModules={MODULE_FALLBACKS.hr}><HRModuleDashboard /></ModuleDashboardRoute>} />
          <Route path="hr/employees"      element={<ProtectedRoute module="hr_employees"><Employees /></ProtectedRoute>} />
          <Route path="hr/departments"    element={<ProtectedRoute module="hr_departments"><Departments /></ProtectedRoute>} />
          <Route path="hr/designations"   element={<ProtectedRoute module="hr_designations"><Designations /></ProtectedRoute>} />
          <Route path="hr/categories"     element={<ProtectedRoute module="hr_categories"><EmployeeCategories /></ProtectedRoute>} />
          <Route path="hr/attendance"     element={<ProtectedRoute module="hr_attendance"><Attendance /></ProtectedRoute>} />
          <Route path="hr/attendance-history" element={<ProtectedRoute module="hr_attendance"><AttendanceHistory /></ProtectedRoute>} />
          <Route path="hr/salary-slips"   element={<ProtectedRoute module="hr_salary_slips"><SalarySlips /></ProtectedRoute>} />
          <Route path="hr/salary-records" element={<ProtectedRoute module="hr_salary_slips"><SalaryRecords /></ProtectedRoute>} />
          <Route path="hr/advances"       element={<ProtectedRoute module="hr_advances"><EmployeeAdvances /></ProtectedRoute>} />
          <Route path="hr/recruitment"    element={<ProtectedRoute module="hr_recruitment"><Recruitment /></ProtectedRoute>} />
          <Route path="hr/leave"          element={<ProtectedRoute module="hr_leaves"><LeaveManagement /></ProtectedRoute>} />
          <Route path="hr/performance"    element={<ProtectedRoute roles={['ADMIN']} module="hr_performance"><Performance /></ProtectedRoute>} />
          <Route path="hr/training"       element={<ProtectedRoute module="hr_training"><Training /></ProtectedRoute>} />
          <Route path="hr/exit"           element={<ProtectedRoute module="hr_exit"><ExitManagement /></ProtectedRoute>} />
          <Route path="hr/ess-portal"     element={<ProtectedRoute module="hr_ess"><ESSPortal /></ProtectedRoute>} />

          {/* Gate Entry */}
          <Route path="gate" element={<ModuleDashboardRoute dashboardModule="dashboard_gate" fallbackModules={MODULE_FALLBACKS.gate}><GateDashboard /></ModuleDashboardRoute>} />
          <Route path="gate/inward"   element={<ProtectedRoute module="gate_inward"><InwardGatePass /></ProtectedRoute>} />
          <Route path="gate/outward"  element={<ProtectedRoute module="gate_outward"><OutwardGatePass /></ProtectedRoute>} />
          <Route path="gate/visitor"  element={<ProtectedRoute module="gate_visitor"><VisitorPass /></ProtectedRoute>} />
          <Route path="gate/employee" element={<ProtectedRoute module="gate_employee"><EmployeeGatePass /></ProtectedRoute>} />
          
          {/* Purchase */}
          <Route path="purchase" element={<ModuleDashboardRoute dashboardModule="dashboard_purchase" fallbackModules={MODULE_FALLBACKS.purchase}><PurchaseModuleDashboard /></ModuleDashboardRoute>} />
          <Route path="purchase/indent"         element={<ProtectedRoute module="purchase_indent"><Indents /></ProtectedRoute>} />
          <Route path="purchase/indent/create"  element={<ProtectedRoute module="purchase_indent"><CreateIndent /></ProtectedRoute>} />
          <Route path="purchase/indent/approvals" element={<ProtectedRoute module="purchase_indent_approval"><IndentApprovals /></ProtectedRoute>} />
          <Route path="purchase/orders/create"  element={<ProtectedRoute module="purchase_orders"><CreatePurchaseOrder /></ProtectedRoute>} />
          <Route path="purchase/orders"         element={<ProtectedRoute module="purchase_orders"><PurchaseOrders /></ProtectedRoute>} />
          <Route path="purchase/quotation-comparison" element={<ProtectedRoute module="purchase_quotation_comparison"><QuotationComparison /></ProtectedRoute>} />
          <Route path="purchase/tracking"       element={<ProtectedRoute module="purchase_tracking"><PurchaseTracking /></ProtectedRoute>} />
          <Route path="purchase/gate-pass"      element={<ProtectedRoute module="purchase_gate_pass"><PurchaseGatePass /></ProtectedRoute>} />
          <Route path="purchase/grn"            element={<ProtectedRoute module="purchase_grn"><GRN /></ProtectedRoute>} />
          <Route path="purchase/bills"          element={<ProtectedRoute module="purchase_bills"><PurchaseBills /></ProtectedRoute>} />
          <Route path="purchase/returns"        element={<ProtectedRoute module="purchase_returns"><PurchaseReturns /></ProtectedRoute>} />
          
          {/* SAP Integration */}
          <Route path="purchase/sap-report/:reportName" element={<ProtectedRoute module="sap_reports"><DynamicReport /></ProtectedRoute>} />

          {/* Sales */}
          <Route path="sales" element={<ModuleDashboardRoute dashboardModule="dashboard_sales" fallbackModules={MODULE_FALLBACKS.sales}><SalesDashboard /></ModuleDashboardRoute>} />
          <Route path="sales/orders" element={<ProtectedRoute module="sales_orders"><SalesOrders /></ProtectedRoute>} />
          <Route path="sales/approval" element={<ProtectedRoute module="sales_orders"><SalesWorkflow mode="approval" /></ProtectedRoute>} />
          <Route path="sales/scheduling" element={<ProtectedRoute module="sales_orders"><SalesWorkflow mode="scheduling" /></ProtectedRoute>} />
          <Route path="sales/print" element={<ProtectedRoute module="sales_orders"><SalesWorkflow mode="print" /></ProtectedRoute>} />
          <Route path="sales/packing" element={<ProtectedRoute module="sales_orders"><SalesWorkflow mode="packing" /></ProtectedRoute>} />
          <Route path="sales/labels" element={<ProtectedRoute module="sales_orders"><SalesWorkflow mode="labels" /></ProtectedRoute>} />
          <Route path="sales/dispatch" element={<ProtectedRoute module="sales_orders"><SalesWorkflow mode="dispatch" /></ProtectedRoute>} />
          <Route path="sales/tracking" element={<ProtectedRoute module="sales_orders"><SalesWorkflow mode="tracking" /></ProtectedRoute>} />

          {/* Costing */}
          <Route path="costing" element={<ProtectedRoute module="sales_costing"><CostingDashboard /></ProtectedRoute>} />
          <Route path="costing/jobs" element={<ProtectedRoute module="sales_costing"><CostingJobs /></ProtectedRoute>} />

          {/* Masters */}
          <Route path="masters" element={<ModuleDashboardRoute dashboardModule="dashboard_masters" fallbackModules={MODULE_FALLBACKS.masters}><MastersDashboard /></ModuleDashboardRoute>} />
          <Route path="masters/vendors"       element={<Navigate to="/partners/vendors" replace />} />
          <Route path="masters/items" caseSensitive element={<ProtectedRoute module="masters_items"><Items /></ProtectedRoute>} />
          <Route path="masters/categories"   element={<ProtectedRoute module="masters_items"><Categories /></ProtectedRoute>} />
          <Route path="masters/raw-materials" element={<ProtectedRoute module="masters_raw_materials"><RawMaterials /></ProtectedRoute>} />
          <Route path="masters/semi-finished" element={<ProtectedRoute module="masters_semi_finished"><SemiFinished /></ProtectedRoute>} />
          <Route path="masters/finished"      element={<ProtectedRoute module="masters_finished_goods"><FinishedGoods /></ProtectedRoute>} />
          <Route path="masters/other-items"   element={<ProtectedRoute module="masters_items"><OtherItemsMaster /></ProtectedRoute>} />
          {/* Legacy redirects to consolidated Other Items Master */}
          <Route path="masters/consumables"   element={<Navigate to="/masters/other-items?type=CONSUMABLE" replace />} />
          <Route path="masters/fixed-assets"  element={<Navigate to="/masters/other-items?type=FIXED_ASSET" replace />} />
          <Route path="masters/tools-fixtures" element={<Navigate to="/masters/other-items?type=TOOLS_FIXTURES" replace />} />
          <Route path="masters/measurement-instruments" element={<Navigate to="/masters/other-items?type=MEASUREMENT_INSTRUMENT" replace />} />
          <Route path="masters/service-items" element={<Navigate to="/masters/other-items?type=SERVICE_ITEM" replace />} />
          <Route path="masters/packing-materials" element={<Navigate to="/masters/other-items?type=PACKING_MATERIAL" replace />} />
          <Route path="masters/repair-maintenance" element={<Navigate to="/masters/other-items?type=REPAIR_MAINTENANCE" replace />} />
          <Route path="masters/cnc-tooling" element={<Navigate to="/masters/other-items?type=CNC_TOOLING" replace />} />
          <Route path="masters/vmc-tooling" element={<Navigate to="/masters/other-items?type=VMC_TOOLING" replace />} />
          <Route path="masters/tooling" element={<Navigate to="/masters/other-items?type=TOOLING" replace />} />
          <Route path="masters/wastage-scrap" element={<Navigate to="/masters/other-items?type=WASTAGE_SCRAP" replace />} />
          <Route path="masters/terms"         element={<ProtectedRoute module="masters_terms"><Terms /></ProtectedRoute>} />
          <Route path="masters/units"         element={<ProtectedRoute module="masters_units"><Units /></ProtectedRoute>} />
          <Route path="masters/gst"           element={<ProtectedRoute module="masters_gst"><GSTRates /></ProtectedRoute>} />
          <Route path="masters/countries"     element={<ProtectedRoute module="masters_countries"><Country /></ProtectedRoute>} />
          <Route path="masters/states"        element={<ProtectedRoute module="masters_states"><State /></ProtectedRoute>} />
          <Route path="masters/cities"        element={<ProtectedRoute module="masters_cities"><City /></ProtectedRoute>} />

          {/* Inventory */}
          <Route path="inventory" element={<ModuleDashboardRoute dashboardModule="dashboard_inventory" fallbackModules={MODULE_FALLBACKS.inventory}><InventoryDashboard /></ModuleDashboardRoute>} />
          <Route path="inventory/stores"   element={<ProtectedRoute module="inventory_stores"><Stores /></ProtectedRoute>} />
          <Route path="inventory/products" element={<ProtectedRoute module="inventory_products"><Products /></ProtectedRoute>} />
          <Route path="inventory/artifacts/raw-materials" element={<ProtectedRoute module="inventory_products"><Products itemType="RAW_MATERIAL" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/semi-finished" element={<ProtectedRoute module="inventory_products"><Products itemType="SEMI_FINISHED" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/finished-goods" element={<ProtectedRoute module="inventory_products"><Products itemType="FINISHED" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/consumables" element={<ProtectedRoute module="inventory_products"><Products itemType="CONSUMABLE" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/fixed-assets" element={<ProtectedRoute module="inventory_products"><Products itemType="FIXED_ASSET" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/tools-fixtures" element={<ProtectedRoute module="inventory_products"><Products itemType="TOOLS_FIXTURES" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/measurement-instruments" element={<ProtectedRoute module="inventory_products"><Products itemType="MEASUREMENT_INSTRUMENT" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/service-items" element={<ProtectedRoute module="inventory_products"><Products itemType="SERVICE_ITEM" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/packing-materials" element={<ProtectedRoute module="inventory_products"><Products itemType="PACKING_MATERIAL" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/repair-maintenance" element={<ProtectedRoute module="inventory_products"><Products itemType="REPAIR_MAINTENANCE" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/cnc-tooling" element={<ProtectedRoute module="inventory_products"><Products itemType="CNC_TOOLING" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/vmc-tooling" element={<ProtectedRoute module="inventory_products"><Products itemType="VMC_TOOLING" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/tooling" element={<ProtectedRoute module="inventory_products"><Products itemType="TOOLING" /></ProtectedRoute>} />
          <Route path="inventory/artifacts/wastage-scrap" element={<ProtectedRoute module="inventory_products"><Products itemType="WASTAGE_SCRAP" /></ProtectedRoute>} />
          <Route path="inventory/item-opening" element={<ProtectedRoute module="inventory_item_opening"><ItemOpening /></ProtectedRoute>} />
          <Route path="inventory/floor-stock" element={<ProtectedRoute module="inventory_floor_stock"><ItemOpening floorOnly /></ProtectedRoute>} />
          <Route path="inventory/raw-material-stock" element={<ProtectedRoute module="inventory_raw_stock"><StockByType type="raw-material" /></ProtectedRoute>} />
          <Route path="inventory/semi-finished-stock" element={<ProtectedRoute module="inventory_semi_finished_stock"><StockByType type="semi-finished" /></ProtectedRoute>} />
          <Route path="inventory/finished-goods-stock" element={<ProtectedRoute module="inventory_finished_stock"><StockByType type="finished-goods" /></ProtectedRoute>} />
          <Route path="inventory/other-items-stock" element={<ProtectedRoute module="inventory_other_stock"><StockByType type="other-items" /></ProtectedRoute>} />
          <Route path="inventory/stock-requests" element={<ProtectedRoute module="inventory_movements"><StockRequestApprovals /></ProtectedRoute>} />
          <Route path="inventory/movements/in" element={<ProtectedRoute module="inventory_movements"><StockMovements mode="IN" /></ProtectedRoute>} />
          <Route path="inventory/movements/out" element={<ProtectedRoute module="inventory_movements"><StockMovements mode="OUT" /></ProtectedRoute>} />
          <Route path="inventory/movements" element={<ProtectedRoute module="inventory_movements"><StockMovements /></ProtectedRoute>} />
          <Route path="purchase/incoming-inspection" element={<Navigate to="/qc/incoming-inspection" replace />} />

          {/* QC */}
          <Route path="qc" element={<ModuleDashboardRoute dashboardModule="dashboard_qc" fallbackModules={MODULE_FALLBACKS.qc}><QCDashboard /></ModuleDashboardRoute>} />
          <Route path="qc/incoming-inspection" element={<ProtectedRoute module="qc_raw_material"><IncomingInspectionPage /></ProtectedRoute>} />
          <Route path="qc/raw-material"  element={<Navigate to="/qc/incoming-inspection" replace />} />
          <Route path="qc/semi-finished" element={<ProtectedRoute module="qc_semi_finished"><QCSemiFinished /></ProtectedRoute>} />
          <Route path="qc/process"       element={<ProtectedRoute module="qc_process"><QCProcess /></ProtectedRoute>} />
          <Route path="qc/final"         element={<ProtectedRoute module="qc_final"><QCFinal /></ProtectedRoute>} />
          <Route path="qc/parameters"    element={<ProtectedRoute module="qc_parameters"><QCParameters /></ProtectedRoute>} />
          <Route path="qc/item-standards" element={<ProtectedRoute module="qc_parameters"><ItemQCStandards /></ProtectedRoute>} />

          {/* Manufacturing */}
          <Route path="manufacturing" element={<ModuleDashboardRoute dashboardModule="dashboard_manufacturing" fallbackModules={MODULE_FALLBACKS.manufacturing}><ManufacturingDashboard /></ModuleDashboardRoute>} />
          <Route path="manufacturing/bom"           element={<ProtectedRoute module="manufacturing_bom"><BOMManagement /></ProtectedRoute>} />
          <Route path="manufacturing/work-orders"   element={<ProtectedRoute module="manufacturing_work_orders"><WorkOrders /></ProtectedRoute>} />
          <Route path="manufacturing/formula-reviews" element={<ProtectedRoute module="manufacturing_work_orders"><FormulaReviews /></ProtectedRoute>} />
          <Route path="manufacturing/job-card"      element={<ProtectedRoute module="manufacturing_job_card"><JobCard /></ProtectedRoute>} />
          <Route path="manufacturing/material-issue" element={<ProtectedRoute module="manufacturing_material_issue"><MaterialIssue /></ProtectedRoute>} />
          <Route path="manufacturing/issue-history" element={<ProtectedRoute module="manufacturing_material_issue"><IssueHistory /></ProtectedRoute>} />
          <Route path="manufacturing/demand"        element={<ProtectedRoute module="manufacturing_work_orders"><ProductionDemand /></ProtectedRoute>} />
          <Route path="manufacturing/process-qc"    element={<ProtectedRoute module="qc_process"><ProcessQC /></ProtectedRoute>} />
          <Route path="manufacturing/output"        element={<ProtectedRoute module="manufacturing_output"><ProductionOutput /></ProtectedRoute>} />
          <Route path="manufacturing/conversion"    element={<ProtectedRoute module="manufacturing_sfg"><SFGConversion /></ProtectedRoute>} />

          {/* Maintenance */}
          <Route path="maintenance" element={<ModuleDashboardRoute dashboardModule="dashboard_maintenance" fallbackModules={MODULE_FALLBACKS.maintenance}><MaintenanceDashboard /></ModuleDashboardRoute>} />
          <Route path="maintenance/machines"   element={<ProtectedRoute module="maintenance_machines"><MachineMaster /></ProtectedRoute>} />
          <Route path="maintenance/breakdowns" element={<ProtectedRoute module="maintenance_breakdowns"><BreakdownReports /></ProtectedRoute>} />

          {/* Continuous Improvement */}
          <Route path="ci" element={<ProtectedRoute module="ci_checklists"><CIDashboard /></ProtectedRoute>} />
          <Route path="ci/checklists" element={<ProtectedRoute module="ci_checklists"><ChecklistMaster /></ProtectedRoute>} />
          <Route path="ci/kaizens"    element={<ProtectedRoute module="ci_kaizens"><KaizenMaster /></ProtectedRoute>} />
          <Route path="ci/pokayokes"  element={<ProtectedRoute module="ci_pokayokes"><PokaYokeMaster /></ProtectedRoute>} />

          {/* Partners & Masters */}
          <Route path="partners/vendors"      element={<ProtectedRoute module="partners_vendors"><VendorList /></ProtectedRoute>} />
          <Route path="partners/customers"    element={<ProtectedRoute module="partners_customers"><CustomerList /></ProtectedRoute>} />
          <Route path="partners/unified"      element={<ProtectedRoute module="partners_groups"><PartnerConsolidated /></ProtectedRoute>} />
          <Route path="partners/master"       element={<ProtectedRoute module="partners_groups"><MasterRegistry /></ProtectedRoute>} />
          <Route path="partners/groups"       element={<ProtectedRoute module="partners_groups"><GroupMaster /></ProtectedRoute>} />
          <Route path="partners/logistics"    element={<ProtectedRoute module="partners_transporters"><TransportersMaster /></ProtectedRoute>} />

          {/* Admin & Other */}
          <Route path="reports"     element={<ProtectedRoute module="reports"><Reports /></ProtectedRoute>} />
          <Route path="admin"       element={<ProtectedRoute roles={['ADMIN']}><AdminDashboard /></ProtectedRoute>} />
          <Route path="admin/users" element={<ProtectedRoute module="admin_users"><Users /></ProtectedRoute>} />
          <Route path="admin/audit-logs" element={<ProtectedRoute roles={['ADMIN']}><AuditLogs /></ProtectedRoute>} />
          <Route path="admin/attendance-delete-audit" element={<Navigate to="/admin/audit-logs" replace />} />
          <Route path="admin/tasks" element={<ProtectedRoute module="admin_tasks"><TaskModuleDashboard /></ProtectedRoute>} />
          <Route path="admin/tasks/dashboard" element={<ProtectedRoute module="admin_tasks"><TaskModuleDashboard /></ProtectedRoute>} />
          <Route path="admin/tasks/:categoryParam" element={<ProtectedRoute module="admin_tasks"><TaskMaster /></ProtectedRoute>} />
          <Route path="admin/tasks/board" element={<ProtectedRoute module="admin_tasks"><TaskMaster /></ProtectedRoute>} />
          <Route path="admin/tasks/board/:categoryParam" element={<ProtectedRoute module="admin_tasks"><TaskMaster /></ProtectedRoute>} />
          <Route path="tasks" element={<ProtectedRoute module="admin_tasks"><TaskModuleDashboard /></ProtectedRoute>} />
          <Route path="tasks/dashboard" element={<ProtectedRoute module="admin_tasks"><TaskModuleDashboard /></ProtectedRoute>} />
          <Route path="tasks/:categoryParam" element={<ProtectedRoute module="admin_tasks"><TaskMaster /></ProtectedRoute>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      {import.meta.env.DEV && <Agentation endpoint="http://localhost:4747" />}
    </BrowserRouter>
  )
}
