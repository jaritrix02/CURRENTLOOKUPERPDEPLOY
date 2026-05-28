import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ChartNoAxesCombined,
  ClipboardList,
  ContactRound,
  Database,
  Factory,
  FlaskConical,
  FolderKanban,
  LayoutDashboard,
  RefreshCw,
  ScanLine,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Users,
  UserCircle,
  UserRoundCheck,
  Warehouse,
  Wrench,
  ShieldCheck,
  Shield
} from "lucide-react";
import { ModuleCommandDashboard, Spinner } from "../components/ui";
import api from "../services/api";

const HRModuleDashboard = lazy(() => import("./hr/HRModuleDashboard"));
const PurchaseModuleDashboard = lazy(() => import("./purchase/PurchaseModuleDashboard"));
const SalesModuleDashboard = lazy(() => import("./sales/SalesDashboard"));
const InventoryModuleDashboard = lazy(() => import("./inventory/InventoryDashboard"));
const ManufacturingModuleDashboard = lazy(() => import("./manufacturing/ManufacturingDashboard"));
const QCModuleDashboard = lazy(() => import("./qc/QCDashboard"));
const GateModuleDashboard = lazy(() => import("./gate/GateDashboard"));
const MaintenanceModuleDashboard = lazy(() => import("./maintenance/MaintenanceDashboard"));
const MastersModuleDashboard = lazy(() => import("./masters/MastersDashboard"));

const DASHBOARDS = [
  { id: "executive", label: "Enterprise Command Center", subtitle: "Enterprise Resource Overview", icon: LayoutDashboard, permission: "dashboard_main", route: "/" },
  { id: "user", label: "Employee Self Service", subtitle: "Profile, punch record, leave, advance and gate requests", icon: UserRoundCheck, permission: "dashboard_user", route: "/?view=user" },
  { id: "hr", label: "People & Payroll Suite", subtitle: "Enterprise Personnel Management System", icon: ContactRound, permission: "dashboard_hr", route: "/hr" },
  { id: "purchase", label: "Procurement Control", subtitle: "End-to-end Procurement Lifecycle", icon: ShoppingBag, permission: "dashboard_purchase", route: "/purchase" },
  { id: "sales", label: "Sales Operations", subtitle: "Order Pipeline & Revenue Stream", icon: ChartNoAxesCombined, permission: "dashboard_sales", route: "/sales" },
  { id: "inventory", label: "Inventory Control", subtitle: "Inventory Control & Stock Management", icon: Warehouse, permission: "dashboard_inventory", route: "/inventory" },
  { id: "manufacturing", label: "Manufacturing Control", subtitle: "Production Planning & Shop Floor Control", icon: Factory, permission: "dashboard_manufacturing", route: "/manufacturing" },
  { id: "qc", label: "Quality Assurance", subtitle: "Inspection & Compliance Tracking", icon: FlaskConical, permission: "dashboard_qc", route: "/qc" },
  { id: "gate", label: "Gate & Access Control", subtitle: "Inbound/Outbound Movement Control", icon: ScanLine, permission: "dashboard_gate", route: "/gate" },
  { id: "maintenance", label: "Maintenance Control", subtitle: "Machine Health & Breakdown Management", icon: Wrench, permission: "dashboard_maintenance", route: "/maintenance" },
  { id: "masters", label: "Master Data Center", subtitle: "Core Entity & Configuration Management", icon: Database, permission: "dashboard_masters", route: "/masters" }
];

export default function Dashboard() {
  const { user } = useSelector((s) => s.auth);
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("");
  const permittedDashboards = useMemo(() => {
    return DASHBOARDS.filter(dash => {
      if (user?.role === "ADMIN") return true;
      return user?.permissions?.some(p => p.moduleName === dash.permission && p.canRead);
    });
  }, [user]);
  const accessLevelLabel = String(user?.accessLevelLabel || user?.role || 'User').trim() || 'User';
  const dashboardShellTitle = `${accessLevelLabel} Dashboard`;

  useEffect(() => {
    if (permittedDashboards.length > 0) {
      const requestedView = searchParams.get("view");
      if (requestedView) {
        const requested = permittedDashboards.find(d => d.id === requestedView);
        if (requested) {
          setActiveTab(requested.id);
          setLoading(false);
          return;
        }
      }

      const target = permittedDashboards.find(d => d.id === "executive") || permittedDashboards[0];
      setActiveTab(target.id);
    }
    setLoading(false);
  }, [permittedDashboards, user, searchParams]);

  if (loading) return <div className="h-full flex items-center justify-center bg-gray-50 dark:bg-gray-900"><Spinner size="lg" /></div>;

  const activeDash = DASHBOARDS.find(d => d.id === activeTab) || permittedDashboards[0] || DASHBOARDS[0];
  const ActiveIcon = activeDash.icon;
  const openAssignedDashboard = (dash) => {
    setActiveTab(dash.id);
    const nextParams = new URLSearchParams(searchParams);
    if (dash.id === 'executive') nextParams.delete('view');
    else nextParams.set('view', dash.id);
    setSearchParams(nextParams, { replace: true });
  };

  const renderDashboardContent = (dashboardId) => {
    switch (dashboardId) {
      case "user": return <UserWorkspaceDashboard />;
      case "hr": return <HRModuleDashboard hideHeader={true} />;
      case "purchase": return <PurchaseModuleDashboard hideHeader={true} />;
      case "sales": return <SalesModuleDashboard hideHeader={true} />;
      case "inventory": return <InventoryModuleDashboard hideHeader={true} />;
      case "manufacturing": return <ManufacturingModuleDashboard hideHeader={true} />;
      case "qc": return <QCModuleDashboard hideHeader={true} />;
      case "gate": return <GateModuleDashboard hideHeader={true} />;
      case "maintenance": return <MaintenanceModuleDashboard hideHeader={true} />;
      case "masters": return <MastersModuleDashboard hideHeader={true} />;
      default: return <ExecutiveDashboardStats />;
    }
  };

  const renderContent = () => renderDashboardContent(activeTab);

  return (
    <div className="flex min-h-full flex-col gap-3 overflow-visible sm:h-full sm:min-h-0 sm:overflow-hidden">
      <div className="sticky top-0 z-30 shrink-0 rounded-[28px] border border-slate-200 bg-white p-2 shadow-[0_18px_60px_rgba(15,23,42,0.08)] backdrop-blur-xl dark:border-slate-800 dark:bg-[#0b1018] dark:shadow-[0_24px_80px_rgba(0,0,0,0.28)]">
        <div className="flex flex-col gap-3 rounded-[22px] border border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-blue-50 p-3 dark:border-slate-800 dark:from-[#111827] dark:via-[#0b1018] dark:to-[#111827] lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <div className="icon-hover-control flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-400 text-white shadow-[0_18px_40px_rgba(79,70,229,0.32)] sm:h-14 sm:w-14">
              <ActiveIcon className="icon-hover-svg h-6 w-6 sm:h-7 sm:w-7" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[9px] font-black uppercase tracking-[0.24em] text-indigo-700 dark:border-violet-400/30 dark:bg-[#241d4a] dark:text-violet-100">
                  Dashboard
                </span>
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[9px] font-black uppercase tracking-[0.2em] text-slate-500 dark:border-slate-700 dark:bg-[#151c27] dark:text-slate-300">
                  {permittedDashboards.length} Workspaces
                </span>
                <span className="max-w-full truncate rounded-full border border-amber-300/60 bg-amber-300/15 px-3 py-1 text-[9px] font-black uppercase tracking-[0.18em] text-amber-700 dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-200 sm:max-w-[280px]">
                  {activeDash.label}
                </span>
              </div>
              <h1 className="mt-2 break-words text-xl font-black uppercase leading-tight tracking-tight text-slate-950 dark:text-white sm:truncate sm:text-2xl">{dashboardShellTitle}</h1>
              <p className="mt-1 line-clamp-2 text-xs font-bold text-slate-500 dark:text-slate-400 sm:line-clamp-1">{activeDash.subtitle}</p>
            </div>
          </div>
          <div className="hidden min-w-[220px] rounded-2xl border border-slate-200/80 bg-white p-3 text-right dark:border-slate-700 dark:bg-[#141b26] sm:block">
            <p className="text-[9px] font-black uppercase tracking-[0.24em] text-slate-500 dark:text-slate-500">Active View</p>
            <p className="mt-1 truncate text-sm font-black uppercase text-slate-900 dark:text-white">{activeDash.label}</p>
          </div>
        </div>

        {permittedDashboards.length > 1 && (
          <div className="mt-2 overflow-hidden rounded-[18px] border border-amber-300/30 bg-amber-300/5 p-2 dark:border-amber-300/20 dark:bg-amber-300/[0.03]">
            <div
              data-horizontal-scroll="true"
              className="scrollbar-none flex gap-2 overflow-x-auto overscroll-contain pb-0.5"
            >
              {permittedDashboards.map(dash => {
                const DashIcon = dash.icon;
                const selected = dash.id === activeTab;
                return (
                  <button
                    key={dash.id}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => openAssignedDashboard(dash)}
                    className={`icon-hover-control inline-flex h-9 min-w-max shrink-0 items-center gap-2 rounded-2xl border px-3 text-[10px] font-black uppercase tracking-widest transition-all ${
                      selected
                        ? 'border-amber-300 bg-amber-300 text-slate-950 shadow-[0_12px_28px_rgba(245,158,11,0.28)]'
                        : 'border-slate-200/80 bg-white/80 text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-slate-950 dark:border-white/10 dark:bg-black/30 dark:text-slate-300 dark:hover:border-amber-300/60 dark:hover:bg-amber-300/10 dark:hover:text-white'
                    }`}
                    title={dash.label}
                  >
                    <DashIcon className="icon-hover-svg h-4 w-4 shrink-0" />
                    <span>{dash.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

      </div>

      <div key={activeTab} className="animate-in fade-in slide-in-from-bottom-4 duration-500 sm:min-h-0 sm:flex-1">
        <Suspense fallback={<div className="h-48 flex items-center justify-center"><Spinner /></div>}>
          {renderContent()}
        </Suspense>
      </div>
    </div>
  );
}

function canReadPermission(user, moduleName) {
  if (user?.role === 'ADMIN') return true;
  return user?.permissions?.some(permission => permission.moduleName === moduleName && permission.canRead);
}

function UserWorkspaceDashboard() {
  const { user } = useSelector((s) => s.auth);
  const workspaceLinks = [
    { to: '/profile', label: 'My Profile', description: 'Read-only employee master details and monthly punch log', group: 'Self Service', icon: UserCircle, tone: 'blue', progress: 92, module: null },
    { to: '/hr/ess-portal', label: 'ESS Portal', description: 'Employee self-service record view', group: 'Self Service', icon: ContactRound, tone: 'cyan', progress: 86, module: 'hr_ess' },
    { to: '/hr/leave', label: 'Leave Request', description: 'Request leave and track approvals', group: 'Requests', icon: ClipboardList, tone: 'emerald', progress: 74, module: 'hr_leaves' },
    { to: '/hr/advances', label: 'Advance Request', description: 'Advance ledger and approval trail', group: 'Requests', icon: TrendingUp, tone: 'amber', progress: 70, module: 'hr_advances' },
    { to: '/gate/employee', label: 'Gate Pass', description: 'Employee gate authorization requests', group: 'Requests', icon: ScanLine, tone: 'violet', progress: 68, module: 'gate_employee' },
    { to: '/tasks/dashboard', label: 'My Tasks', description: 'Task board and schedule workspace', group: 'Work', icon: FolderKanban, tone: 'rose', progress: 78, module: 'admin_tasks' }
  ]
  const links = workspaceLinks
    .filter(item => !item.module || canReadPermission(user, item.module));

  return (
    <ModuleCommandDashboard
      title="Employee Self Service"
      subtitle="Personal employee information, attendance, requests, approvals, and assigned work."
      eyebrow="Self Service"
      icon={UserRoundCheck}
      accent="cyan"
      hideHeader
      stats={[
        { label: 'Access Level', value: user?.accessLevelLabel || user?.role || 'User', hint: 'Access matrix assignment', icon: ShieldCheck, tone: 'blue' },
        { label: 'Employee Code', value: user?.employee?.employeeCode || '-', hint: 'Personnel identity', icon: UserCircle, tone: 'cyan' },
        { label: 'Department', value: user?.employee?.department || '-', hint: 'Work unit', icon: Users, tone: 'emerald' },
        { label: 'Status', value: user?.employee?.isActive === false ? 'Inactive' : 'Active', hint: 'Employee lifecycle', icon: Shield, tone: user?.employee?.isActive === false ? 'rose' : 'emerald' }
      ]}
      links={links}
      activity={[
        { label: 'Profile Data', detail: 'Read-only employee details available', tone: 'emerald' },
        { label: 'Punch Log', detail: 'Monthly attendance available in My Profile', tone: 'cyan' },
        { label: 'Requests', detail: 'Leave, advance and gate requests follow access scope', tone: 'violet' }
      ]}
      showRail={false}
    />
  );
}

function ExecutiveDashboardStats() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchDashboard = async () => {
    try {
      const res = await api.get("/dashboard");
      setData(res.data.data);
    } catch (e) {
      console.error("Dashboard error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let socketRef = null;
    let cancelled = false;
    fetchDashboard();
    import("../services/socket").then(({ socket }) => {
      if (cancelled) return;
      socketRef = socket;
      socket.on("employee:updated", fetchDashboard);
    });
    return () => {
      cancelled = true;
      socketRef?.off("employee:updated", fetchDashboard);
    };
  }, []);

  if (loading) return <div className="h-48 flex items-center justify-center"><Spinner /></div>;

  const blueprint = data?.blueprint || {};
  const alertWhenPositive = (value) => Number(value || 0) > 0 ? 'alert' : 'live';
  const enterpriseSections = [
    {
      label: 'People & Payroll Suite',
      color: '#1D9E75',
      items: [
        { label: 'Total staff', value: blueprint.hr?.totalStaff || data?.totalEmployees || 0, status: 'live' },
        { label: 'Active workforce', value: blueprint.hr?.activeWorkforce || data?.totalEmployees || 0, status: 'live' },
        { label: 'Present today', value: blueprint.hr?.presentToday || 0, status: 'live' },
        { label: 'Absent today', value: blueprint.hr?.absentToday || 0, status: alertWhenPositive(blueprint.hr?.absentToday) }
      ]
    },
    {
      label: 'Sales Operations',
      color: '#7F77DD',
      items: [
        { label: 'Total orders', value: blueprint.sales?.totalOrders || 0, status: 'live' },
        { label: 'Open pipeline', value: blueprint.sales?.openPipeline || 0, status: 'live' },
        { label: 'Ready dispatch', value: blueprint.sales?.readyDispatch || 0, status: 'live' },
        { label: 'Overdue orders', value: blueprint.sales?.overdueOrders || 0, status: alertWhenPositive(blueprint.sales?.overdueOrders) }
      ]
    },
    {
      label: 'Procurement Control',
      color: '#378ADD',
      items: [
        { label: 'Pending indents', value: blueprint.procurement?.pendingIndents || data?.pendingIndents || 0, status: alertWhenPositive(blueprint.procurement?.pendingIndents) },
        { label: 'Open POs', value: blueprint.procurement?.openPOs || data?.pendingPOs || 0, status: 'live' },
        { label: 'Approved POs', value: blueprint.procurement?.approvedPOs || 0, status: 'live' },
        { label: 'Total indents', value: blueprint.procurement?.totalIndents || 0, status: 'live' }
      ]
    },
    {
      label: 'Inventory Control',
      color: '#639922',
      items: [
        { label: 'Total SKUs', value: blueprint.inventory?.totalSkus || data?.totalProducts || 0, status: 'live' },
        { label: 'Low stock items', value: blueprint.inventory?.lowStockItems || 0, status: alertWhenPositive(blueprint.inventory?.lowStockItems) },
        { label: 'Out of stock', value: blueprint.inventory?.outOfStockItems || 0, status: alertWhenPositive(blueprint.inventory?.outOfStockItems) },
        { label: 'Store locations', value: blueprint.inventory?.storeLocations || 0, status: 'live' }
      ]
    },
    {
      label: 'Manufacturing Control',
      color: '#D85A30',
      items: [
        { label: 'Work orders', value: blueprint.manufacturing?.workOrders || 0, status: 'live' },
        { label: 'Pending WO', value: blueprint.manufacturing?.pendingWO || 0, status: alertWhenPositive(blueprint.manufacturing?.pendingWO) },
        { label: 'Active WO', value: blueprint.manufacturing?.activeWO || data?.activeWorkOrders || 0, status: 'live' },
        { label: 'Completed WO', value: blueprint.manufacturing?.completedWO || 0, status: 'live' }
      ]
    },
    {
      label: 'Quality Assurance',
      color: '#E24B4A',
      items: [
        { label: 'QC failures', value: blueprint.quality?.qcFailures || data?.criticalQCFailures || 0, status: alertWhenPositive(blueprint.quality?.qcFailures || data?.criticalQCFailures) },
        { label: 'Total QC reports', value: blueprint.quality?.totalQCReports || 0, status: 'live' },
        { label: 'Passed lots', value: blueprint.quality?.passedLots || 0, status: 'live' },
        { label: 'Pass rate', value: `${blueprint.quality?.passRate || 0}%`, status: Number(blueprint.quality?.passRate || 0) < 80 && Number(blueprint.quality?.totalQCReports || 0) > 0 ? 'alert' : 'live' }
      ]
    },
    {
      label: 'Gate & Access Control',
      color: '#D4537E',
      items: [
        { label: 'Material passes', value: blueprint.gate?.materialPasses || 0, status: 'live' },
        { label: 'Today inward', value: blueprint.gate?.todayInward || 0, status: 'live' },
        { label: 'Employee passes', value: blueprint.gate?.employeePasses || 0, status: 'live' },
        { label: 'Today total passes', value: blueprint.gate?.todayTotalPasses || 0, status: 'live' }
      ]
    },
    {
      label: 'Maintenance Control',
      color: '#BA7517',
      items: [
        { label: 'Total machines', value: blueprint.maintenance?.totalMachines || 0, status: 'live' },
        { label: 'Active / running', value: blueprint.maintenance?.activeRunning || 0, status: 'live' },
        { label: 'Under maintenance', value: blueprint.maintenance?.underMaintenance || 0, status: alertWhenPositive(blueprint.maintenance?.underMaintenance) },
        { label: 'Breakdowns', value: blueprint.maintenance?.breakdowns || 0, status: alertWhenPositive(blueprint.maintenance?.breakdowns) }
      ]
    }
  ];
  const blueprintKpis = enterpriseSections.flatMap(section => section.items);
  const alertCount = blueprintKpis.filter(item => item.status === 'alert').length;

  return (
    <ModuleCommandDashboard
      title="Enterprise Command Center"
      subtitle="Enterprise overview for personnel, procurement, sales, stock, production, quality, gate, and maintenance."
      eyebrow="Enterprise ERP"
      icon={LayoutDashboard}
      accent="violet"
      hideHeader
      stats={[
        { label: 'Total Staff', value: data?.totalEmployees || 0, hint: 'Workforce', icon: Users, tone: 'blue' },
        { label: 'Pending Indents', value: data?.pendingIndents || 0, hint: 'Purchase demand', icon: ClipboardList, tone: 'amber' },
        { label: 'Open POs', value: data?.pendingPOs || 0, hint: 'Procurement', icon: ShoppingCart, tone: 'violet' },
        { label: 'QC Failures', value: data?.criticalQCFailures || 0, hint: 'Quality alerts', icon: AlertTriangle, tone: 'rose' }
      ]}
      links={[
        { to: '/hr', label: 'People & Payroll Suite', description: 'People, payroll, attendance, and ESS', group: 'Core ERP', icon: ContactRound, tone: 'blue', progress: 84, module: 'dashboard_hr' },
        { to: '/purchase', label: 'Procurement Control', description: 'Indents, POs, gate entry, incoming QC, bills', group: 'Core ERP', icon: ShoppingBag, tone: 'amber', progress: 78, module: 'dashboard_purchase' },
        { to: '/sales', label: 'Sales Operations', description: 'Orders, dispatch, customer demand', group: 'Core ERP', icon: ChartNoAxesCombined, tone: 'emerald', progress: 70, module: 'dashboard_sales' },
        { to: '/inventory', label: 'Inventory Control', description: 'Stock, stores, movements, reorder', group: 'Core ERP', icon: Warehouse, tone: 'cyan', progress: 82, module: 'dashboard_inventory' },
        { to: '/manufacturing', label: 'Manufacturing Control', description: 'BOM, work orders, output control', group: 'Operations', icon: Factory, tone: 'blue', progress: 76, module: 'dashboard_manufacturing' },
        { to: '/qc', label: 'Quality Assurance', description: 'RM, SFG, process and final QC', group: 'Operations', icon: FlaskConical, tone: 'emerald', progress: 74, module: 'dashboard_qc' },
        { to: '/gate', label: 'Gate & Access Control', description: 'Material, visitor and employee movement', group: 'Operations', icon: ScanLine, tone: 'violet', progress: 68, module: 'dashboard_gate' },
        { to: '/maintenance', label: 'Maintenance Control', description: 'Machines and breakdowns', group: 'Operations', icon: Wrench, tone: 'rose', progress: 64, module: 'dashboard_maintenance' },
        { to: '/masters', label: 'Master Data Center', description: 'Core item and vendor masters', group: 'Control', icon: Database, tone: 'cyan', progress: 80, module: 'dashboard_masters' },
        { to: '/admin/tasks', label: 'Work Management', description: 'Admin task management dashboard', group: 'Control', icon: FolderKanban, tone: 'violet', progress: 88, module: 'admin_tasks' }
      ]}
      activity={[
        { label: 'Database Snapshot', detail: 'Live dashboard sync', tone: 'emerald' },
        { label: 'ERP Workspaces', detail: 'Command centers ready', tone: 'violet' },
        { label: 'Refresh Available', detail: 'Use dashboard sync', tone: 'cyan' }
      ]}
      insightSections={enterpriseSections}
      insightEyebrow="Final KPI Blueprint"
      insightTitle="Enterprise Dashboard Map"
      summaryCards={[
        { label: 'KPI cards wired', value: blueprintKpis.length, tone: 'emerald' },
        { label: 'Workspaces mapped', value: enterpriseSections.length, tone: 'violet' },
        { label: 'Current alerts', value: alertCount, tone: alertCount ? 'rose' : 'emerald' }
      ]}
      blueprintNote="Blueprint applied from final_enterprise_dashboard_blueprint.html. Priority KPI groups are now visible together on the Enterprise Command Center."
      showRail={false}
      secondaryAction={{ label: 'Refresh Data', icon: <RefreshCw size={14} />, onClick: fetchDashboard }}
    />
  );
}
