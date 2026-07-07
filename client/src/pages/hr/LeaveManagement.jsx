import { useEffect, useState, useMemo } from 'react'
import { useSelector } from 'react-redux'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, PageHeader, Spinner, Empty, FormRow, SearchableSelect, ExcelFilter, Badge, CalendarPicker, RecordPagination, useRecordPagination, HRRegisterPrintTemplate, LockedTodayField } from '../../components/ui'
import { usePermissions } from '../../hooks/usePermissions'
import { isSelfOnlyScope } from '../../utils/accessScope'
import { CalendarRange, Trash2, CheckCircle, XCircle, Edit, Plus, RotateCcw, User, Info, Printer } from 'lucide-react'

const formatDateInput = (date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const todayInputValue = () => {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date())
    const valueByType = Object.fromEntries(parts.map(part => [part.type, part.value]))
    return `${valueByType.year}-${valueByType.month}-${valueByType.day}`
  } catch {
    return formatDateInput(new Date())
  }
}

const toDateInputValue = (value) => {
  if (typeof value === 'undefined') return todayInputValue()
  if (!value) return ''
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  if (typeof value === 'string') {
    const isoDateTime = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/)
    const displayDate = value.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
    const parts = isoDateTime
      ? { year: Number(isoDateTime[1]), month: Number(isoDateTime[2]), day: Number(isoDateTime[3]) }
      : displayDate
      ? { year: Number(displayDate[3]), month: Number(displayDate[2]), day: Number(displayDate[1]) }
      : null
    if (parts) {
      const date = new Date(parts.year, parts.month - 1, parts.day)
      if (date.getFullYear() === parts.year && date.getMonth() === parts.month - 1 && date.getDate() === parts.day) {
        return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
      }
      return ''
    }
  }
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return formatDateInput(date)
}

const parseDateValue = (value) => {
  const text = String(value || '').trim()
  if (!text) return null
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const parsed = new Date(text)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  const indian = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/)
  const parts = iso
    ? { year: Number(iso[1]), month: Number(iso[2]) - 1, day: Number(iso[3]) }
    : indian
    ? { year: Number(indian[3]), month: Number(indian[2]) - 1, day: Number(indian[1]) }
    : null
  if (!parts) {
    const parsed = new Date(text)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }
  const date = new Date(parts.year, parts.month, parts.day)
  return date.getFullYear() === parts.year && date.getMonth() === parts.month && date.getDate() === parts.day ? date : null
}

const formatDateDisplay = (value) => {
  const date = parseDateValue(value)
  if (!date) return '-'
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${day}/${month}/${date.getFullYear()}`
}

const OTHER_REASON_VALUE = 'OTHERS'

const LEAVE_REASON_OPTIONS = [
  { label: 'Personal Work', value: 'PERSONAL_WORK' },
  { label: 'Medical / Health', value: 'MEDICAL' },
  { label: 'Family Function', value: 'FAMILY_FUNCTION' },
  { label: 'Emergency Work', value: 'EMERGENCY' },
  { label: 'Outstation Travel', value: 'TRAVEL' },
  { label: 'Bank / Government Work', value: 'GOVERNMENT_WORK' },
  { label: 'Others', value: OTHER_REASON_VALUE }
]

const reasonLabelByValue = LEAVE_REASON_OPTIONS.reduce((acc, option) => {
  acc[option.value] = option.label
  return acc
}, {})

const normalizeReasonState = (reason = '') => {
  const cleanReason = String(reason || '').trim()
  const matched = LEAVE_REASON_OPTIONS.find(option => option.value !== OTHER_REASON_VALUE && option.label.toLowerCase() === cleanReason.toLowerCase())
  if (matched) return { reasonType: matched.value, reason: matched.label, otherReason: '' }
  if (cleanReason) return { reasonType: OTHER_REASON_VALUE, reason: cleanReason, otherReason: cleanReason }
  return { reasonType: 'PERSONAL_WORK', reason: reasonLabelByValue.PERSONAL_WORK, otherReason: '' }
}

const createBlankLeave = () => ({
  employeeId: '',
  leaveType: 'CASUAL',
  startDate: toDateInputValue(),
  endDate: '',
  approvedStartDate: '',
  approvedEndDate: '',
  ...normalizeReasonState(''),
  status: 'PENDING'
})

const normalizeLeaveForm = (item = {}) => {
  const requestedStartDate = toDateInputValue(item.requestedStartDate || item.requestStartDate || item.requestedFromDate || item.startDate || item.fromDate || item.date || new Date())
  const requestedEndDate = toDateInputValue(item.requestedEndDate || item.requestEndDate || item.requestedToDate || item.endDate || item.toDate || item.startDate || item.date)
  return {
    ...createBlankLeave(),
    ...item,
    employeeId: item.employeeId || item.employee?.id || '',
    leaveType: item.leaveType || 'CASUAL',
    requestedStartDate,
    requestedEndDate,
    requestStartDate: requestedStartDate,
    requestEndDate: requestedEndDate,
    startDate: requestedStartDate,
    endDate: requestedEndDate,
    approvedStartDate: toDateInputValue(item.approvedStartDate || item.approvedFromDate || ''),
    approvedEndDate: toDateInputValue(item.approvedEndDate || item.approvedToDate || ''),
    ...normalizeReasonState(item.reason),
    status: item.status || 'PENDING'
  }
}

const buildLeavePayload = (form) => {
  const customReason = String(form.otherReason || '').trim()
  return {
    employeeId: form.employeeId,
    leaveType: form.leaveType || 'CASUAL',
    startDate: form.startDate || toDateInputValue(),
    endDate: form.endDate,
    reason: form.reasonType === OTHER_REASON_VALUE ? customReason : reasonLabelByValue[form.reasonType] || String(form.reason || '').trim(),
    status: form.status || 'PENDING'
  }
}

const displayDate = (value) => {
  return formatDateDisplay(value)
}

const getReturnTrackingLabel = (leave) => {
  const state = String(leave?.returnTrackingState || '').toUpperCase()
  if (state === 'RETURNED_EARLY') return `Returned early on ${displayDate(leave.actualReturnDate)}`
  if (state === 'RETURNED_LATE') return `${leave.overdueDays || 0} day(s) late return`
  if (state === 'RETURNED') return `Returned on ${displayDate(leave.actualReturnDate)}`
  if (state === 'OVERDUE') return `Still absent ${leave.overdueDays || 0} day(s) after approved until`
  if (state === 'AWAITING_RETURN') return 'Return punch not captured yet'
  if (state === 'SCHEDULED') return 'Leave not started yet'
  return '-'
}

export default function LeaveManagement() {
  const user = useSelector(state => state.auth.user)
  const selfScope = isSelfOnlyScope(user)
  const selfEmployee = user?.employee || null
  const { canWrite, canExecute, canDeleteSingle, canDeleteMulti } = usePermissions('hr_leaves')
  const [list, setList] = useState([])
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(createBlankLeave())
  const [editing, setEditing] = useState(null)
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [employeeFilterIds, setEmployeeFilterIds] = useState(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [monthFilter, setMonthFilter] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const [printPreview, setPrintPreview] = useState(false)
  const [printRecord, setPrintRecord] = useState(null)

  const load = async () => {
    setLoading(true)
    try {
      const [leaveRes, empRes, depRes] = await Promise.allSettled([
        api.get('/leaves'),
        api.get('/employees?minimal=true'),
        api.get('/departments')
      ])
      if (leaveRes.status !== 'fulfilled') throw leaveRes.reason
      const leaveRows = (leaveRes.value.data.data || []).map(normalizeLeaveForm)
      const employeeMap = new Map()
      if (selfEmployee?.id) employeeMap.set(selfEmployee.id, selfEmployee)
      leaveRows.forEach(row => {
        if (row.employee?.id) employeeMap.set(row.employee.id, row.employee)
      })
      if (empRes.status === 'fulfilled') {
        (empRes.value.data.data || []).forEach(employee => employeeMap.set(employee.id, employee))
      }
      const employeeRows = Array.from(employeeMap.values()).filter(Boolean)
      const departmentRows = depRes.status === 'fulfilled'
        ? (depRes.value.data.data || [])
        : Array.from(new Set(employeeRows.map(employee => employee.department).filter(Boolean))).map(name => ({ id: name, name }))
      setList(leaveRows)
      setEmployees(employeeRows)
      setDepartments(departmentRows)
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to load leave records')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return toast.error('Please select records to delete');
    if (!confirm(`Are you sure you want to delete ${selectedIds.length} leave records?`)) return;
    try {
      await Promise.all(selectedIds.map(id => api.delete(`/leaves/${id}`)));
      toast.success('Selected records deleted successfully');
      setSelectedIds([]);
      load();
    } catch (e) { toast.error('Some records could not be deleted'); }
  }

  const toggleSelectAll = (e) => setSelectedIds(e.target.checked ? pagedLeaves.map(item => item.id) : [])
  const toggleSelect = (id) => setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);

  const save = async () => {
    try {
      if (editing) return toast.error('Submitted leave request is locked. Use action approval only.')
      if (!form.employeeId || !form.startDate || !form.endDate) return toast.error('Personnel and leave dates are mandatory')
      const today = toDateInputValue()
      const startDate = toDateInputValue(form.startDate || today)
      const endDate = toDateInputValue(form.endDate)
      if (startDate < today) return toast.error('Requested From past date me select nahi kar sakte')
      if (endDate < today) return toast.error('Requested Until past date me select nahi kar sakte')
      if (endDate < startDate) return toast.error('Requested Until start date se pehle nahi ho sakti')
      if (form.reasonType === OTHER_REASON_VALUE && !String(form.otherReason || '').trim()) return toast.error('Others select kiya hai, reason fill karna mandatory hai')
      const payload = buildLeavePayload({ ...form, startDate, endDate })
      const tid = toast.loading('Processing leave record...')
      if (editing) await api.put(`/leaves/${editing}`, payload)
      else await api.post('/leaves', payload)
      toast.success(editing ? 'Leave protocol updated' : 'Leave request logged', { id: tid })
      setModal(false); load()
    } catch (e) { toast.error(e.response?.data?.message || 'Error processing leave') }
  }

  const approve = async (id, status) => {
    if (!canExecute) return toast.error('Action permission required for leave approval')
    const today = toDateInputValue()
    const requestedStartDate = toDateInputValue(form.requestedStartDate || form.startDate)
    const requestedEndDate = toDateInputValue(form.requestedEndDate || form.endDate)
    const minimumApprovalStart = requestedStartDate
    const approvedStartDate = toDateInputValue(form.approvedStartDate || form.approvedFromDate || minimumApprovalStart)
    const approvedEndDate = toDateInputValue(form.approvedEndDate || form.approvedToDate || requestedEndDate || minimumApprovalStart)
    if (status === 'APPROVED') {
      if (!approvedStartDate || !approvedEndDate) return toast.error('Approved From and Until date required')
      if (requestedEndDate && requestedEndDate < today) return toast.error('Past leave request approve nahi ho sakti. Is request ko reject karein.')
      if (approvedStartDate < minimumApprovalStart) return toast.error(`Approved From ${displayDate(minimumApprovalStart)} se pehle nahi ho sakta`)
      if (approvedEndDate < approvedStartDate) return toast.error('Approved Leave Until approved from date se pehle nahi ho sakti')
    }
    const tid = toast.loading(`Setting status to ${status}...`)
    try {
      const approvedAt = new Date().toISOString()
      await api.put(`/leaves/${id}`, { status, approvedAt, approvalDate: approvedAt, approvedStartDate, approvedEndDate })
      toast.success(`Leave status updated to ${status}`, { id: tid })
      setModal(false)
      setEditing(null)
      load()
    } catch (e) { toast.error(e.response?.data?.message || 'Action failed', { id: tid }) }
  }

  const filteredDepartments = useMemo(() => {
    const visibleDepts = new Set(list.map(i => i.employee?.department).filter(Boolean))
    return departments.filter(d => visibleDepts.has(d.name))
  }, [departments, list])

  const filteredStatuses = useMemo(() => {
    const visibleStatuses = new Set(list.map(i => i.status).filter(Boolean))
    return ['PENDING', 'APPROVED', 'REJECTED'].map(s => ({ label: s, value: s })).filter(s => visibleStatuses.has(s.value))
  }, [list])

  const filteredEmployeeNameOptions = useMemo(() => {
    let base = list
    if (departmentFilter) base = base.filter(i => i.employee?.department === departmentFilter)
    if (statusFilter) base = base.filter(i => i.status === statusFilter)
    if (monthFilter) base = base.filter(i => String(i.startDate || '').slice(0, 7) === monthFilter || String(i.endDate || '').slice(0, 7) === monthFilter)
    
    const exitingIds = new Set(base.map(item => item.employeeId).filter(Boolean))
    return employees.filter(emp => exitingIds.has(emp.id)).map(emp => ({ 
      label: `${emp.employeeCode} - ${emp.name}`, 
      value: emp.id, 
      subLabel: emp.department 
    }))
  }, [employees, list, departmentFilter, statusFilter, monthFilter])

  const filtered = useMemo(() => {
    return list.filter(item => {
      const matchesDepartment = !departmentFilter || item.employee?.department === departmentFilter
      const matchesEmployee = employeeFilterIds === null || employeeFilterIds.includes(item.employeeId)
      const matchesStatus = !statusFilter || item.status === statusFilter
      const matchesMonth = !monthFilter || String(item.startDate || '').slice(0, 7) === monthFilter || String(item.endDate || '').slice(0, 7) === monthFilter
      return matchesDepartment && matchesEmployee && matchesStatus && matchesMonth
    })
  }, [list, departmentFilter, employeeFilterIds, statusFilter, monthFilter])

  const leavePagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ departmentFilter, employeeFilterIds, statusFilter, monthFilter })
  })
  const pagedLeaves = leavePagination.pageRecords

  const selectedEmployeeData = employees.find(e => e.id === form.employeeId)
  const lastLeave = form.employeeId
    ? [...list]
        .filter(item => item.employeeId === form.employeeId && item.id !== editing && item.status === 'APPROVED')
        .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime())[0]
    : null
  const leaveDays = (startDate, endDate) => {
    const start = parseDateValue(startDate)
    const end = parseDateValue(endDate)
    if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0
    return Math.max(1, Math.round((end - start) / 86400000) + 1)
  }
  const formatLeaveDate = (date) => {
    return formatDateDisplay(date)
  }
  const leavePrintSummary = [
    { label: 'Records', value: filtered.length },
    { label: 'Pending', value: filtered.filter(item => item.status === 'PENDING').length },
    { label: 'Approved', value: filtered.filter(item => item.status === 'APPROVED').length },
    { label: 'Rejected', value: filtered.filter(item => ['REJECTED', 'DECLINED'].includes(item.status)).length },
  ]
  const getLeaveApprovalRange = (item) => {
    const approvedFrom = item?.approvedStartDate || item?.approvedFromDate || item?.startDate
    const approvedUntil = item?.approvedEndDate || item?.approvedToDate || item?.endDate
    if (!approvedFrom && !approvedUntil) return '-'
    return `${displayDate(approvedFrom)} to ${displayDate(approvedUntil)}`
  }
  const getLeaveApprovedDays = (item) => {
    if (Number(item?.approvedDays) > 0) return Number(item.approvedDays)
    if (Number(item?.plannedLeaveDays) > 0) return Number(item.plannedLeaveDays)
    const approvedFrom = item?.approvedStartDate || item?.approvedFromDate || item?.plannedLeaveStartDate || item?.startDate
    const approvedUntil = item?.approvedEndDate || item?.approvedToDate || item?.plannedLeaveEndDate || item?.endDate
    return leaveDays(approvedFrom, approvedUntil)
  }
  const getLeaveConsumedDays = (item) => {
    const status = String(item?.status || '').toUpperCase()
    const trackingState = String(item?.returnTrackingState || '').toUpperCase()
    const hasReturned = trackingState.startsWith('RETURNED')
    if (status === 'APPROVED') {
      if (hasReturned && Number(item?.actualLeaveDays) >= 0) return Number(item.actualLeaveDays)

      const approvedFrom = item?.approvedStartDate || item?.approvedFromDate || item?.plannedLeaveStartDate || item?.startDate
      const approvedUntil = item?.approvedEndDate || item?.approvedToDate || item?.plannedLeaveEndDate || item?.endDate
      const startValue = toDateInputValue(approvedFrom)
      const endValue = toDateInputValue(approvedUntil)
      const todayValue = todayInputValue()

      if (startValue && todayValue < startValue) return 0
      if (startValue && endValue) {
        const consumedUntil = todayValue && todayValue < endValue ? todayValue : endValue
        return leaveDays(startValue, consumedUntil)
      }
      if (Number(item?.approvedDays) > 0) return Number(item.approvedDays)
    }
    if (Number(item?.actualLeaveDays) > 0 && hasReturned) return Number(item.actualLeaveDays)
    if (Number(item?.plannedLeaveDays) > 0) return Number(item.plannedLeaveDays)
    return leaveDays(item?.startDate, item?.endDate)
  }
  const getLeaveLifecycleStatus = (item) => {
    const status = String(item?.status || '').toUpperCase()
    if (status !== 'APPROVED') return status || '-'
    const trackingState = String(item?.returnTrackingState || '').toUpperCase()
    if (trackingState === 'RETURNED_EARLY') return 'COMPLETED EARLY'
    if (trackingState === 'RETURNED' || trackingState === 'RETURNED_LATE') return 'COMPLETED'
    if (trackingState === 'OVERDUE') return 'OVERDUE'
    if (trackingState === 'SCHEDULED') return 'SCHEDULED'
    const startValue = toDateInputValue(item?.approvedStartDate || item?.approvedFromDate || item?.plannedLeaveStartDate || item?.startDate)
    const endValue = toDateInputValue(item?.approvedEndDate || item?.approvedToDate || item?.plannedLeaveEndDate || item?.endDate)
    const todayValue = todayInputValue()
    if (startValue && todayValue < startValue) return 'SCHEDULED'
    if (endValue && todayValue > endValue) return 'COMPLETED'
    return 'RUNNING'
  }
  const leaveLifecycleClass = (state) => {
    if (state === 'RUNNING') return 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300'
    if (state === 'COMPLETED' || state === 'COMPLETED EARLY') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
    if (state === 'OVERDUE') return 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300'
    if (state === 'SCHEDULED') return 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-300'
    return 'border-slate-500/30 bg-slate-500/10 text-slate-500 dark:text-slate-300'
  }
  const getLeaveApprovedBy = (item) => item?.approvedBy || (item?.status === 'APPROVED' ? 'HR / Admin' : '-')
  const leavePrintColumns = [
    { label: 'Employee', key: item => `${item.employee?.employeeCode || '-'} - ${item.employee?.name || '-'}` },
    { label: 'Department', key: 'employee.department' },
    { label: 'Leave Type', key: 'leaveType' },
    { label: 'From', key: item => displayDate(item.startDate) },
    { label: 'Until', key: item => displayDate(item.endDate) },
    { label: 'Approved Days', key: item => getLeaveApprovedDays(item), align: 'center' },
    { label: 'Consumed Leave', key: item => getLeaveConsumedDays(item), align: 'center' },
    { label: 'Leave State', key: item => getLeaveLifecycleStatus(item), align: 'center' },
    { label: 'Reason', key: 'reason' },
    { label: 'Status', key: 'status', align: 'center' },
    { label: 'Approved By', key: item => getLeaveApprovedBy(item) },
  ]
  const singleLeavePrintColumns = leavePrintColumns.filter(column => !['Approved Days', 'Consumed Leave', 'Leave State', 'Status', 'Approved By'].includes(column.label))
  const isLeaveLockedForEdit = Boolean(editing)
  const today = toDateInputValue()
  const requestedApprovalStart = toDateInputValue(form.requestedStartDate || form.startDate)
  const requestedApprovalEnd = toDateInputValue(form.requestedEndDate || form.endDate)
  const minimumApprovalStart = requestedApprovalStart
  const rawApprovalStart = toDateInputValue(form.approvedStartDate || form.approvedFromDate || '')
  const rawApprovalEnd = toDateInputValue(form.approvedEndDate || form.approvedToDate || '')
  const approvalStartValue = rawApprovalStart || minimumApprovalStart
  const approvalEndValue = rawApprovalEnd || requestedApprovalEnd || minimumApprovalStart
  const approvalWindowExpired = Boolean(requestedApprovalEnd && requestedApprovalEnd < today)

  return (
    <>
    <div className="record-page-shell no-print">
      <PageHeader 
        title="Leave Registry" 
        subtitle="Orchestrate personnel absence requests, departmental coverage, and leave balance protocols."
        icon={<CalendarRange size={24} className="text-indigo-600" />}
        actions={<div className="flex gap-3">
          <button className="btn-secondary h-[42px]" onClick={() => setPrintPreview(true)}>
            <Printer size={14} /> Print Preview
          </button>
          {canWrite && <>
          {canDeleteMulti && selectedIds.length > 0 && (
            <button className="btn-secondary text-rose-600 border-rose-200 bg-rose-50 hover:bg-rose-600 hover:text-white" onClick={handleBulkDelete}>
              <Trash2 size={14} /> Delete Selected ({selectedIds.length})
            </button>
          )}
          <button className="btn-primary" onClick={() => {
            setForm({ ...createBlankLeave(), employeeId: selfScope ? (selfEmployee?.id || '') : '' });
            setEditing(null);
            setModal(true);
          }}><Plus size={14} /> Log Request</button>
          </>}
        </div>} 
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-end">
          <CalendarPicker
            mode="month"
            label="Leave Month"
            value={monthFilter}
            onChange={setMonthFilter}
            placeholder="Select month"
          />
          <ExcelFilter
            label="Department"
            options={filteredDepartments}
            value={departmentFilter}
            labelKey="name" valueKey="name"
            onChange={v => { setDepartmentFilter(v); setEmployeeFilterIds(null) }}
            placeholder="All Departments"
            multiple={false}
          />
          <ExcelFilter
            label="Employee"
            options={filteredEmployeeNameOptions}
            value={employeeFilterIds}
            onChange={setEmployeeFilterIds}
            placeholder="All Employees"
          />
          <ExcelFilter
            label="Status"
            options={filteredStatuses}
            value={statusFilter}
            onChange={setStatusFilter}
            placeholder="All Status"
            multiple={false}
          />
          <button onClick={() => { setDepartmentFilter(''); setEmployeeFilterIds(null); setStatusFilter(''); setMonthFilter('') }} className="btn-secondary px-6 h-[42px] w-full"><RotateCcw size={14} /> Reset Filters</button>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 dark:bg-gray-800">
                <tr>
                  {canDeleteMulti && (
                    <th className="px-6 py-3 w-10">
                      <input type="checkbox" className="accent-indigo-600 w-4 h-4" onChange={toggleSelectAll} checked={pagedLeaves.length > 0 && pagedLeaves.every(item => selectedIds.includes(item.id))} />
                    </th>
                  )}
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Personnel Details</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Reason</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Requested Tenure</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Approved Days</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Consumed Leave</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Leave State</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Approval Status</th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filtered.length === 0 ? (
                  <tr><td colSpan={canDeleteMulti ? 9 : 8}><Empty /></td></tr>
                ) : pagedLeaves.map(item => (
                      <tr key={item.id} data-record-id={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    {canDeleteMulti && (
                      <td className="px-6 py-4">
                        <input type="checkbox" className="accent-indigo-600 w-4 h-4" checked={selectedIds.includes(item.id)} onChange={() => toggleSelect(item.id)} />
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                          <User size={14} />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{item.employee?.name || 'Unknown'}</span>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{item.employee?.employeeCode || '-'}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 text-[10px] text-gray-500 dark:text-gray-300 font-bold uppercase tracking-tight">
                        <Info size={12} className="shrink-0" /> <span className="truncate max-w-[190px]">{item.reason || '-'}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-xs font-black text-gray-700 dark:text-gray-300 uppercase tracking-tighter">{displayDate(item.startDate)}</span>
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">UNTIL {displayDate(item.endDate)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex rounded-full border border-indigo-500/25 bg-indigo-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-300">
                        {getLeaveApprovedDays(item)} Day(s)
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex rounded-full border border-cyan-500/25 bg-cyan-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-cyan-600 dark:text-cyan-300">
                        {getLeaveConsumedDays(item)} Day(s)
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-widest ${leaveLifecycleClass(getLeaveLifecycleStatus(item))}`}>
                        {getLeaveLifecycleStatus(item)}
                      </span>
                    </td>
                    <td className="px-6 py-4"><Badge status={item.status} /></td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setPrintRecord(item)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="Print Preview"><Printer size={14} /></button>
                        <button onClick={() => { setForm(normalizeLeaveForm(item)); setEditing(item.id); setModal(true) }} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="Correct Entry"><Edit size={14} /></button>
                        {canDeleteSingle && <button onClick={() => { if(confirm('Permanently delete this leave record?')) api.delete(`/leaves/${item.id}`).then(load) }} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest text-rose-600" title="Delete Record"><Trash2 size={14} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={leavePagination.page}
            totalRecords={leavePagination.totalRecords}
            pageSize={leavePagination.pageSize}
            onPageChange={leavePagination.setPage}
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Revise Absence Protocol' : 'Log New Tenure Request'} size="xl" autoFocusFirst={false}>
        <div className="space-y-6 py-6">
          {isLeaveLockedForEdit && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[10px] font-black uppercase tracking-widest text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
              Submitted leave request is locked. Use approve or reject from this footer.
            </div>
          )}
          {isLeaveLockedForEdit ? (
            <div>
              <label className="label uppercase tracking-widest">Personnel Selection *</label>
              <div className="input-field flex items-center font-black uppercase tracking-tight text-gray-500 dark:text-gray-400">
                {selectedEmployeeData ? `${selectedEmployeeData.employeeCode} - ${selectedEmployeeData.name}` : '-'}
              </div>
            </div>
          ) : (
            selfScope ? (
              <div>
                <label className="label uppercase tracking-widest">Personnel Selection *</label>
                <div className="input-field flex items-center font-black uppercase tracking-tight text-gray-700 dark:text-gray-200">
                  {selfEmployee ? `${selfEmployee.employeeCode || ''} - ${selfEmployee.name || user?.name || ''}` : 'Self employee record not linked'}
                </div>
              </div>
            ) : (
              <SearchableSelect
                label="Personnel Selection *"
                options={employees.filter(e => e.isActive || e.id === form.employeeId).map(e => ({ ...e, label: `${e.employeeCode} - ${e.name}`, value: e.id }))}
                value={form.employeeId}
                onChange={val => setForm({ ...form, employeeId: val })}
                placeholder="Search organizational directory..."
                openOnFocus={false}
              />
            )
          )}
          {!isLeaveLockedForEdit && (
            <LockedTodayField
              label="Request Date"
              hint="Request jis din add hogi, wahi date system lock karega."
            />
          )}
          <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-4 dark:border-sky-500/20 dark:bg-sky-500/10">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-sky-700 dark:text-sky-300">Employee Requested Leave</p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isLeaveLockedForEdit ? 'Employee ne originally ye date range request ki thi.' : 'Requested leave range yahin maintain hogi.'}
                </p>
              </div>
              <span className="rounded-full border border-sky-200 bg-white px-3 py-1 text-[10px] font-black uppercase tracking-widest text-sky-700 dark:border-sky-500/20 dark:bg-black/20 dark:text-sky-200">
                {leaveDays(form.requestedStartDate || form.startDate, form.requestedEndDate || form.endDate)} Day(s)
              </span>
            </div>
            {isLeaveLockedForEdit ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-sky-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Requested From</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{displayDate(form.requestedStartDate || form.startDate)}</p>
                </div>
                <div className="rounded-xl border border-sky-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Requested Until</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{displayDate(form.requestedEndDate || form.endDate)}</p>
                </div>
              </div>
            ) : (
              <FormRow cols={2}>
                <CalendarPicker
                  label="Requested From"
                  value={form.startDate || toDateInputValue()}
                  onChange={val => {
                    const startDate = toDateInputValue(val)
                    const today = toDateInputValue()
                    const endDate = toDateInputValue(form.endDate)
                    if (startDate && startDate < today) {
                      toast.error('Requested From past date me select nahi kar sakte')
                      setForm({ ...form, startDate })
                      return
                    }
                    if (startDate && endDate && endDate < startDate) {
                      toast.error('Requested Until start date se pehle nahi ho sakti')
                      setForm({ ...form, startDate })
                      return
                    }
                    setForm({ ...form, startDate })
                  }}
                />
                <CalendarPicker
                  label="Requested Until"
                  value={form.endDate}
                  onChange={val => {
                    const endDate = toDateInputValue(val)
                    if (endDate && endDate < toDateInputValue()) {
                      toast.error('Requested Until past date me select nahi kar sakte')
                      setForm({ ...form, endDate })
                      return
                    }
                    if (endDate && form.startDate && endDate < toDateInputValue(form.startDate)) {
                      toast.error('Requested Until start date se pehle nahi ho sakti')
                      setForm({ ...form, endDate })
                      return
                    }
                    setForm({ ...form, endDate })
                  }}
                />
              </FormRow>
            )}
          </div>
          {isLeaveLockedForEdit && (
            <div className="rounded-2xl border border-violet-200 bg-violet-50/80 p-4 dark:border-violet-500/20 dark:bg-violet-500/10">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-violet-700 dark:text-violet-300">Approval Details</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Approved date aur final decision yaha show hoga.</p>
                </div>
                <Badge status={form.status || 'PENDING'} />
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Approved Date</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{displayDate(form.approvedAt || form.approvalDate)}</p>
                </div>
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Approved By</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{form.approvedBy || '-'}</p>
                </div>
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Approved From</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{displayDate(form.approvedStartDate || form.approvedFromDate)}</p>
                </div>
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Approved Until</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{displayDate(form.approvedEndDate || form.approvedToDate)}</p>
                </div>
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Approved Days</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">
                    {leaveDays(form.approvedStartDate || form.approvedFromDate || form.startDate, form.approvedEndDate || form.approvedToDate || form.endDate)} Day(s)
                  </p>
                </div>
              </div>
            </div>
          )}
          <FormRow cols={!isLeaveLockedForEdit && form.reasonType === OTHER_REASON_VALUE ? 2 : 1}>
            {isLeaveLockedForEdit ? (
              <div>
                <label className="label">Reason</label>
                <div className="input-field flex items-center font-black text-gray-500 dark:text-gray-400">{form.reason || '-'}</div>
              </div>
            ) : (
              <SearchableSelect
                label="Reason"
                options={LEAVE_REASON_OPTIONS}
                value={form.reasonType}
                onChange={value => {
                  const reason = value === OTHER_REASON_VALUE ? form.otherReason : reasonLabelByValue[value]
                  setForm({ ...form, reasonType: value, reason, otherReason: value === OTHER_REASON_VALUE ? form.otherReason : '' })
                }}
                placeholder="Choose reason..."
                openOnFocus={false}
              />
            )}
            {form.reasonType === OTHER_REASON_VALUE && (
              <div>
                <label className="label">Other Reason *</label>
                <input
                  className={`input-field font-bold ${isLeaveLockedForEdit ? 'cursor-not-allowed bg-gray-50 text-gray-500 dark:bg-gray-900 dark:text-gray-400' : ''}`}
                  value={form.otherReason || ''}
                  onChange={e => setForm({ ...form, otherReason: e.target.value, reason: e.target.value })}
                  placeholder="Reason type karein..."
                  readOnly={isLeaveLockedForEdit}
                />
              </div>
            )}
          </FormRow>
          <div>
            <label className="label">Justification Reason</label>
            <textarea
              className="input-field font-medium"
              rows={4}
              value={form.reasonType === OTHER_REASON_VALUE ? form.otherReason : form.reason}
              onChange={e => {
                if (form.reasonType === OTHER_REASON_VALUE) setForm({ ...form, otherReason: e.target.value, reason: e.target.value })
                else setForm({ ...form, reason: e.target.value })
              }}
              readOnly={isLeaveLockedForEdit || form.reasonType !== OTHER_REASON_VALUE}
              placeholder={form.reasonType === OTHER_REASON_VALUE ? 'State primary objective or necessity for absence tenure...' : 'Reason dropdown se auto fill hoga'}
            />
          </div>
          {form.employeeId && (
            <div className="rounded-2xl border border-indigo-100 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-900/20 p-4">
              <div className="mb-3 flex items-center gap-3">
                <div className="rounded-xl bg-indigo-600 p-2 text-white"><Info size={16} /></div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600">Last Leave Details</p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">{selectedEmployeeData?.employeeCode} - {selectedEmployeeData?.name}</p>
                </div>
              </div>
              {lastLeave ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
                  <div className="rounded-xl bg-white/80 dark:bg-gray-900/50 p-3">
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Approved Leave</p>
                    <p className="mt-1 text-xs font-black text-gray-900 dark:text-white">
                      {formatLeaveDate(lastLeave.plannedLeaveStartDate || lastLeave.startDate)} to {formatLeaveDate(lastLeave.plannedLeaveEndDate || lastLeave.endDate)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/80 dark:bg-gray-900/50 p-3">
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Leave Count</p>
                    <p className="mt-1 text-xs font-black text-gray-900 dark:text-white">
                      {typeof lastLeave.actualLeaveDays === 'number' ? lastLeave.actualLeaveDays : leaveDays(lastLeave.startDate, lastLeave.endDate)} day(s)
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/80 dark:bg-gray-900/50 p-3">
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Tracked Return</p>
                    <p className="mt-1 text-xs font-black text-gray-900 dark:text-white">
                      {lastLeave.actualReturnDate ? formatLeaveDate(lastLeave.actualReturnDate) : 'Attendance not captured'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/80 dark:bg-gray-900/50 p-3">
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Return Status</p>
                    <p className="mt-1 text-xs font-black text-gray-900 dark:text-white line-clamp-2">{getReturnTrackingLabel(lastLeave)}</p>
                  </div>
                  <div className="rounded-xl bg-white/80 dark:bg-gray-900/50 p-3">
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Reason</p>
                    <p className="mt-1 text-xs font-black text-gray-900 dark:text-white line-clamp-2">{lastLeave.reason || '-'}</p>
                  </div>
                </div>
              ) : (
                <p className="rounded-xl bg-white/80 dark:bg-gray-900/50 p-3 text-xs font-black uppercase tracking-wider text-gray-500">No previous leave found for this employee.</p>
              )}
            </div>
          )}
          {editing && form.status === 'PENDING' && canExecute && (
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/80 p-4 dark:border-indigo-500/20 dark:bg-indigo-500/10">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-300">Approval Tenure</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Approval requested from date se pehle nahi ja sakta. HR approved range ko aage shift kar sakta hai.
                  </p>
                </div>
                <span className="rounded-full border border-indigo-200 bg-white px-3 py-1 text-[10px] font-black uppercase tracking-widest text-indigo-700 dark:border-indigo-500/20 dark:bg-black/20 dark:text-indigo-200">
                  {leaveDays(approvalStartValue, approvalEndValue)} Day(s)
                </span>
              </div>
              {approvalWindowExpired && (
                <div className="mb-3 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-[11px] font-black uppercase tracking-wide text-amber-700 dark:text-amber-200">
                  Ye leave request past me close ho chuki hai. Isko approve nahi kar sakte, reject action use karein.
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <CalendarPicker
                  label="Approved From"
                  value={approvalStartValue}
                  onChange={val => {
                    const nextStart = toDateInputValue(val)
                    if (!nextStart) {
                      setForm({ ...form, approvedStartDate: '' })
                      return
                    }
                    if (nextStart < minimumApprovalStart) {
                      toast.error(`Approved From ${displayDate(minimumApprovalStart)} se pehle nahi ho sakta`)
                      setForm({ ...form, approvedStartDate: nextStart })
                      return
                    }
                    if (approvalEndValue && approvalEndValue < nextStart) {
                      toast.error('Approved Until approved from date se pehle nahi ho sakti')
                      setForm({ ...form, approvedStartDate: nextStart })
                      return
                    }
                    setForm({ ...form, approvedStartDate: nextStart })
                  }}
                />
                <CalendarPicker
                  label="Approved Until"
                  value={approvalEndValue}
                  onChange={val => {
                    const nextEnd = toDateInputValue(val)
                    if (!nextEnd) {
                      setForm({ ...form, approvedEndDate: '' })
                      return
                    }
                    if (nextEnd < minimumApprovalStart) {
                      toast.error(`Approved Until ${displayDate(minimumApprovalStart)} se pehle nahi ho sakti`)
                      setForm({ ...form, approvedEndDate: nextEnd })
                      return
                    }
                    if (approvalStartValue && nextEnd < approvalStartValue) {
                      toast.error('Approved Leave Until approved from date se pehle nahi ho sakti')
                      setForm({ ...form, approvedEndDate: nextEnd })
                      return
                    }
                    setForm({ ...form, approvedEndDate: nextEnd })
                  }}
                />
                <div className="rounded-xl bg-white/80 p-3 dark:bg-gray-900/50">
                  <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Approval Days</p>
                  <p className="mt-1 text-xs font-black text-gray-900 dark:text-white">{leaveDays(approvalStartValue, approvalEndValue)} day(s)</p>
                </div>
              </div>
            </div>
          )}
          <div className="flex flex-col gap-3 border-t pt-6 dark:border-gray-800 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-3">
              {editing && form.status === 'PENDING' && canExecute && (
                <>
                  <button
                    type="button"
                    disabled={approvalWindowExpired}
                    title={approvalWindowExpired ? 'Past leave request approve nahi ho sakti' : 'Approve leave'}
                    className={`inline-flex h-11 min-w-[145px] items-center justify-center gap-2 rounded-xl border border-emerald-400/50 px-5 text-xs font-black uppercase tracking-widest text-white shadow-lg shadow-emerald-950/25 transition focus:outline-none focus:ring-2 focus:ring-emerald-300 ${
                      approvalWindowExpired ? 'cursor-not-allowed bg-emerald-900/50 opacity-60' : 'bg-emerald-600 hover:bg-emerald-500'
                    }`}
                    onClick={() => approve(editing, 'APPROVED')}
                  >
                    <CheckCircle size={15} /> Approve
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-11 min-w-[145px] items-center justify-center gap-2 rounded-xl border border-rose-400/50 bg-rose-600 px-5 text-xs font-black uppercase tracking-widest text-white shadow-lg shadow-rose-950/25 transition hover:bg-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-300"
                    onClick={() => approve(editing, 'REJECTED')}
                  >
                    <XCircle size={15} /> Reject
                  </button>
                </>
              )}
            </div>
            <div className="flex gap-3">
              <button className="btn-secondary" onClick={() => setModal(false)}>Cancel Action</button>
              {!editing && <button className="btn-primary px-10" onClick={save}>Authorize Log</button>}
            </div>
          </div>
        </div>
      </Modal>

      <Modal open={printPreview} onClose={() => setPrintPreview(false)} title="Leave Registry Print Preview" size="2xl">
        <div className="space-y-5 py-4">
          <div className="flex justify-end gap-3 border-b border-slate-200/80 pb-4 dark:border-white/10">
            <button className="btn-secondary" onClick={() => setPrintPreview(false)}>Close Preview</button>
            <button className="btn-primary px-10" onClick={() => window.print()}><Printer size={14} /> Print</button>
          </div>
          <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-700 dark:bg-slate-900">
            <HRRegisterPrintTemplate
              title="Leave Registry Register"
              subtitle="Employee absence requests, approval status, and tenure summary"
              documentCode="HR-LEAVE-REGISTER"
              records={filtered}
              columns={leavePrintColumns}
              summary={leavePrintSummary}
            />
          </div>
        </div>
      </Modal>
      <Modal open={!!printRecord} onClose={() => setPrintRecord(null)} title="Leave Record Print Preview" size="2xl">
        {printRecord && (
          <div className="space-y-5 py-4">
            <div className="flex justify-end gap-3 border-b border-slate-200/80 pb-4 dark:border-white/10">
              <button className="btn-secondary" onClick={() => setPrintRecord(null)}>Close Preview</button>
              <button className="btn-primary px-10" onClick={() => window.print()}><Printer size={14} /> Print</button>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-700 dark:bg-slate-900">
              <HRRegisterPrintTemplate
                title="Leave Registry Register"
                subtitle="Single leave request preview"
                documentCode="HR-LEAVE-REGISTER"
                records={[printRecord]}
                columns={singleLeavePrintColumns}
                summary={[
                  { label: 'Employee', value: printRecord.employee?.name || '-' },
                  { label: 'Status', value: printRecord.status || '-' },
                  { label: 'Approved Days', value: getLeaveApprovedDays(printRecord) },
                  { label: 'Consumed Leave', value: getLeaveConsumedDays(printRecord) },
                  { label: 'Leave State', value: getLeaveLifecycleStatus(printRecord) },
                  { label: 'Approved By', value: getLeaveApprovedBy(printRecord) },
                  { label: 'Approved On', value: displayDate(printRecord.approvedAt || printRecord.approvalDate) },
                  { label: 'Approved Leave', value: getLeaveApprovalRange(printRecord) },
                ]}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
    {printPreview && (
      <div className="print-only">
        <HRRegisterPrintTemplate
          title="Leave Registry Register"
          subtitle="Employee absence requests, approval status, and tenure summary"
          documentCode="HR-LEAVE-REGISTER"
          records={filtered}
          columns={leavePrintColumns}
          summary={leavePrintSummary}
        />
      </div>
    )}
    {printRecord && (
      <div className="print-only">
        <HRRegisterPrintTemplate
          title="Leave Registry Register"
          subtitle="Single leave request preview"
          documentCode="HR-LEAVE-REGISTER"
          records={[printRecord]}
          columns={singleLeavePrintColumns}
          summary={[
            { label: 'Employee', value: printRecord.employee?.name || '-' },
            { label: 'Status', value: printRecord.status || '-' },
            { label: 'Approved Days', value: getLeaveApprovedDays(printRecord) },
            { label: 'Consumed Leave', value: getLeaveConsumedDays(printRecord) },
            { label: 'Leave State', value: getLeaveLifecycleStatus(printRecord) },
            { label: 'Approved By', value: getLeaveApprovedBy(printRecord) },
            { label: 'Approved On', value: displayDate(printRecord.approvedAt || printRecord.approvalDate) },
            { label: 'Approved Leave', value: getLeaveApprovalRange(printRecord) },
          ]}
        />
      </div>
    )}
    </>
  )
}
