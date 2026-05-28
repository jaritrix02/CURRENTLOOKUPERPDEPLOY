import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Activity,
  BarChart3,
  Calendar,
  Database,
  Download,
  Eye,
  Factory,
  Filter,
  Layers,
  Package,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { ExcelFilter, FormRow, Modal, PageHeader, Spinner, Empty } from '../../components/ui'
import ReportPrintTemplate from '../../components/ui/ReportPrintTemplate'
import { usePermissions } from '../../hooks/usePermissions'
import { exportToCSV } from '../../utils/exportUtils'

const getValue = (record, key) => {
  if (!key) return ''
  return String(key).split('.').reduce((current, part) => current?.[part], record)
}

const toText = (value) => {
  if (value === null || value === undefined || value === '') return '-'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '-'
  return String(value)
}

const toNumber = (value) => {
  const numeric = Number(value || 0)
  return Number.isFinite(numeric) ? numeric : 0
}

const formatNumber = (value, digits = 2) => {
  const numeric = toNumber(value)
  return Number.isInteger(numeric)
    ? numeric.toLocaleString('en-IN')
    : numeric.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: digits })
}

const formatCurrency = (value) => `INR ${formatNumber(value, 2)}`

const formatDate = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return toText(value)
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-')
}

const formatDateTime = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return toText(value)
  return date.toLocaleString('en-IN')
}

const sum = (rows, selector) => (rows || []).reduce((total, row) => total + toNumber(selector(row)), 0)

const buildColumn = (header, key, render) => ({
  header,
  label: header,
  key,
  render
})

const PRODUCTION_REPORT_GUIDANCE = [
  {
    title: 'Process Sequence Check',
    body: 'Kneader Mix, Rolling, Packing, aur QC ka process flow number hamesha sahi order me verify karein. Sequence galat hua to production report ulte-pulte dikh sakti hai.'
  },
  {
    title: 'Load Qty vs Prod. Qty',
    body: 'Har process stage par production quantity fill karna zaroori hai. Agar upstream qty aur next stage qty differ karegi, to loss ya scrap immediately visible ho jayega.'
  },
  {
    title: "QC Parameter (Yes Flag)",
    body: 'Agar final process me QC required hai, to approval ke bina stock finish goods me move nahi hona chahiye. Report me is flag ko final release decision ke saath dekhna hai.'
  },
  {
    title: 'Expected Produce Time',
    body: 'Actual production time ko maintain karna machine efficiency review ke liye important hai. Time missing raha to performance report adhura rahega.'
  },
  {
    title: 'RM Consumption',
    body: 'Save ya final completion se pehle verify karein ki raw material issue aur consumption batch quantity ke hisaab se deduct ho raha hai.'
  },
  {
    title: 'Batch No. Consistency',
    body: 'Batch number traceability ke liye har next step me same reference se validate hona chahiye, warna downstream audit weak ho jayega.'
  },
  {
    title: 'Commitment Delivery Date',
    body: 'Commitment date ko actual production timeline ke against review karein. Old delivery date ho to report me delayed execution clearly highlight hona chahiye.'
  },
  {
    title: 'Machine Name Allocation',
    body: 'Machine assignment maintain rehna chahiye taaki runtime, utilization, aur power analysis meaningful bane.'
  },
  {
    title: 'Special Instructions',
    body: 'Customer-specific ya batch-specific instructions report me visible honi chahiye taaki supervisor aur production team same page par rahein.'
  },
  {
    title: 'Pending Job Cards',
    body: 'Agar completion flag closed nahi hai to job card WIP me hi dikhega. Report review karte waqt incomplete cards ko close ya escalate karna zaroori hai.'
  }
]

const REPORT_TYPES = [
  {
    id: 'hr',
    label: 'Workforce Registry',
    icon: Users,
    modules: ['hr_employees'],
    endpoint: '/employees',
    desc: 'Assigned personnel records and structure visibility.',
    buildParams: (filters) => ({
      search: filters.search || undefined,
      department: filters.department || undefined
    }),
    normalize: (row) => ({
      id: row.id,
      employeeCode: row.employeeCode,
      name: row.name,
      department: row.department,
      designation: row.designation,
      status: row.isActive ? 'ACTIVE' : 'INACTIVE',
      joiningDate: row.joiningDate,
      employeeType: row.employeeType
    }),
    searchKeys: ['employeeCode', 'name', 'department', 'designation'],
    departmentKey: 'department',
    statusKey: 'status',
    dateKey: 'joiningDate',
    columns: [
      buildColumn('Employee Code', 'employeeCode'),
      buildColumn('Name', 'name'),
      buildColumn('Department', 'department'),
      buildColumn('Designation', 'designation'),
      buildColumn('Status', 'status'),
      buildColumn('Joining Date', 'joiningDate', (row) => formatDate(row.joiningDate))
    ],
    summary: (rows) => [
      { label: 'Total Staff', value: rows.length },
      { label: 'Active Workforce', value: rows.filter((row) => row.status === 'ACTIVE').length },
      { label: 'Departments', value: new Set(rows.map((row) => row.department).filter(Boolean)).size },
      { label: 'Employee Type', value: rows[0]?.employeeType || 'Mixed' }
    ]
  },
  {
    id: 'attendance',
    label: 'Presence Analytics',
    icon: Calendar,
    modules: ['hr_attendance'],
    endpoint: '/attendance',
    desc: 'Attendance, hours worked, and return patterns.',
    buildParams: (filters) => ({
      from: filters.from || undefined,
      to: filters.to || undefined,
      search: filters.search || undefined,
      department: filters.department || undefined,
      status: filters.status !== 'ALL' ? filters.status : undefined,
      activeOnly: true
    }),
    normalize: (row) => ({
      id: row.id,
      date: row.date,
      employeeName: row.employee?.name,
      employeeCode: row.employee?.employeeCode,
      department: row.employee?.department,
      status: row.status,
      hoursWorked: row.hoursWorked || 0
    }),
    searchKeys: ['employeeName', 'employeeCode', 'department', 'status'],
    departmentKey: 'department',
    statusKey: 'status',
    dateKey: 'date',
    columns: [
      buildColumn('Date', 'date', (row) => formatDate(row.date)),
      buildColumn('Employee', 'employeeName'),
      buildColumn('Code', 'employeeCode'),
      buildColumn('Department', 'department'),
      buildColumn('Status', 'status'),
      buildColumn('Hours Worked', 'hoursWorked', (row) => formatNumber(row.hoursWorked, 2))
    ],
    summary: (rows) => [
      { label: 'Present', value: rows.filter((row) => ['PRESENT', 'HALF_DAY', 'LATE'].includes(row.status)).length },
      { label: 'Absent', value: rows.filter((row) => row.status === 'ABSENT').length },
      { label: 'Leave', value: rows.filter((row) => row.status === 'LEAVE').length },
      { label: 'Total Hours', value: formatNumber(sum(rows, (row) => row.hoursWorked), 2) }
    ]
  },
  {
    id: 'purchase',
    label: 'Procurement Ledger',
    icon: ShoppingCart,
    modules: ['purchase_orders'],
    endpoint: '/purchase-orders',
    desc: 'Purchase orders, vendor commitments, and approvals.',
    buildParams: (filters) => ({
      search: filters.search || undefined,
      status: filters.status !== 'ALL' ? filters.status : undefined
    }),
    normalize: (row) => ({
      id: row.id,
      poNo: row.poNo,
      vendorName: row.vendor?.companyName,
      status: row.status,
      totalAmount: row.totalAmount || 0,
      itemCount: row.items?.length || 0,
      createdAt: row.createdAt
    }),
    searchKeys: ['poNo', 'vendorName', 'status'],
    statusKey: 'status',
    dateKey: 'createdAt',
    columns: [
      buildColumn('PO No', 'poNo'),
      buildColumn('Vendor', 'vendorName'),
      buildColumn('Status', 'status'),
      buildColumn('Items', 'itemCount'),
      buildColumn('Total Amount', 'totalAmount', (row) => formatCurrency(row.totalAmount)),
      buildColumn('Created At', 'createdAt', (row) => formatDate(row.createdAt))
    ],
    summary: (rows) => [
      { label: 'PO Count', value: rows.length },
      { label: 'Approved', value: rows.filter((row) => row.status === 'APPROVED').length },
      { label: 'Pending', value: rows.filter((row) => row.status === 'PENDING').length },
      { label: 'Total Value', value: formatCurrency(sum(rows, (row) => row.totalAmount)) }
    ]
  },
  {
    id: 'inventory',
    label: 'SKU Valuation',
    icon: Package,
    modules: ['inventory_products'],
    endpoint: '/products',
    desc: 'Visible stock lots, batch references, and stores.',
    buildParams: () => ({}),
    normalize: (row) => ({
      id: row.id,
      barcode: row.barcode,
      itemName: row.item?.itemName,
      storeName: row.store?.name,
      quantity: row.quantity || 0,
      batchNo: row.batchNo,
      rate: row.rate || 0,
      createdAt: row.createdAt
    }),
    searchKeys: ['barcode', 'itemName', 'storeName', 'batchNo'],
    dateKey: 'createdAt',
    columns: [
      buildColumn('Barcode', 'barcode'),
      buildColumn('Item', 'itemName'),
      buildColumn('Store', 'storeName'),
      buildColumn('Batch No', 'batchNo'),
      buildColumn('Quantity', 'quantity', (row) => formatNumber(row.quantity, 2)),
      buildColumn('Rate', 'rate', (row) => formatCurrency(row.rate))
    ],
    summary: (rows) => [
      { label: 'Stock Lots', value: rows.length },
      { label: 'Total Quantity', value: formatNumber(sum(rows, (row) => row.quantity), 2) },
      { label: 'Stores', value: new Set(rows.map((row) => row.storeName).filter(Boolean)).size },
      { label: 'Valuation', value: formatCurrency(sum(rows, (row) => row.quantity * row.rate)) }
    ]
  },
  {
    id: 'manufacturing',
    label: 'Production Route Audit',
    icon: Factory,
    modules: ['manufacturing_job_card'],
    endpoint: '/manufacturing',
    desc: 'Job card flow, yield, scrap, and process governance.',
    buildParams: () => ({}),
    normalize: (row) => {
      const producedQty = sum(row.dailyOutputs, (entry) => entry.qtyProduced)
      const rejectedQty = sum(row.dailyOutputs, (entry) => entry.qtyRejected)
      return {
        id: row.id,
        jobCardNo: row.woNo,
        productName: row.bom?.productName,
        targetQty: row.plannedQty || 0,
        status: row.status,
        processCount: row.processes?.length || 0,
        processSequence: (row.processes || [])
          .map((process) => `${process.sequence}. ${process.processName}`)
          .join(' > '),
        qcRequired: (row.processes || []).some((process) => process.qcRequired) ? 'YES' : 'NO',
        producedQty,
        rejectedQty,
        pendingProcesses: (row.processes || []).filter((process) => process.status !== 'COMPLETED').length,
        completionState: row.status === 'COMPLETED' ? 'YES' : 'NO',
        startDate: row.startDate,
        updatedAt: row.updatedAt
      }
    },
    searchKeys: ['jobCardNo', 'productName', 'processSequence', 'status'],
    statusKey: 'status',
    dateKey: 'startDate',
    notes: PRODUCTION_REPORT_GUIDANCE,
    columns: [
      buildColumn('Job Card', 'jobCardNo'),
      buildColumn('Product', 'productName'),
      buildColumn('Target Qty', 'targetQty', (row) => formatNumber(row.targetQty, 2)),
      buildColumn('Produced Qty', 'producedQty', (row) => formatNumber(row.producedQty, 2)),
      buildColumn('Rejected Qty', 'rejectedQty', (row) => formatNumber(row.rejectedQty, 2)),
      buildColumn('QC Required', 'qcRequired'),
      buildColumn('Complete Y/N', 'completionState')
    ],
    summary: (rows) => [
      { label: 'Job Cards', value: rows.length },
      { label: 'Produced Qty', value: formatNumber(sum(rows, (row) => row.producedQty), 2) },
      { label: 'Rejected Qty', value: formatNumber(sum(rows, (row) => row.rejectedQty), 2) },
      { label: 'Open WIP', value: rows.filter((row) => row.completionState !== 'YES').length }
    ]
  },
  {
    id: 'qc',
    label: 'Quality Integrity',
    icon: ShieldCheck,
    modules: ['qc_raw_material', 'qc_semi_finished', 'qc_process', 'qc_final'],
    endpoint: '/qc/reports',
    desc: 'QC reports, approval state, and stage-wise integrity.',
    buildParams: () => ({}),
    normalize: (row) => ({
      id: row.id,
      qcNo: row.qcNo,
      stage: row.stage,
      vendorName: row.grn?.po?.vendor?.companyName,
      result: row.passOrFail || row.result,
      status: row.status,
      createdAt: row.createdAt
    }),
    searchKeys: ['qcNo', 'stage', 'vendorName', 'result', 'status'],
    statusKey: 'status',
    dateKey: 'createdAt',
    columns: [
      buildColumn('QC No', 'qcNo'),
      buildColumn('Stage', 'stage'),
      buildColumn('Vendor', 'vendorName'),
      buildColumn('Result', 'result'),
      buildColumn('Status', 'status'),
      buildColumn('Created At', 'createdAt', (row) => formatDate(row.createdAt))
    ],
    summary: (rows) => [
      { label: 'QC Reports', value: rows.length },
      { label: 'Approved', value: rows.filter((row) => row.status === 'APPROVED').length },
      { label: 'Pending', value: rows.filter((row) => row.status === 'PENDING').length },
      { label: 'Fail / Hold', value: rows.filter((row) => String(row.result || '').toUpperCase().includes('FAIL')).length }
    ]
  },
  {
    id: 'sales',
    label: 'Revenue Streams',
    icon: TrendingUp,
    modules: ['sales_orders'],
    endpoint: '/sales-orders',
    desc: 'Sales order status, delivery pressure, and customer commitments.',
    buildParams: (filters) => ({
      search: filters.search || undefined,
      status: filters.status !== 'ALL' ? filters.status : undefined
    }),
    normalize: (row) => ({
      id: row.id,
      orderNo: row.orderNo,
      customerName: row.customerName,
      productName: row.productName,
      orderQty: row.orderQty || 0,
      status: row.status,
      commitmentDate: row.commitmentDate || row.deliveryDate || row.createdAt,
      assignedTo: row.assignedTo
    }),
    searchKeys: ['orderNo', 'customerName', 'productName', 'assignedTo', 'status'],
    statusKey: 'status',
    dateKey: 'commitmentDate',
    columns: [
      buildColumn('Order No', 'orderNo'),
      buildColumn('Customer', 'customerName'),
      buildColumn('Product', 'productName'),
      buildColumn('Order Qty', 'orderQty', (row) => formatNumber(row.orderQty, 2)),
      buildColumn('Status', 'status'),
      buildColumn('Commitment Date', 'commitmentDate', (row) => formatDate(row.commitmentDate))
    ],
    summary: (rows) => [
      { label: 'Orders', value: rows.length },
      { label: 'Confirmed', value: rows.filter((row) => String(row.status).toUpperCase().includes('APPROVED') || String(row.status).toUpperCase().includes('CONFIRMED')).length },
      { label: 'Pending', value: rows.filter((row) => String(row.status).toUpperCase().includes('PENDING')).length },
      { label: 'Customers', value: new Set(rows.map((row) => row.customerName).filter(Boolean)).size }
    ]
  }
]

const applyClientFilters = (rows, filters, config) => {
  const query = String(filters.search || '').trim().toLowerCase()
  const fromDate = filters.from ? new Date(filters.from) : null
  const toDate = filters.to ? new Date(filters.to) : null

  return rows.filter((row) => {
    const matchesSearch = !query || (config.searchKeys || []).some((key) => String(getValue(row, key) || '').toLowerCase().includes(query))
    const matchesDepartment = !filters.department || !config.departmentKey || String(getValue(row, config.departmentKey) || '') === filters.department
    const matchesStatus = !filters.status || filters.status === 'ALL' || !config.statusKey || String(getValue(row, config.statusKey) || '') === filters.status

    let matchesDate = true
    if (config.dateKey && (fromDate || toDate)) {
      const value = getValue(row, config.dateKey)
      const rowDate = value ? new Date(value) : null
      if (!rowDate || Number.isNaN(rowDate.getTime())) matchesDate = false
      if (matchesDate && fromDate && rowDate < fromDate) matchesDate = false
      if (matchesDate && toDate && rowDate > new Date(`${filters.to}T23:59:59`)) matchesDate = false
    }

    return matchesSearch && matchesDepartment && matchesStatus && matchesDate
  })
}

const hasAnyModuleRead = (user, modules = []) => {
  if (user?.role === 'ADMIN') return true
  return modules.some((moduleName) => user?.permissions?.some((permission) => permission.moduleName === moduleName && permission.canRead))
}

const getStatusOptions = (rows, config) => {
  if (!config?.statusKey) return [{ label: 'All Status', value: 'ALL' }]
  const statuses = [...new Set(rows.map((row) => String(getValue(row, config.statusKey) || '').trim()).filter(Boolean))]
  return [{ label: 'All Status', value: 'ALL' }, ...statuses.map((status) => ({ label: status, value: status }))]
}

export default function Reports() {
  const { user } = useSelector((state) => state.auth)
  const reportsPermission = usePermissions('reports')
  const [activeReport, setActiveReport] = useState('hr')
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [departments, setDepartments] = useState([])
  const [filters, setFilters] = useState({ from: '', to: '', search: '', department: '', status: 'ALL' })
  const [showPreview, setShowPreview] = useState(false)

  useEffect(() => {
    api.get('/departments').then((response) => setDepartments(response.data.data || [])).catch(() => {})
  }, [])

  const visibleReportTypes = useMemo(() => {
    return REPORT_TYPES.filter((report) => hasAnyModuleRead(user, report.modules))
  }, [user])

  useEffect(() => {
    if (!visibleReportTypes.length) return
    if (!visibleReportTypes.some((report) => report.id === activeReport)) {
      setActiveReport(visibleReportTypes[0].id)
    }
  }, [visibleReportTypes, activeReport])

  const activeConfig = useMemo(() => {
    return visibleReportTypes.find((report) => report.id === activeReport) || visibleReportTypes[0] || null
  }, [visibleReportTypes, activeReport])

  const statusOptions = useMemo(() => getStatusOptions(data, activeConfig), [data, activeConfig])

  const generateReport = async () => {
    if (!activeConfig) return
    setLoading(true)
    const tid = toast.loading('Preparing authorized report view...')
    try {
      const response = await api.get(activeConfig.endpoint, { params: activeConfig.buildParams(filters) })
      const normalizedRows = (response.data?.data || []).map((row) => activeConfig.normalize(row))
      const filteredRows = applyClientFilters(normalizedRows, filters, activeConfig)
      setData(filteredRows)
      toast.success(`${filteredRows.length} records ready for preview`, { id: tid })
    } catch (error) {
      toast.error('Report data load failed', { id: tid })
    } finally {
      setLoading(false)
    }
  }

  const handleExport = () => {
    if (!reportsPermission.canExport && user?.role !== 'ADMIN') {
      toast.error('Download permission required for reports')
      return
    }
    if (!data.length || !activeConfig) {
      toast.error('No report data available for download')
      return
    }
    exportToCSV(data, `${activeConfig.id}_report`, activeConfig.columns.map((column) => ({ label: column.label, key: column.key })))
    toast.success('Report downloaded')
  }

  const previewSummary = activeConfig?.summary ? activeConfig.summary(data) : []
  const previewColumns = activeConfig?.columns || []

  return (
    <>
      <div className="animate-fade-in space-y-10 pb-24 h-full overflow-y-auto custom-scrollbar pr-2 no-print">
        <PageHeader
          title="Reports & Print Preview"
          subtitle="Assigned module permissions ke hisaab se report data dekhein, preview karein, aur download karein."
          icon={<BarChart3 size={28} className="text-blue-600" />}
        />

        <div className="grid grid-cols-1 xl:grid-cols-4 gap-8">
          <div className="space-y-5">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] px-2 flex items-center gap-3">
              <Database size={14} /> Visible Reports
            </p>
            <div className="space-y-3">
              {visibleReportTypes.map((report) => {
                const Icon = report.icon
                const active = report.id === activeConfig?.id
                return (
                  <button
                    key={report.id}
                    onClick={() => {
                      setActiveReport(report.id)
                      setData([])
                      setFilters((prev) => ({ ...prev, status: 'ALL' }))
                    }}
                    className={`w-full group text-left p-5 rounded-[2rem] border transition-all duration-300 relative overflow-hidden ${
                      active
                        ? 'bg-blue-600 border-blue-600 text-white shadow-2xl shadow-blue-600/20'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/5 text-slate-500 hover:border-blue-500/40'
                    }`}
                  >
                    <div className="flex items-center gap-4 relative z-10">
                      <div className={`p-3 rounded-2xl ${active ? 'bg-white/15 text-white' : 'bg-blue-500/10 text-blue-600'}`}>
                        <Icon size={18} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-black uppercase tracking-widest">{report.label}</p>
                        <p className={`text-[9px] font-bold uppercase tracking-tight mt-1 ${active ? 'text-white/75' : 'text-slate-400'}`}>{report.desc}</p>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="xl:col-span-3 space-y-8">
            <div className="card p-8 bg-white/70 dark:bg-slate-900/70 backdrop-blur-3xl border-slate-200 dark:border-white/5 shadow-2xl">
              <div className="flex justify-between items-center mb-8">
                <h3 className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-tighter flex items-center gap-3">
                  <div className="p-3 bg-blue-600 rounded-2xl text-white shadow-xl shadow-blue-600/20">
                    <Filter size={18} />
                  </div>
                  Report Controls
                </h3>
                <button
                  onClick={() => setFilters({ from: '', to: '', search: '', department: '', status: 'ALL' })}
                  className="text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-blue-600 flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-white/5 rounded-xl transition-all"
                >
                  <RotateCcw size={14} /> Reset
                </button>
              </div>

              <div className="space-y-6">
                <div className="relative group">
                  <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 transition-colors" />
                  <input
                    className="input-field pl-11 font-bold"
                    placeholder="Search visible report data..."
                    value={filters.search}
                    onChange={(event) => setFilters((prev) => ({ ...prev, search: event.target.value }))}
                  />
                </div>

                <FormRow cols={4}>
                  <div>
                    <label className="label">From Date</label>
                    <input type="date" className="input-field font-black" value={filters.from} onChange={(event) => setFilters((prev) => ({ ...prev, from: event.target.value }))} />
                  </div>
                  <div>
                    <label className="label">Until Date</label>
                    <input type="date" className="input-field font-black" value={filters.to} onChange={(event) => setFilters((prev) => ({ ...prev, to: event.target.value }))} />
                  </div>
                  <ExcelFilter
                    label="Department"
                    placeholder="All Departments"
                    options={departments}
                    value={filters.department}
                    labelKey="name"
                    valueKey="name"
                    onChange={(value) => setFilters((prev) => ({ ...prev, department: value }))}
                    multiple={false}
                  />
                  <ExcelFilter
                    label="Status"
                    placeholder="All Status"
                    options={statusOptions}
                    value={filters.status}
                    labelKey="label"
                    valueKey="value"
                    onChange={(value) => setFilters((prev) => ({ ...prev, status: value || 'ALL' }))}
                    multiple={false}
                  />
                </FormRow>
              </div>

              <div className="flex flex-wrap gap-4 mt-8 pt-8 border-t dark:border-white/5">
                <button onClick={generateReport} className="btn-primary min-w-[220px] py-4 shadow-blue-500/30">
                  <Zap size={16} /> Generate Report
                </button>
                {data.length > 0 && (
                  <>
                    <button onClick={() => setShowPreview(true)} className="btn-secondary min-w-[220px] py-4 bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700 shadow-xl shadow-indigo-600/20">
                      <Eye size={16} /> Preview Report
                    </button>
                    {(reportsPermission.canExport || user?.role === 'ADMIN') && (
                      <button onClick={handleExport} className="btn-secondary min-w-[220px] py-4">
                        <Download size={16} /> Download CSV
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            <AnimatePresence mode="wait">
              {loading ? (
                <Spinner size="lg" />
              ) : data.length > 0 && activeConfig ? (
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="card overflow-hidden shadow-2xl border-slate-200 dark:border-white/5"
                >
                  <div className="px-8 py-5 bg-slate-900 flex justify-between items-center">
                    <div className="flex items-center gap-4">
                      <div className="p-3 bg-blue-600 rounded-xl text-white shadow-lg shadow-blue-500/40">
                        <Layers size={18} />
                      </div>
                      <div>
                        <p className="text-[11px] font-black text-white uppercase tracking-[0.3em]">{activeConfig.label}</p>
                        <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400 mt-1">{data.length} visible records</p>
                      </div>
                    </div>
                    <button onClick={() => setShowPreview(true)} className="p-3 rounded-2xl bg-white/10 hover:bg-blue-600 transition-all text-white shadow-xl">
                      <Printer size={16} />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 p-6 bg-slate-50 dark:bg-[#060912] border-b border-slate-200 dark:border-white/5">
                    {previewSummary.map((item, index) => (
                      <div key={`${item.label}-${index}`} className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-slate-900 p-4">
                        <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{item.label}</p>
                        <p className="mt-2 text-lg font-black text-slate-900 dark:text-white">{item.value}</p>
                      </div>
                    ))}
                  </div>

                  <div className="overflow-x-auto max-h-[520px] custom-scrollbar">
                    <table className="w-full">
                      <thead className="bg-white dark:bg-[#0f172a] border-b border-slate-100 dark:border-white/10">
                        <tr>
                          {previewColumns.map((column) => (
                            <th key={column.header} className="px-6 py-4 text-left text-[9px] font-black text-slate-400 uppercase tracking-[0.2em]">
                              {column.header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                        {data.slice(0, 20).map((row) => (
                          <tr key={row.id || row.employeeCode || row.orderNo} className="hover:bg-blue-50/30 dark:hover:bg-blue-600/5 transition-all">
                            {previewColumns.map((column) => (
                              <td key={`${row.id || row.employeeCode || row.orderNo}-${column.header}`} className="px-6 py-4 text-[10px] font-black text-slate-700 dark:text-slate-300 uppercase tracking-tight">
                                {column.render ? column.render(row) : toText(getValue(row, column.key))}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </motion.div>
              ) : (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <Empty message="Assigned report choose karke Generate Report dabaiye. Preview aur download permissions ke hisaab se enable honge." />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <Modal open={showPreview} onClose={() => setShowPreview(false)} title={`${activeConfig?.label || 'Report'} Preview`} size="2xl">
        <div className="space-y-5 py-4">
          <div className="max-h-[72vh] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-700 dark:bg-slate-900">
            {activeConfig && (
              <ReportPrintTemplate
                title={`${activeConfig.label} Report`}
                subtitle="Visible data based on assigned permissions and current filters"
                date={formatDateTime(new Date())}
                data={data}
                columns={previewColumns}
                summaryData={previewSummary}
                notes={activeConfig.notes || []}
                footerNote="This report is generated from the Nu-Cork ERP reports workspace for the current logged-in access scope."
              />
            )}
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
            <button className="btn-secondary" onClick={() => setShowPreview(false)}>Close Preview</button>
            {(reportsPermission.canExport || user?.role === 'ADMIN') && (
              <button className="btn-secondary px-8" onClick={handleExport}>
                <Download size={14} /> Download CSV
              </button>
            )}
            <button className="btn-primary px-10" onClick={() => window.print()}>
              <Printer size={14} /> Print
            </button>
          </div>
        </div>
      </Modal>

      {showPreview && activeConfig && (
        <div className="print-only">
          <ReportPrintTemplate
            title={`${activeConfig.label} Report`}
            subtitle="Visible data based on assigned permissions and current filters"
            date={formatDateTime(new Date())}
            data={data}
            columns={previewColumns}
            summaryData={previewSummary}
            notes={activeConfig.notes || []}
            footerNote="This report is generated from the Nu-Cork ERP reports workspace for the current logged-in access scope."
          />
        </div>
      )}
    </>
  )
}
