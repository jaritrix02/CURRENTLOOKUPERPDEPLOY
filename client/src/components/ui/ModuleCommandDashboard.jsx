import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import {
  Activity,
  ArrowUpRight,
  CircleDot,
  Command,
  Gauge,
  Layers3,
  Plus,
  Sparkles
} from 'lucide-react'
import ExcelFilter from './ExcelFilter'
import { hasModuleRead } from '../../utils/moduleAliases'

const panelClass = 'rounded-[22px] border border-slate-200/80 bg-white/90 shadow-[0_20px_70px_rgba(15,23,42,0.10)] backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90 dark:shadow-[0_24px_80px_rgba(0,0,0,0.38)]'
const innerPanelClass = 'rounded-2xl border border-slate-200/80 bg-slate-50/90 dark:border-white/10 dark:bg-[#0d121b]'
const softControlClass = 'border border-slate-200/80 bg-white/80 text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200'

const toneMap = {
  blue: {
    icon: 'text-blue-600 dark:text-blue-300',
    grad: 'from-blue-500 to-cyan-400',
    soft: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-200 dark:border-blue-400/20',
    hex: '#3b82f6'
  },
  cyan: {
    icon: 'text-cyan-600 dark:text-cyan-300',
    grad: 'from-cyan-400 to-sky-500',
    soft: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-200 dark:border-cyan-400/20',
    hex: '#06b6d4'
  },
  emerald: {
    icon: 'text-emerald-600 dark:text-emerald-300',
    grad: 'from-emerald-400 to-teal-500',
    soft: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:border-emerald-400/20',
    hex: '#10b981'
  },
  amber: {
    icon: 'text-amber-600 dark:text-amber-300',
    grad: 'from-amber-400 to-orange-500',
    soft: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:border-amber-400/20',
    hex: '#f59e0b'
  },
  rose: {
    icon: 'text-rose-600 dark:text-rose-300',
    grad: 'from-rose-500 to-pink-500',
    soft: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:border-rose-400/20',
    hex: '#f43f5e'
  },
  violet: {
    icon: 'text-violet-600 dark:text-violet-300',
    grad: 'from-violet-500 to-fuchsia-500',
    soft: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-200 dark:border-violet-400/20',
    hex: '#8b5cf6'
  },
  slate: {
    icon: 'text-slate-600 dark:text-slate-300',
    grad: 'from-slate-500 to-slate-700',
    soft: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/10 dark:text-slate-200 dark:border-slate-400/20',
    hex: '#64748b'
  }
}

const getTone = (tone = 'blue') => toneMap[tone] || toneMap.blue

const hexToRgba = (hex = '#22d3ee', alpha = 1) => {
  const clean = String(hex).replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(clean)) return `rgba(34, 211, 238, ${alpha})`
  const value = parseInt(clean, 16)
  const r = (value >> 16) & 255
  const g = (value >> 8) & 255
  const b = value & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

const statusHex = {
  live: '#10b981',
  add: '#f59e0b',
  alert: '#f43f5e'
}

const insightStatusStyles = {
  live: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-500/10 dark:text-emerald-200',
  add: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300',
  alert: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-200'
}

const getInsightStatusStyle = (status = 'live') => insightStatusStyles[status] || insightStatusStyles.live

const nonAnalyticMetricWords = ['code', 'status', 'department', 'access', 'role', 'date', 'email', 'phone', 'name']

const getMetricNumber = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const cleaned = String(value ?? '')
    .replace(/,/g, '')
    .replace(/[^\d.-]/g, '')
  if (!cleaned || cleaned === '-' || cleaned === '.' || cleaned === '-.') return null
  const number = Number(cleaned)
  return Number.isFinite(number) ? number : null
}

const isAnalyticMetric = (stat) => {
  const label = String(stat?.label || '').toLowerCase()
  if (!label) return false
  return !nonAnalyticMetricWords.some(word => label.includes(word))
}

const compactLabel = (label = '') => {
  const text = String(label || '').trim()
  return text.length > 18 ? `${text.slice(0, 16)}...` : text
}

const formatMetricValue = (value) => {
  const number = Number(value)
  if (!Number.isFinite(number)) return value ?? '-'
  if (Math.abs(number) >= 100000) return Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(number)
  if (Number.isInteger(number)) return Intl.NumberFormat('en-IN').format(number)
  return number.toFixed(1)
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-950/95 px-3 py-2 text-xs shadow-2xl">
      <p className="font-black uppercase tracking-wider text-white">{label}</p>
      {payload.map(item => (
        <p key={item.dataKey || item.name} className="mt-1 font-bold text-slate-300">
          <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: item.color || item.payload?.color || '#22d3ee' }} />
          {item.name || item.dataKey}: {formatMetricValue(item.value)}
        </p>
      ))}
    </div>
  )
}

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
  ['/sales/approval', 'sales_orders'],
  ['/sales/scheduling', 'sales_orders'],
  ['/sales/print', 'sales_orders'],
  ['/sales/packing', 'sales_orders'],
  ['/sales/labels', 'sales_orders'],
  ['/sales/dispatch', 'sales_orders'],
  ['/sales/tracking', 'sales_orders'],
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
  ['/inventory/item-opening', 'inventory_item_opening'],
  ['/inventory/floor-stock', 'inventory_floor_stock'],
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
].sort((a, b) => b[0].length - a[0].length)

const getRoutePermissionModule = (to = '') => {
  const pathname = String(to || '').split('?')[0] || '/'
  const match = ROUTE_PERMISSION_MODULES.find(([route]) => pathname === route || pathname.startsWith(`${route}/`))
  return match?.[1] || null
}

const canReadDashboardLink = (user, link) => {
  if (link.adminOnly && user?.role !== 'ADMIN') return false
  if (user?.role === 'ADMIN') return true
  const moduleName = link.module || getRoutePermissionModule(link.to)
  if (!moduleName) return true
  return hasModuleRead(user, moduleName)
}

const groupLinks = (links = []) => {
  const groups = new Map()
  links.forEach(link => {
    const key = link.group || 'Workspace'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(link)
  })
  return Array.from(groups.entries()).map(([label, items], index) => ({
    label,
    items,
    tone: ['cyan', 'violet', 'emerald', 'amber', 'rose'][index % 5]
  }))
}

function useClock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

export default function ModuleCommandDashboard({
  title,
  subtitle,
  eyebrow = 'ERP Command Center',
  icon: HeroIcon = Command,
  accent = 'violet',
  stats = [],
  links = [],
  activity = [],
  highlights = [],
  loading = false,
  hideHeader = false,
  showRail = true,
  showCalendar = true,
  insightSections = [],
  summaryCards = [],
  blueprintNote = '',
  insightEyebrow,
  insightTitle,
  primaryAction,
  secondaryAction
}) {
  const navigate = useNavigate()
  const { user } = useSelector(state => state.auth)
  const [pageFilterIds, setPageFilterIds] = useState(null)
  const boardScrollRef = useRef(null)
  const visibleLinks = useMemo(() => links.filter(link => canReadDashboardLink(user, link)), [links, user])
  const grouped = useMemo(() => groupLinks(visibleLinks), [visibleLinks])
  const autoInsightSections = useMemo(() => grouped.map(group => {
    const tone = getTone(group.tone)
    const progressValues = group.items.map(item => Number(item.progress ?? 64)).filter(value => Number.isFinite(value))
    const averageProgress = progressValues.length
      ? Math.round(progressValues.reduce((sum, value) => sum + value, 0) / progressValues.length)
      : 0
    const readyPages = progressValues.filter(value => value >= 75).length
    const watchPages = progressValues.filter(value => value < 70).length
    return {
      label: group.label,
      color: tone.hex,
      items: [
        { label: 'Pages', value: group.items.length, status: 'live' },
        { label: 'Ready Pages', value: readyPages, status: readyPages ? 'live' : 'add' },
        { label: 'Watch Pages', value: watchPages, status: watchPages ? 'alert' : 'live' },
        { label: 'Readiness', value: `${averageProgress}%`, status: averageProgress < 70 ? 'alert' : averageProgress < 80 ? 'add' : 'live' }
      ]
    }
  }), [grouped])
  const filteredLinks = useMemo(() => {
    if (pageFilterIds === null) return visibleLinks
    return visibleLinks.filter(link => pageFilterIds.includes(link.to || link.path || link.href || link.label))
  }, [visibleLinks, pageFilterIds])
  const activeTone = getTone(accent)
  const displayInsightSections = insightSections.length ? insightSections : autoInsightSections
  const hasInsightSections = displayInsightSections.length > 0
  const insightEyebrowLabel = insightEyebrow || 'Final KPI Blueprint'
  const insightTitleLabel = insightTitle || `${title} Map`
  const visibleHighlights = highlights.length ? highlights : stats.slice(0, 4).map(stat => ({ label: stat.label, value: stat.value, tone: stat.tone }))
  const liveNow = useClock()
  const progressValues = useMemo(
    () => visibleLinks.map(link => Number(link.progress ?? 0)).filter(value => Number.isFinite(value)),
    [visibleLinks]
  )
  const averageProgress = progressValues.length
    ? Math.round(progressValues.reduce((sum, value) => sum + value, 0) / progressValues.length)
    : 0
  const chartableMetrics = useMemo(() => {
    const statMetrics = stats
      .filter(isAnalyticMetric)
      .map(stat => {
        const value = getMetricNumber(stat.value)
        if (value === null) return null
        const tone = getTone(stat.tone || accent)
        return {
          name: compactLabel(stat.label),
          fullName: stat.label,
          value,
          displayValue: stat.value,
          hint: stat.hint,
          color: tone.hex,
          tone: stat.tone || accent
        }
      })
      .filter(Boolean)

    if (statMetrics.length) return statMetrics.slice(0, 8)

    return grouped.map(group => {
      const tone = getTone(group.tone)
      return {
        name: compactLabel(group.label),
        fullName: group.label,
        value: group.items.length,
        displayValue: group.items.length,
        hint: 'Pages',
        color: tone.hex,
        tone: group.tone
      }
    })
  }, [accent, grouped, stats])
  const topDrilldowns = useMemo(
    () => [...visibleLinks]
      .sort((a, b) => Number(b.progress ?? 0) - Number(a.progress ?? 0))
      .slice(0, 5),
    [visibleLinks]
  )
  const groupDistribution = useMemo(
    () => grouped.map(group => {
      const tone = getTone(group.tone)
      return {
        name: group.label,
        value: group.items.length,
        color: tone.hex
      }
    }),
    [grouped]
  )
  const watchItems = useMemo(
    () => visibleLinks
      .filter(link => Number(link.progress ?? 0) < 70)
      .sort((a, b) => Number(a.progress ?? 0) - Number(b.progress ?? 0))
      .slice(0, 5),
    [visibleLinks]
  )
  const decisionTiles = [
    { label: 'Unique Areas', value: grouped.length, detail: 'Module clusters', tone: 'cyan' },
    { label: 'Live Pages', value: visibleLinks.length, detail: 'Accessible records', tone: 'emerald' },
    { label: 'Top 5 Ready', value: topDrilldowns.length, detail: 'Priority drilldowns', tone: 'violet' },
    { label: 'Watch Points', value: watchItems.length, detail: 'Need attention', tone: watchItems.length ? 'rose' : 'emerald' },
    { label: 'Readiness', value: `${averageProgress}%`, detail: 'Average page score', tone: averageProgress < 70 ? 'rose' : averageProgress < 80 ? 'amber' : 'emerald' }
  ]
  const handleBoardWheel = event => {
    const node = boardScrollRef.current
    if (!node || node.scrollWidth <= node.clientWidth) return

    const verticalScroller = event.target.closest?.('[data-dashboard-column-scroll="true"]')
    if (verticalScroller) {
      const canScrollDown = event.deltaY > 0 && verticalScroller.scrollTop + verticalScroller.clientHeight < verticalScroller.scrollHeight - 1
      const canScrollUp = event.deltaY < 0 && verticalScroller.scrollTop > 0
      if (canScrollDown || canScrollUp) return
    }

    if (event.shiftKey || Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      event.preventDefault()
      node.scrollLeft += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
    }
  }

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyan-300/10 border-t-cyan-300" />
      </div>
    )
  }

  return (
    <div className="custom-scrollbar min-h-full overflow-visible rounded-[28px] bg-slate-50 text-slate-950 dark:bg-[#0b1018] dark:text-white sm:h-full sm:min-h-0 sm:overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-none flex-col gap-3 px-2 py-3 sm:px-4 sm:py-4 lg:px-5">
        {!hideHeader && (
          <div className="flex flex-col gap-3 rounded-[26px] border border-slate-200/80 bg-white/80 p-3 shadow-[0_20px_70px_rgba(15,23,42,0.08)] backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04] lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className={`icon-hover-control flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br ${activeTone.grad} text-white shadow-xl`}>
                <HeroIcon className="icon-hover-svg h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className={`text-[10px] font-black uppercase tracking-[0.32em] ${activeTone.icon}`}>{eyebrow}</p>
                <h1 className="mt-1 truncate text-2xl font-black tracking-tight text-slate-950 dark:text-white">{title}</h1>
                <p className="mt-1 line-clamp-1 max-w-3xl text-xs font-medium text-slate-500 dark:text-slate-400">{subtitle}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {secondaryAction && (
                <button type="button" onClick={secondaryAction.onClick} className="btn-secondary h-11">
                  {secondaryAction.icon}
                  {secondaryAction.label}
                </button>
              )}
              {primaryAction && (
                <button type="button" onClick={primaryAction.onClick} className="btn-primary h-11">
                  {primaryAction.icon || <Plus className="h-4 w-4" />}
                  {primaryAction.label}
                </button>
              )}
            </div>
          </div>
        )}

        <div className={`grid min-w-0 gap-3 ${showRail ? 'min-[1800px]:grid-cols-[64px_minmax(0,1fr)]' : ''}`}>
          {showRail && (
            <aside className={`${panelClass} hidden h-full min-h-0 self-stretch flex-col items-center px-2.5 py-3 min-[1800px]:flex`}>
              <button
                type="button"
                onClick={() => visibleLinks[0]?.to && navigate(visibleLinks[0].to)}
                className="icon-hover-control flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-slate-950 shadow-lg"
                title={title}
              >
                <HeroIcon className="icon-hover-svg h-5 w-5" />
              </button>
              <div className="module-rail-scroll custom-scrollbar mt-5 flex w-full flex-1 flex-col items-center gap-3 overflow-y-auto overflow-x-hidden">
                {visibleLinks.map(link => {
                  const LinkIcon = link.icon || CircleDot
                  const tone = getTone(link.tone || accent)
                  return (
                    <button
                      key={link.to || link.label}
                      type="button"
                      onClick={() => link.to && navigate(link.to)}
                      className={`icon-hover-control flex h-12 w-12 items-center justify-center rounded-2xl ${softControlClass} hover:border-blue-300 hover:text-blue-600 dark:hover:border-cyan-300/40 dark:hover:bg-white/10 dark:hover:text-white`}
                      title={link.label}
                    >
                      <LinkIcon className={`icon-hover-svg h-5 w-5 ${tone.icon}`} />
                    </button>
                  )
                })}
              </div>
              <div className={`icon-hover-control mt-5 shrink-0 rounded-2xl p-2 ${softControlClass}`}>
                <Gauge className="icon-hover-svg h-5 w-5 text-cyan-300" />
              </div>
            </aside>
          )}

          <main className="min-w-0 space-y-3">
            <section className="grid items-start gap-3 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.75fr)]">
              <div className={`${panelClass} self-start overflow-hidden`}>
                <div className="flex flex-col gap-2 border-b border-slate-200/80 p-3 dark:border-white/10 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className={`text-[10px] font-black uppercase tracking-[0.28em] ${activeTone.icon}`}>Live Intelligence</p>
                    <h2 className="mt-1 text-lg font-black text-slate-950 dark:text-white">{title}</h2>
                    <p className="mt-1 text-[11px] font-bold text-slate-500 dark:text-slate-500">
                      Real-time snapshot from current ERP records
                    </p>
                  </div>
                  <span className="inline-flex w-max items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-emerald-500 dark:text-emerald-300">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                    Live {liveNow.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                </div>

                <div className="grid items-start gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.9fr)]">
                  <div className="grid grid-cols-1 items-start gap-2 sm:grid-cols-2">
                    {stats.slice(0, 6).map(stat => {
                      const StatIcon = stat.icon || Activity
                      const tone = getTone(stat.tone || accent)
                      return (
                        <div
                          key={stat.label}
                          className="relative overflow-hidden rounded-2xl border p-3 shadow-[0_14px_36px_rgba(15,23,42,0.08)] dark:shadow-[0_18px_38px_rgba(0,0,0,0.22)]"
                          style={{
                            borderColor: hexToRgba(tone.hex, 0.26),
                            background: `linear-gradient(135deg, ${hexToRgba(tone.hex, 0.14)}, rgba(15,23,42,0.02))`
                          }}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-[10px] font-black uppercase tracking-[0.22em] text-slate-500 dark:text-slate-500">{stat.label}</p>
                              <p className="mt-2 truncate text-2xl font-black leading-none text-slate-950 dark:text-white">{stat.value ?? '0'}</p>
                              <p className="mt-2 truncate text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-500">{stat.hint || 'Live metric'}</p>
                            </div>
                            <div className={`icon-hover-control flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${softControlClass}`}>
                              <StatIcon className={`icon-hover-svg h-5 w-5 ${tone.icon}`} />
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className={`${innerPanelClass} min-h-[260px] self-start p-3`}>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-[0.24em] text-slate-500 dark:text-slate-500">Live Metric Graph</p>
                        <h3 className="text-sm font-black text-slate-950 dark:text-white">Current KPI Distribution</h3>
                      </div>
                      <span className="rounded-full border border-cyan-300/25 bg-cyan-400/10 px-2 py-1 text-[9px] font-black uppercase tracking-widest text-cyan-500 dark:text-cyan-200">Realtime</span>
                    </div>
                    <div className="h-[210px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartableMetrics} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                          <CartesianGrid stroke="rgba(148,163,184,0.14)" vertical={false} />
                          <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 800 }} tickLine={false} axisLine={false} />
                          <YAxis tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 800 }} tickLine={false} axisLine={false} />
                          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
                          <Bar dataKey="value" name="Records" radius={[10, 10, 4, 4]}>
                            {chartableMetrics.map(item => (
                              <Cell key={item.fullName || item.name} fill={item.color || activeTone.hex} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              </div>

              <div className={`${panelClass} self-start p-3`}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className={`text-[10px] font-black uppercase tracking-[0.28em] ${activeTone.icon}`}>Decision Snapshot</p>
                    <h3 className="mt-1 text-base font-black text-slate-950 dark:text-white">Highlighted Points</h3>
                  </div>
                  <Layers3 className={`icon-hover-svg h-5 w-5 ${activeTone.icon}`} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {decisionTiles.map(tile => {
                    const tone = getTone(tile.tone)
                    return (
                      <div key={tile.label} className={`${innerPanelClass} p-3`}>
                        <p className={`text-xl font-black ${tone.icon}`}>{tile.value}</p>
                        <p className="mt-1 truncate text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">{tile.label}</p>
                        <p className="mt-1 truncate text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-600">{tile.detail}</p>
                      </div>
                    )
                  })}
                </div>
                <div className="mt-3 space-y-2">
                  <p className="text-[10px] font-black uppercase tracking-[0.24em] text-slate-500 dark:text-slate-500">Exception Watch</p>
                  {(watchItems.length ? watchItems : visibleHighlights.slice(0, 3)).map(item => {
                    const tone = getTone(item.tone || (Number(item.progress ?? 0) < 70 ? 'rose' : accent))
                    return (
                      <div key={item.label} className={`${innerPanelClass} flex items-center justify-between gap-3 p-2.5`}>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black uppercase text-slate-950 dark:text-white">{item.label}</p>
                          <p className="mt-1 truncate text-[10px] font-bold text-slate-500 dark:text-slate-600">{item.detail || item.description || 'Live attention point'}</p>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${tone.soft}`}>
                          {item.value ?? `${item.progress ?? 0}%`}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </section>

            <section className="grid items-start gap-3 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)_minmax(280px,0.8fr)]">
              <div className={`${panelClass} self-start p-3`}>
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.24em] text-slate-500 dark:text-slate-500">Unique Records</p>
                    <h3 className="text-base font-black text-slate-950 dark:text-white">Area Mix</h3>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600 dark:bg-white/5 dark:text-slate-300">{grouped.length}</span>
                </div>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={groupDistribution} layout="vertical" margin={{ top: 4, right: 14, left: 8, bottom: 4 }}>
                      <CartesianGrid stroke="rgba(148,163,184,0.12)" horizontal={false} />
                      <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 800 }} tickLine={false} axisLine={false} allowDecimals={false} />
                      <YAxis type="category" dataKey="name" width={92} tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 800 }} tickLine={false} axisLine={false} />
                      <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
                      <Bar dataKey="value" name="Pages" radius={[0, 10, 10, 0]} barSize={18}>
                        {groupDistribution.map(item => (
                          <Cell key={item.name} fill={item.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 space-y-2">
                  {groupDistribution.slice(0, 5).map(item => (
                    <div key={item.name} className="flex items-center justify-between gap-3 text-xs font-bold">
                      <span className="min-w-0 truncate text-slate-600 dark:text-slate-300">
                        <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                        {item.name}
                      </span>
                      <span className="shrink-0 text-slate-500">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className={`${panelClass} self-start p-3`}>
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className={`text-[10px] font-black uppercase tracking-[0.28em] ${activeTone.icon}`}>Top 5</p>
                    <h3 className="text-base font-black text-slate-950 dark:text-white">Priority Drilldowns</h3>
                  </div>
                  <span className="rounded-full border border-violet-300/25 bg-violet-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-violet-500 dark:text-violet-200">Best readiness</span>
                </div>
                <div className="grid items-start gap-2 md:grid-cols-2">
                  {topDrilldowns.map((item, index) => {
                    const ItemIcon = item.icon || CircleDot
                    const tone = getTone(item.tone || accent)
                    return (
                      <button
                        key={item.to || item.label}
                        type="button"
                        onClick={() => item.to && navigate(item.to)}
                        className="group rounded-2xl border border-slate-200/80 bg-white/80 p-3 text-left transition-all hover:border-blue-300 hover:bg-white dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-white/20 dark:hover:bg-white/[0.07]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3">
                            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-[10px] font-black text-white dark:bg-white dark:text-slate-950">{index + 1}</span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-black uppercase text-slate-950 dark:text-white">{item.label}</p>
                              <p className="mt-1 line-clamp-2 text-[11px] font-semibold leading-4 text-slate-500 dark:text-slate-500">{item.description || item.group || 'ERP drilldown'}</p>
                            </div>
                          </div>
                          <ItemIcon className={`icon-hover-svg h-5 w-5 shrink-0 ${tone.icon}`} />
                        </div>
                        <div className="mt-3 flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                            <div className={`h-full rounded-full bg-gradient-to-r ${tone.grad}`} style={{ width: `${item.progress ?? 64}%` }} />
                          </div>
                          <span className="text-[10px] font-black text-slate-500">{item.progress ?? 64}%</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className={`${panelClass} self-start p-3`}>
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.24em] text-slate-500 dark:text-slate-500">Live Feed</p>
                    <h3 className="text-base font-black text-slate-950 dark:text-white">Highlights</h3>
                  </div>
                  <Sparkles className={`icon-hover-svg h-5 w-5 ${activeTone.icon}`} />
                </div>
                <div className="space-y-2">
                  {visibleHighlights.slice(0, 5).map(item => {
                    const tone = getTone(item.tone || accent)
                    return (
                      <div key={item.label} className={`${innerPanelClass} p-2.5`}>
                        <div className="flex items-center justify-between gap-3">
                          <p className="truncate text-xs font-black uppercase text-slate-950 dark:text-white">{item.label}</p>
                          <span className={`rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${tone.soft}`}>{item.value ?? 'Open'}</span>
                        </div>
                        <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-600">{item.detail || 'Current workspace status'}</p>
                      </div>
                    )
                  })}
                </div>
              </div>
            </section>

            {hasInsightSections && (
              <section className={`${panelClass} overflow-hidden p-3`}>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className={`text-[10px] font-black uppercase tracking-[0.28em] ${activeTone.icon}`}>{insightEyebrowLabel}</p>
                    <h3 className="mt-1 text-base font-black text-slate-950 dark:text-white">{insightTitleLabel}</h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      ['live', 'Live'],
                      ['add', 'Watch'],
                      ['alert', 'Alert']
                    ].map(([status, label]) => (
                      <span key={status} className={`rounded-full border px-2.5 py-1 text-[9px] font-black uppercase tracking-wider ${getInsightStatusStyle(status)}`}>
                        {label}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-3 grid items-start gap-3 md:grid-cols-2 2xl:grid-cols-4">
                  {displayInsightSections.map(section => {
                    const sectionColor = section.color || activeTone.hex || '#22d3ee'
                    return (
                      <div
                        key={section.label}
                        className="rounded-2xl border p-3"
                        style={{
                          borderColor: hexToRgba(sectionColor, 0.28),
                          background: `linear-gradient(135deg, ${hexToRgba(sectionColor, 0.14)}, rgba(15, 23, 42, 0.02))`
                        }}
                      >
                        <div className="mb-3 flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-full shadow-[0_0_18px_currentColor]" style={{ backgroundColor: sectionColor, color: sectionColor }} />
                          <p className="truncate text-[10px] font-black uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">{section.label}</p>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {(section.items || []).map(item => {
                            const itemColor = item.status === 'alert' || item.status === 'add'
                              ? statusHex[item.status]
                              : sectionColor
                            return (
                              <div
                                key={`${section.label}-${item.label}`}
                                className="rounded-2xl border p-2.5"
                                style={{
                                  borderColor: hexToRgba(itemColor, 0.34),
                                  background: `linear-gradient(135deg, ${hexToRgba(itemColor, 0.18)}, ${hexToRgba(itemColor, 0.06)})`
                                }}
                              >
                                <p className="truncate text-lg font-black leading-none text-slate-950 dark:text-white">{item.value ?? 0}</p>
                                <p className="mt-1 line-clamp-2 text-[10px] font-bold uppercase leading-4 text-slate-600 dark:text-slate-300">{item.label}</p>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {(summaryCards.length > 0 || blueprintNote) && (
                  <div className="mt-3 grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.7fr)]">
                    {blueprintNote && (
                      <p className="rounded-2xl border border-dashed border-slate-200/80 p-3 text-[11px] font-bold leading-5 text-slate-500 dark:border-white/10 dark:text-slate-400">
                        {blueprintNote}
                      </p>
                    )}
                    {summaryCards.length > 0 && (
                      <div className="grid grid-cols-1 items-start gap-2 sm:grid-cols-3 lg:grid-cols-1">
                        {summaryCards.map(card => {
                          const tone = getTone(card.tone || accent)
                          return (
                            <div key={card.label} className={`${innerPanelClass} p-3`}>
                              <p className={`text-xl font-black ${tone.icon}`}>{card.value}</p>
                              <p className="mt-1 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-500">{card.label}</p>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            <section className={`${panelClass} overflow-hidden`}>
              <div className="flex flex-col gap-2 border-b border-slate-200/80 p-3 dark:border-white/10 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className={`text-[10px] font-black uppercase tracking-[0.28em] ${activeTone.icon}`}>Drilldown Pages</p>
                  <h2 className="mt-1 text-base font-black text-slate-950 dark:text-white">Operational Records</h2>
                </div>
                <div className="w-full max-w-sm">
                  <ExcelFilter
                    label="Page Filter"
                    options={visibleLinks.map(link => ({
                      label: `${link.label}${link.group ? ` - ${link.group}` : ''}`,
                      value: link.to || link.path || link.href || link.label
                    }))}
                    value={pageFilterIds}
                    onChange={setPageFilterIds}
                    placeholder="All Pages"
                  />
                </div>
              </div>

              <div ref={boardScrollRef} onWheel={handleBoardWheel} className="grid items-start gap-3 p-3">
                {grouped.map(group => {
                  const tone = getTone(group.tone)
                  const visibleItems = group.items.filter(item => filteredLinks.includes(item))
                  return (
                    <div key={group.label} className={`${innerPanelClass} p-3`}>
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: tone.hex }} />
                          <h3 className="truncate text-xs font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">{group.label}</h3>
                        </div>
                        <span className={`rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${tone.soft}`}>{visibleItems.length} Records</span>
                      </div>
                      <div className="grid grid-cols-1 items-start gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                        {visibleItems.map(item => {
                          const ItemIcon = item.icon || CircleDot
                          const itemTone = getTone(item.tone || group.tone)
                          return (
                            <button
                              key={item.to || item.label}
                              type="button"
                              onClick={() => item.to && navigate(item.to)}
                              className="group w-full rounded-2xl border border-slate-200/80 bg-white/80 p-2.5 text-left transition-all hover:border-blue-300 hover:bg-white dark:border-white/10 dark:bg-[#10141d] dark:hover:border-white/20 dark:hover:bg-[#131925]"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex min-w-0 gap-3">
                                  <div className={`icon-hover-control flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${softControlClass}`}>
                                    <ItemIcon className={`icon-hover-svg h-5 w-5 ${itemTone.icon}`} />
                                  </div>
                                  <div className="min-w-0">
                                    <h4 className="truncate text-xs font-black uppercase text-slate-950 dark:text-white">{item.label}</h4>
                                    <p className="mt-1 line-clamp-2 text-[11px] font-semibold leading-4 text-slate-500 dark:text-slate-500">{item.description || 'Workspace page'}</p>
                                  </div>
                                </div>
                                <ArrowUpRight className="icon-hover-svg h-4 w-4 text-slate-400 transition group-hover:text-slate-950 dark:text-slate-600 dark:group-hover:text-white" />
                              </div>
                            </button>
                          )
                        })}
                        {!visibleItems.length && (
                          <div className="rounded-2xl border border-dashed border-slate-200/80 p-6 text-center text-xs font-black uppercase tracking-wider text-slate-500 dark:border-white/10 dark:text-slate-700">
                            No page item
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  )
}
