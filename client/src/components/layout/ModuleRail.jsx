import { useEffect, useMemo, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import {
  Activity,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Award,
  BadgeIndianRupee,
  BadgeCheck,
  BarChart3,
  Box,
  Boxes,
  Briefcase,
  BriefcaseBusiness,
  Building2,
  Calculator,
  CalendarRange,
  CalendarDays,
  ChartNoAxesCombined,
  CheckSquare,
  ClipboardList,
  ContactRound,
  Cpu,
  Database,
  Factory,
  FileText,
  Flag,
  FlaskConical,
  FolderKanban,
  Gauge,
  GitCompareArrows,
  Globe,
  GraduationCap,
  History,
  IdCard,
  LayoutDashboard,
  Landmark,
  Lightbulb,
  Link2,
  LogOut,
  Microscope,
  Package,
  Paperclip,
  PackagePlus,
  PackageCheck,
  ReceiptText,
  Repeat2,
  RotateCcw,
  ScanLine,
  Settings2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Tag,
  Terminal,
  TrendingUp,
  Truck,
  User,
  UserCog,
  UserPlus,
  UserRoundCheck,
  UsersRound,
  Wallet,
  Warehouse,
  Wrench,
  Users
} from 'lucide-react'
import { hasMultipleDashboardAccess } from '../../utils/dashboardAccess'
import { hasModuleRead } from '../../utils/moduleAliases'

const moduleRails = [
  {
    prefix: '/',
    queryView: 'user',
    title: 'Employee Self Service',
    home: '/?view=user',
    dashboardModule: 'dashboard_user',
    icon: UserRoundCheck,
    items: [
      { to: '/hr/ess-portal', label: 'ESS Portal', module: 'hr_ess', icon: User },
      { to: '/hr/leave', label: 'Leave Requests', module: 'hr_leaves', icon: CalendarRange },
      { to: '/hr/advances', label: 'Advance Requests', module: 'hr_advances', icon: TrendingUp },
      { to: '/gate/employee', label: 'Employee Gate Pass', module: 'gate_employee', icon: ShieldCheck },
      { to: '/tasks/dashboard', label: 'My Tasks', module: 'admin_tasks', icon: FolderKanban }
    ]
  },
  {
    prefix: '/',
    exact: true,
    title: 'Enterprise Command Center',
    home: '/',
    homeModule: 'dashboard_main',
    icon: LayoutDashboard,
    hideRailChildren: true,
    items: [
      { to: '/?view=user', label: 'Employee Self Service', module: 'dashboard_user', icon: UserRoundCheck },
      { to: '/hr', label: 'People & Payroll Suite', module: 'dashboard_hr', icon: Users },
      { to: '/purchase', label: 'Procurement Control', module: 'dashboard_purchase', icon: ShoppingCart },
      { to: '/sales', label: 'Sales Operations', module: 'dashboard_sales', icon: TrendingUp },
      { to: '/inventory', label: 'Inventory Control', module: 'dashboard_inventory', icon: Package },
      { to: '/manufacturing', label: 'Manufacturing Control', module: 'dashboard_manufacturing', icon: Factory },
      { to: '/qc', label: 'Quality Assurance', module: 'dashboard_qc', icon: Microscope },
      { to: '/gate', label: 'Gate & Access Control', module: 'dashboard_gate', icon: Shield },
      { to: '/maintenance', label: 'Maintenance Control', module: 'dashboard_maintenance', icon: Wrench },
      { to: '/masters', label: 'Master Data Center', module: 'dashboard_masters', icon: Boxes },
      { to: '/admin/tasks', label: 'Work Management', module: 'admin_tasks', icon: FolderKanban }
    ]
  },
  {
    prefix: '/admin/tasks',
    title: 'Task Management',
    home: '/admin/tasks',
    icon: FolderKanban,
    items: [
      { to: '/admin/tasks/all', label: 'All Tasks Board', module: 'admin_tasks', icon: FolderKanban },
      { to: '/admin/tasks/daily', label: 'Daily Ops', module: 'admin_tasks', icon: Briefcase },
      { to: '/admin/tasks/meeting', label: 'Meetings', module: 'admin_tasks', icon: Users },
      { to: '/admin/tasks/legal', label: 'Legal Records', module: 'admin_tasks', icon: Flag },
      { to: '/admin/tasks/notice', label: 'Notices', module: 'admin_tasks', icon: Paperclip }
    ]
  },
  {
    prefix: '/admin',
    title: 'Admin Control',
    home: '/admin',
    icon: ShieldCheck,
    items: [
      { to: '/admin', label: 'Admin Dashboard', module: 'admin_dashboard', icon: ShieldCheck },
      { to: '/admin/users', label: 'Access Matrix', module: 'admin_users', icon: UserCog },
      { to: '/admin/audit-logs', label: 'Audit Register', module: 'admin_audit_logs', icon: ShieldAlert },
      { to: '/admin/tasks', label: 'Task Management', module: 'admin_tasks', icon: CheckSquare }
    ]
  },
  {
    prefix: '/tasks',
    title: 'Productivity',
    home: '/tasks/dashboard',
    icon: FolderKanban,
    items: [
      { to: '/tasks/dashboard', label: 'Command Center', module: 'admin_tasks', icon: FolderKanban },
      { to: '/tasks/all', label: 'All Tasks Board', module: 'admin_tasks', icon: CheckSquare }
    ]
  },
  {
    prefix: '/hr',
    hubView: 'hr',
    title: 'People & Payroll Suite',
    home: '/hr',
    icon: Users,
    items: [
      { to: '/hr', label: 'People Dashboard', module: 'dashboard_hr', icon: Users },
      { to: '/hr/employees', label: 'Employee Master', module: 'hr_employees', icon: ShieldCheck },
      { to: '/hr/departments', label: 'Department Master', module: 'hr_departments', icon: Building2 },
      { to: '/hr/designations', label: 'Designation Master', module: 'hr_designations', icon: Award },
      { to: '/hr/categories', label: 'Category Master', module: 'hr_categories', icon: Tag },
      { to: '/hr/attendance', label: 'Attendance Entry', module: 'hr_attendance', icon: Activity },
      { to: '/hr/attendance-history', label: 'Attendance History', module: 'hr_attendance', icon: Activity },
      { to: '/hr/salary-slips', label: 'Generate Salary Slip', module: 'hr_salary_slips', icon: Calculator },
      { to: '/hr/salary-records', label: 'Salary History', module: 'hr_salary_slips', icon: Landmark },
      { to: '/hr/advances', label: 'Employee Advances', module: 'hr_advances', icon: Wallet },
      { to: '/hr/recruitment', label: 'Recruitment', module: 'hr_recruitment', icon: Briefcase },
      { to: '/hr/leave', label: 'Leave Management', module: 'hr_leaves', icon: CalendarRange },
      { to: '/hr/performance', label: 'Performance', module: 'hr_performance', icon: TrendingUp, adminOnly: true },
      { to: '/hr/training', label: 'Training', module: 'hr_training', icon: GraduationCap },
      { to: '/hr/exit', label: 'Exit Management', module: 'hr_exit', icon: LogOut },
      { to: '/hr/ess-portal', label: 'ESS Portal', module: 'hr_ess', icon: User }
    ]
  },
  {
    prefix: '/purchase',
    hubView: 'purchase',
    title: 'Procurement Control',
    home: '/purchase',
    icon: ShoppingCart,
    items: [
      { to: '/purchase', label: 'Procurement Dashboard', module: 'dashboard_purchase', icon: ShoppingCart },
      { to: '/purchase/indent', label: 'Material Acquisition', module: 'purchase_indent', icon: FileText },
      { to: '/purchase/indent/approvals', label: 'Indent Approval Desk', module: 'purchase_indent_approval', icon: BadgeCheck },
      { to: '/purchase/orders', label: 'Purchase Order Registry', module: 'purchase_orders', icon: ShoppingCart },
      { to: '/purchase/quotation-comparison', label: 'Quotation Comparison', module: 'purchase_quotation_comparison', icon: GitCompareArrows },
      { to: '/purchase/tracking', label: 'PO Tracker', module: 'purchase_tracking', icon: Truck },
      { to: '/purchase/gate-pass', label: 'Purchase Gate Pass', module: 'purchase_gate_pass', icon: ScanLine },
      { to: '/purchase/grn', label: 'GRN', module: 'purchase_grn', icon: ClipboardList },
      { to: '/purchase/bills', label: 'Vendor Bills', module: 'purchase_bills', icon: ReceiptText },
      { to: '/purchase/returns', label: 'Purchase Returns', module: 'purchase_returns', icon: RotateCcw }
    ]
  },
  {
    prefix: '/inventory',
    hubView: 'inventory',
    title: 'Inventory Control',
    home: '/inventory',
    icon: Package,
    items: [
      { to: '/inventory', label: 'Inventory Dashboard', module: 'dashboard_inventory', icon: Package },
      { to: '/inventory/stores', label: 'Store Setup', module: 'inventory_stores', icon: Warehouse },
      { to: '/inventory/products', label: 'Current Stock', module: 'inventory_products', icon: Box },
      { to: '/inventory/item-opening', label: 'Item Opening', module: 'inventory_item_opening', icon: PackagePlus },
      { to: '/inventory/floor-stock', label: 'Floor Stock Opening', module: 'inventory_floor_stock', icon: Factory },
      { to: '/inventory/raw-material-stock', label: 'Raw Material Stock', module: 'inventory_raw_stock', icon: Package },
      { to: '/inventory/semi-finished-stock', label: 'Semi Finished Stock', module: 'inventory_semi_finished_stock', icon: Boxes },
      { to: '/inventory/finished-goods-stock', label: 'Finished Goods Stock', module: 'inventory_finished_stock', icon: PackageCheck },
      { to: '/inventory/stock-requests', label: 'Stock Requests', module: 'inventory_movements', icon: ClipboardList },
      { to: '/inventory/movements/in', label: 'Stock IN', module: 'inventory_movements', icon: ArrowDownLeft },
      { to: '/inventory/movements/out', label: 'Stock OUT', module: 'inventory_movements', icon: ArrowUpRight },
      { to: '/inventory/movements', label: 'Stock Ledger', module: 'inventory_movements', icon: ArrowLeftRight }
    ]
  },
  {
    prefix: '/masters',
    hubView: 'masters',
    title: 'Master Data Center',
    home: '/masters',
    icon: Boxes,
    items: [
      { to: '/masters', label: 'Master Data Dashboard', module: 'dashboard_masters', icon: Boxes },
      { to: '/masters/items', label: 'Item Master', module: 'masters_items', icon: Package },
      { to: '/masters/units', label: 'Units of Measure', module: 'masters_units', icon: ClipboardList },
      { to: '/masters/gst', label: 'GST Rates', module: 'masters_gst', icon: Calculator },
      { to: '/masters/raw-materials', label: 'Raw Materials', module: 'masters_raw_materials', icon: Package },
      { to: '/masters/semi-finished', label: 'Semi Finished', module: 'masters_semi_finished', icon: Package },
      { to: '/masters/finished', label: 'Finished Goods', module: 'masters_finished_goods', icon: Package },
      { to: '/masters/consumables', label: 'Consumables', module: 'masters_consumables', icon: Package },
      { to: '/masters/fixed-assets', label: 'Fixed Assets', module: 'masters_fixed_assets', icon: Factory },
      { to: '/masters/tools-fixtures', label: 'Tools & Fixtures', module: 'masters_tools_fixtures', icon: Wrench },
      { to: '/masters/measurement-instruments', label: 'Measurement Instruments', module: 'masters_measurement_instruments', icon: Gauge },
      { to: '/masters/service-items', label: 'Service Items', module: 'masters_service_items', icon: ShieldCheck },
      { to: '/masters/packing-materials', label: 'Packing Material', module: 'masters_packing_materials', icon: PackagePlus },
      { to: '/masters/repair-maintenance', label: 'Repair & Maintenance', module: 'masters_repair_maintenance', icon: Wrench },
      { to: '/masters/cnc-tooling', label: 'CNC Tooling', module: 'masters_cnc_tooling', icon: Cpu },
      { to: '/masters/vmc-tooling', label: 'VMC Tooling', module: 'masters_vmc_tooling', icon: Cpu },
      { to: '/masters/tooling', label: 'Tooling', module: 'masters_tooling', icon: Tag },
      { to: '/masters/wastage-scrap', label: 'Wastage & Scrap', module: 'masters_wastage_scrap', icon: RotateCcw },
      { to: '/masters/terms', label: 'Terms', module: 'masters_terms', icon: FileText },
      { to: '/masters/countries', label: 'Countries', module: 'masters_countries', icon: Globe },
      { to: '/masters/states', label: 'States', module: 'masters_states', icon: Flag },
      { to: '/masters/cities', label: 'Cities', module: 'masters_cities', icon: Building2 }
    ]
  },
  {
    prefix: '/gate',
    hubView: 'gate',
    title: 'Gate & Access Control',
    home: '/gate',
    icon: Shield,
    items: [
      { to: '/gate', label: 'Gate Control Dashboard', module: 'dashboard_gate', icon: Shield },
      { to: '/gate/inward', label: 'Material Inward', module: 'gate_inward', icon: Truck },
      { to: '/gate/outward', label: 'Material Outward', module: 'gate_outward', icon: LogOut },
      { to: '/gate/visitor', label: 'Visitor Register', module: 'gate_visitor', icon: UserPlus },
      { to: '/gate/employee', label: 'Employee Gate Pass', module: 'gate_employee', icon: ShieldCheck }
    ]
  },
  {
    prefix: '/manufacturing',
    hubView: 'manufacturing',
    title: 'Manufacturing Control',
    home: '/manufacturing',
    icon: Factory,
    items: [
      { to: '/manufacturing', label: 'Manufacturing Dashboard', module: 'dashboard_manufacturing', icon: Factory },
      { to: '/manufacturing/bom', label: 'Recipe / BOM', module: 'manufacturing_bom', icon: FlaskConical },
      { to: '/manufacturing/work-orders', label: 'Production Work Order', module: 'manufacturing_work_orders', icon: ClipboardList },
      { to: '/manufacturing/formula-reviews', label: 'Lab Formula Reviews', module: 'manufacturing_work_orders', icon: GitCompareArrows },
      { to: '/manufacturing/demand', label: 'Production Demand', module: 'manufacturing_work_orders', icon: Activity },
      { to: '/manufacturing/job-card', label: 'Job Route Card', module: 'manufacturing_job_card', icon: Cpu },
      { to: '/manufacturing/material-issue', label: 'Issue Slip', module: 'manufacturing_material_issue', icon: PackageCheck },
      { to: '/manufacturing/issue-history', label: 'Issue History', module: 'manufacturing_material_issue', icon: History },
      { to: '/manufacturing/process-qc', label: 'Process QC', module: 'qc_process', icon: Star },
      { to: '/manufacturing/output', label: 'Output Recording', module: 'manufacturing_output', icon: Factory },
      { to: '/manufacturing/conversion', label: 'Stock Conversion', module: 'manufacturing_sfg', icon: Repeat2 }
    ]
  },
  {
    prefix: '/costing',
    title: 'Costing',
    home: '/costing',
    icon: Calculator,
    items: [
      { to: '/costing', label: 'Costing Dashboard', module: 'sales_costing', icon: Calculator },
      { to: '/costing/jobs', label: 'Costing Register', module: 'sales_costing', icon: FileText }
    ]
  },
  {
    prefix: '/qc',
    title: 'Quality Assurance',
    home: '/qc',
    icon: Microscope,
    items: [
      { to: '/qc', label: 'Quality Dashboard', module: 'dashboard_qc', icon: Microscope },
      { to: '/qc/incoming-inspection', label: 'Incoming Inspection', module: 'qc_raw_material', icon: ClipboardList },
      { to: '/qc/semi-finished', label: 'SFG Quality', module: 'qc_semi_finished', icon: Package },
      { to: '/qc/process', label: 'In-Process QC', module: 'qc_process', icon: Activity },
      { to: '/qc/final', label: 'Final Inspection', module: 'qc_final', icon: ShieldCheck },
      { to: '/qc/parameters', label: 'QC Parameter Master', module: 'qc_parameters', icon: Settings2 },
      { to: '/qc/item-standards', label: 'Item QC Standard', module: 'qc_parameters', icon: Link2 }
    ]
  },
  {
    prefix: '/ci',
    title: 'CI & Lean',
    home: '/ci',
    icon: Lightbulb,
    items: [
      { to: '/ci', label: 'CI Dashboard', module: 'ci_checklists', icon: Lightbulb },
      { to: '/ci/checklists', label: 'Checklists', module: 'ci_checklists', icon: CheckSquare },
      { to: '/ci/kaizens', label: 'Kaizen Records', module: 'ci_kaizens', icon: Lightbulb },
      { to: '/ci/pokayokes', label: 'Poka-Yoke', module: 'ci_pokayokes', icon: ShieldCheck }
    ]
  },
  {
    prefix: '/maintenance',
    hubView: 'maintenance',
    title: 'Maintenance Control',
    home: '/maintenance',
    icon: Wrench,
    items: [
      { to: '/maintenance', label: 'Maintenance Dashboard', module: 'dashboard_maintenance', icon: Wrench },
      { to: '/maintenance/machines', label: 'Machine Master', module: 'maintenance_machines', icon: Terminal },
      { to: '/maintenance/breakdowns', label: 'Breakdown Reports', module: 'maintenance_breakdowns', icon: ShieldAlert }
    ]
  },
  {
    prefix: '/sales',
    hubView: 'sales',
    title: 'Sales Operations',
    home: '/sales',
    icon: TrendingUp,
    items: [
      { to: '/sales', label: 'Sales Dashboard', module: 'dashboard_sales', icon: TrendingUp },
      { to: '/sales/orders', label: 'Sales Orders', module: 'sales_orders', icon: ShoppingBag }
    ]
  },
  {
    prefix: '/partners',
    title: 'Partners',
    home: '/partners/unified',
    icon: Globe,
    items: [
      { to: '/partners/vendors', label: 'Vendor Directory', module: 'partners_vendors', icon: Globe },
      { to: '/partners/customers', label: 'Client Registry', module: 'partners_customers', icon: Users },
      { to: '/partners/unified', label: 'Unified Matrix', module: 'partners_groups', icon: Globe },
      { to: '/partners/master', label: 'Master SKU Archive', module: 'partners_groups', icon: Package },
      { to: '/partners/groups', label: 'Corporate Hierarchy', module: 'partners_groups', icon: Building2 },
      { to: '/partners/logistics', label: 'Logistics', module: 'partners_transporters', icon: Truck },
      { to: '/masters/countries', label: 'Countries', module: 'masters_countries', icon: Globe },
      { to: '/masters/states', label: 'States', module: 'masters_states', icon: Flag },
      { to: '/masters/cities', label: 'Cities', module: 'masters_cities', icon: Building2 }
    ]
  },
  {
    prefix: '/reports',
    title: 'MIS Reports',
    home: '/reports',
    icon: FileText,
    items: [
      { to: '/reports', label: 'MIS Reports', module: 'reports', icon: FileText }
    ]
  }
]

const getDashboardModule = (config) => (
  config.dashboardModule ||
  config.homeModule ||
  config.items?.find(item => item.to === config.home)?.module ||
  ''
)

const getDashboardHubRoute = (config) => {
  if (config.queryView) return `/?view=${config.queryView}`
  if (config.hubView) return `/?view=${config.hubView}`
  return config.home
}

const getDashboardShortcut = (config, dashboardModule) => ({
  to: getDashboardHubRoute(config),
  label: `${config.title} Dashboard`,
  module: dashboardModule,
  icon: LayoutDashboard,
  isDashboardShortcut: true
})

const RAIL_HOME_ORDER = new Map([
  ['/', 0],
  ['/?view=user', 1],
  ['/hr', 2],
  ['/purchase', 3],
  ['/sales', 4],
  ['/inventory', 5],
  ['/manufacturing', 6],
  ['/qc', 7],
  ['/gate', 8],
  ['/maintenance', 9],
  ['/masters', 10],
  ['/partners/unified', 11],
  ['/reports', 12],
  ['/tasks/dashboard', 13],
  ['/admin/tasks', 14],
  ['/admin', 15],
  ['/costing', 16],
  ['/ci', 17]
])

const canReadModule = (user, moduleName, adminOnly = false) => {
  if (!user) return false
  if (adminOnly && user.role !== 'ADMIN') return false
  if (user.role === 'ADMIN') return true
  if (!moduleName) return false
  return hasModuleRead(user, moduleName)
}

const canReadItem = (user, item, dashboardAllowed = false) => {
  if (!item.module) return dashboardAllowed
  return canReadModule(user, item.module, item.adminOnly)
}

const cleanPath = (to = '') => to.split('?')[0] || '/'
const RAIL_CONTEXT_KEY = 'nexuserp:module-rail-context'

const getStoredRailKey = () => {
  if (typeof window === 'undefined') return ''
  return window.sessionStorage.getItem(RAIL_CONTEXT_KEY) || ''
}

const storeRailKey = (key) => {
  if (typeof window === 'undefined') return
  if (key) window.sessionStorage.setItem(RAIL_CONTEXT_KEY, key)
  else window.sessionStorage.removeItem(RAIL_CONTEXT_KEY)
}

const routeMatchesTo = (location, to = '', exact = false) => {
  const [rawPath, rawSearch = ''] = String(to).split('?')
  const targetPath = rawPath || '/'
  if (exact) {
    if (location.pathname !== targetPath) return false
  } else if (location.pathname !== targetPath && !(targetPath !== '/' && location.pathname.startsWith(`${targetPath}/`))) {
    return false
  }
  if (targetPath === '/' && !rawSearch && location.search) return false
  if (!rawSearch) return true
  const currentParams = new URLSearchParams(location.search)
  const targetParams = new URLSearchParams(rawSearch)
  for (const [key, value] of targetParams.entries()) {
    if (currentParams.get(key) !== value) return false
  }
  return true
}

const matchesConfig = (location, config) => {
  const params = new URLSearchParams(location.search)
  if (config.matchPaths?.some(path => location.pathname === path || location.pathname.startsWith(`${path}/`))) {
    return true
  }
  if (config.queryView) {
    return location.pathname === '/' && params.get('view') === config.queryView
  }
  if (config.hubView) {
    return location.pathname === '/' && params.get('view') === config.hubView
  }
  if (config.exact) {
    return location.pathname === config.prefix && !params.get('view')
  }
  return location.pathname === config.prefix || location.pathname.startsWith(`${config.prefix}/`)
}

const entryOwnsLocation = (entry, location) => (
  matchesConfig(location, entry.config) ||
  routeMatchesTo(location, entry.config.home) ||
  entry.items.some(item => routeMatchesTo(location, item.to))
)

const getActiveItemTo = (items = [], location) => {
  const matches = items
    .filter(item => routeMatchesTo(location, item.to, item.isDashboardShortcut))
    .sort((left, right) => cleanPath(right.to).length - cleanPath(left.to).length)
  return matches[0]?.to || ''
}

const getActiveKey = (entries, location, preferredKey = '') => {
  const preferredEntry = entries.find(entry => entry.key === preferredKey)
  if (preferredEntry && entryOwnsLocation(preferredEntry, location)) return preferredEntry.key
  return entries.find(entry => matchesConfig(location, entry.config))?.key || entries[0]?.key || ''
}

const getReadableDashboards = (user) => {
  if (!user) return []
  const multiDashboardAccess = hasMultipleDashboardAccess(user)
  return moduleRails
    .map(config => {
      const dashboardModule = getDashboardModule(config)
      const dashboardAllowed = canReadModule(user, dashboardModule, config.adminOnly)
      if (!dashboardAllowed) return null

      const dashboardShortcut = getDashboardShortcut(config, dashboardModule)
      let items = config.hideRailChildren
        ? []
        : [
            dashboardShortcut,
            ...(config.items || [])
              .filter(item => item.to !== config.home)
              .filter(item => canReadItem(user, item, dashboardAllowed))
          ]

      if (config.dashboardModule === 'dashboard_user' && multiDashboardAccess) {
        items = []
      }

      return {
        key: config.home,
        config,
        dashboardAllowed,
        items
      }
    })
    .filter(Boolean)
    .sort((left, right) => (RAIL_HOME_ORDER.get(left.key) ?? 10) - (RAIL_HOME_ORDER.get(right.key) ?? 10))
}

export default function ModuleRail({ desktopVisible = true, mobileOpen = false, onMobileClose }) {
  const { user } = useSelector(s => s.auth)
  const location = useLocation()
  const navigate = useNavigate()
  
  const dashboards = useMemo(() => getReadableDashboards(user), [user])
  const [preferredKey, setPreferredKey] = useState(getStoredRailKey)

  const activeKey = getActiveKey(dashboards, location, preferredKey)
  const [expandedKey, setExpandedKey] = useState(activeKey)

  useEffect(() => {
    if (activeKey) setExpandedKey(activeKey)
  }, [activeKey, location.pathname, location.search])

  useEffect(() => {
    if (!activeKey || preferredKey === activeKey) return
    storeRailKey(activeKey)
    setPreferredKey(activeKey)
  }, [activeKey, preferredKey])

  if (!dashboards.length) return null

  const closeMobileRail = () => onMobileClose?.()

  const handleDashboardClick = (entry) => {
    storeRailKey(entry.key)
    setPreferredKey(entry.key)
    if (expandedKey === entry.key) {
      setExpandedKey('')
      closeMobileRail()
      return
    }
    setExpandedKey(entry.key)
    navigate(getDashboardHubRoute(entry.config))
    closeMobileRail()
  }

  const handlePageClick = (entry) => {
    storeRailKey(entry.key)
    setPreferredKey(entry.key)
    closeMobileRail()
  }

  const renderRailContent = () => (
    <div className="module-rail-scroll scrollbar-none flex min-h-0 w-full flex-1 flex-col items-center gap-2.5 overflow-y-auto overflow-x-hidden px-0 pb-3 pt-0.5 overscroll-contain">
      {dashboards.map(entry => {
        const Icon = entry.config.icon
        const expanded = expandedKey === entry.key
        const active = activeKey === entry.key
        const activeItemTo = getActiveItemTo(entry.items, location)
        return (
          <div key={entry.key} className="flex w-full shrink-0 flex-col items-center">
            <button
              type="button"
              onClick={() => handleDashboardClick(entry)}
              className={`module-rail-home icon-hover-control mx-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-lg transition-all ${
                active || expanded ? 'ring-2 ring-cyan-300/50 ring-offset-2 ring-offset-[#0b1018]' : ''
              }`}
              title={entry.config.title}
              aria-label={entry.config.title}
              aria-expanded={expanded}
            >
              <Icon className="icon-hover-svg h-[18px] w-[18px]" />
            </button>

            {expanded && entry.items.length > 0 && (
                <div
                  className="mt-2 flex w-full shrink-0 flex-col items-center gap-2 overflow-hidden pb-1 animate-in fade-in slide-in-from-top-2 duration-200"
                >
                  {entry.items.map((item, index) => {
                    const ItemIcon = item.icon
                    const itemPath = cleanPath(item.to)
                    const itemActive = item.to === activeItemTo
                    return (
                      <div
                        key={item.to}
                        className="shrink-0 animate-in fade-in slide-in-from-top-1 duration-150"
                        style={{ animationDelay: `${index * 22}ms` }}
                      >
                        <NavLink
                          to={item.to}
                          title={item.label}
                          end={itemPath === '/' || itemPath === entry.config.home}
                          onClick={() => handlePageClick(entry)}
                          className={() => `module-rail-link icon-hover-control mx-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                            itemActive ? 'module-rail-link-active shadow-lg' : ''
                          }`}
                        >
                          <ItemIcon className="icon-hover-svg h-[15px] w-[15px]" />
                        </NavLink>
                      </div>
                    )
                  })}
                </div>
              )}
          </div>
        )
      })}
    </div>
  )

  return (
    <>
      <aside className={`module-rail-shell h-full max-h-full min-h-0 w-[74px] shrink-0 flex-col items-center overflow-hidden rounded-[22px] border px-2.5 py-4 backdrop-blur-xl ${desktopVisible ? 'hidden sm:flex' : 'hidden'}`}>
        {renderRailContent()}
      </aside>

      {mobileOpen && (
        <>
          <button
            type="button"
            className="fixed inset-x-0 bottom-0 top-20 z-[240] bg-slate-950/45 backdrop-blur-sm sm:hidden"
            onClick={onMobileClose}
            aria-label="Close dashboard pages"
          />
          <aside className="module-rail-shell fixed left-2 top-24 z-[260] flex h-[calc(100dvh-7rem)] max-h-[calc(100dvh-7rem)] min-h-0 w-[74px] shrink-0 flex-col items-center overflow-hidden rounded-[22px] border px-2.5 py-4 backdrop-blur-xl sm:hidden">
            {renderRailContent()}
          </aside>
        </>
      )}
    </>
  )
}
