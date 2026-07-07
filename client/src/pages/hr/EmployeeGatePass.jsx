import { useEffect, useState, useRef } from 'react'
import { useSelector } from 'react-redux'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, Badge, PageHeader, Spinner, Empty, FormRow, SearchableSelect, ExcelFilter, ExportButton, ImportButton, RecordPagination, useRecordPagination, RecordSearchFilter } from '../../components/ui'
import { LogOut, LogIn, Trash2, Edit, Plus, RotateCcw, User, FileText, Clock, Search, ShieldCheck, CheckCircle2, XCircle, CalendarDays } from 'lucide-react'
import { usePermissions } from '../../hooks/usePermissions'

const pad2 = (value) => String(value).padStart(2, '0')

const todayLocalDate = () => {
  const now = new Date()
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
}

const toLocalDateTimeValue = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

const getDateKey = (value) => {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

const gateTimeMinuteKey = (value) => {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${getDateKey(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

const CURRENT_TIME_TOLERANCE_MS = 90 * 1000

const acceptedStatuses = new Set(['APPROVED', 'OUT', 'RETURNED'])

const reasonOptions = [
  'LUNCH / TEA BREAK',
  'MEDICAL EMERGENCY',
  'BANK / GOVT WORK',
  'FIELD VISIT',
  'CLIENT MEETING',
  'PERSONAL URGENCY',
  'OFFICIAL WORK',
  'OTHER'
].map(reason => ({ label: reason, value: reason }))

const storedReasonValues = new Set(reasonOptions.map(option => option.value))

const newGatePassForm = () => ({
  employeeId: '', 
  employeeName: '', 
  passType: 'PERSONAL', 
  date: todayLocalDate(),
  outTime: toLocalDateTimeValue(),
  inTime: '', 
  reason: '', 
  reasonOther: '',
  status: 'PENDING'
})

const prepareGatePassForm = (gp) => {
  const matchedReason = storedReasonValues.has(String(gp.reason || '').toUpperCase())
    ? String(gp.reason || '').toUpperCase()
    : ''

  return {
    ...newGatePassForm(),
    ...gp,
    date: gp.date ? getDateKey(gp.date) : todayLocalDate(),
    outTime: gp.outTime ? toLocalDateTimeValue(gp.outTime) : '',
    inTime: gp.inTime ? toLocalDateTimeValue(gp.inTime) : '',
    reason: matchedReason || (gp.reason ? 'OTHER' : ''),
    reasonOther: matchedReason ? '' : (gp.reason || '')
  }
}

const displayDateTime = (value) => {
  const text = String(value || '').trim()
  if (!text) return '-'
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? text.slice(0, 16) : date.toLocaleString('en-IN', { 
    day: '2-digit', month: 'short', year: 'numeric', 
    hour: '2-digit', minute: '2-digit' 
  })
}

const displayDate = (value) => {
  const text = String(value || '').trim()
  if (!text) return '-'
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? text.slice(0, 10) : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const getGateActionDate = (record = {}) => {
  if (record.approvedAt || record.approvalDate) return record.approvedAt || record.approvalDate
  try {
    const history = JSON.parse(record.modifyHistory || '[]')
    const lastAction = [...history].reverse().find(item => String(item.reason || '').toLowerCase().includes('approval'))
    if (lastAction?.when) return lastAction.when
  } catch {}
  return ''
}

const getGateDuration = (outTime, inTime) => {
  const out = outTime ? new Date(outTime) : null
  const input = inTime ? new Date(inTime) : null
  if (!out || !input || Number.isNaN(out.getTime()) || Number.isNaN(input.getTime()) || input <= out) return '-'
  const minutes = Math.round((input.getTime() - out.getTime()) / 60000)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours ? `${hours}h ${rest}m` : `${rest}m`
}

export default function EmployeeGatePass() {
  const user = useSelector(state => state.auth.user)
  const { canWrite, canExecute, canImport, canExport, canDeleteSingle } = usePermissions('gate_employee')
  const [list, setList] = useState([])
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(() => newGatePassForm())
  const [editing, setEditing] = useState(null)
  const [lastPass, setLastPass] = useState(null)
  const fileInputRef = useRef(null)
  const [search, setSearch] = useState('')
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [modalDept, setModalDept] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const [gpRes, empRes, depRes] = await Promise.allSettled([
        api.get('/gatepass'),
        api.get('/employees?minimal=true'),
        api.get('/departments')
      ])
      if (gpRes.status !== 'fulfilled') throw gpRes.reason
      const gateRows = (gpRes.value.data.data || []).map(item => ({ ...item, status: item.status === 'REJECTED' ? 'DECLINED' : item.status }))
      const employeeMap = new Map()
      if (user?.employee?.id) employeeMap.set(user.employee.id, user.employee)
      gateRows.forEach(row => {
        if (row.employee?.id) employeeMap.set(row.employee.id, row.employee)
      })
      if (empRes.status === 'fulfilled') {
        (empRes.value.data.data || []).forEach(employee => employeeMap.set(employee.id, employee))
      }
      const employeeRows = Array.from(employeeMap.values()).filter(Boolean)
      const departmentRows = depRes.status === 'fulfilled'
        ? (depRes.value.data.data || [])
        : Array.from(new Set(employeeRows.map(employee => employee.department).filter(Boolean))).map(name => ({ id: name, name }))
      setList(gateRows)
      setEmployees(employeeRows)
      setDepartments(departmentRows)
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to load gate pass registry')
    } finally { 
      setLoading(false) 
    }
  }

  useEffect(() => { load() }, [])

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const validateCurrentGateTimestamp = (value, label, existingValue = null, { allowFuture = false, currentOnly = true } = {}) => {
    const timestamp = String(value || '').trim()
    if (!timestamp) return null
    const date = new Date(timestamp)
    if (Number.isNaN(date.getTime())) return `${label} invalid hai`
    if (getDateKey(date) !== todayLocalDate()) return `${label} sirf today ke liye add hoga`

    const unchanged = existingValue && gateTimeMinuteKey(existingValue) === gateTimeMinuteKey(timestamp)
    if (currentOnly && !unchanged) {
      const delta = date.getTime() - Date.now()
      if (!allowFuture && delta > CURRENT_TIME_TOLERANCE_MS) return `${label} future ka add nahi hoga`
      if (delta < -CURRENT_TIME_TOLERANCE_MS) return `${label} past ka add nahi hoga`
    }
    return null
  }

  const isTodayGatePass = (gp = {}) => {
    const sourceDate = gp.date || gp.outTime || gp.createdAt
    if (!sourceDate) return false
    const dateStr = typeof sourceDate === 'string' ? sourceDate.slice(0, 10) : getDateKey(sourceDate)
    return dateStr === todayLocalDate()
  }

  const getSameDayActionError = (gp = {}) => {
    if (!isTodayGatePass(gp)) return 'Gate pass approval/reject sirf same day par hoga. Old date record ko approve/reject nahi kar sakte.'
    return ''
  }

  const setGateTime = (field, rawTime, label, options) => {
    if (!rawTime) return set(field, '')
    const nextValue = `${todayLocalDate()}T${rawTime}`
    const existingValue = editingRecord?.[field] || null
    const error = validateCurrentGateTimestamp(nextValue, label, existingValue, options)
    if (error) return toast.error(error)
    set(field, nextValue)
  }

  const buildGatePassPayload = () => {
    const today = todayLocalDate()
    const finalReason = form.reason === 'OTHER' ? form.reasonOther?.trim() : form.reason

    if (!form.employeeId || !form.outTime) throw new Error('Mandatory fields (Personnel/Exit Time) missing')
    if (!finalReason) throw new Error(form.reason === 'OTHER' ? 'Other reason is required' : 'Justification reason is required')
    if (form.date !== today) throw new Error('Gate authorization date must be today only')

    const submissionOutTime = form.outTime || toLocalDateTimeValue()
    const submissionInTime = form.inTime || ''
    const outDate = new Date(submissionOutTime)
    const inDate = submissionInTime ? new Date(submissionInTime) : null

    if (Number.isNaN(outDate.getTime())) throw new Error('Exit time is invalid')
    const outError = validateCurrentGateTimestamp(submissionOutTime, 'Exit time', editingRecord?.outTime)
    if (outError) throw new Error(outError)

    if (inDate) {
      if (Number.isNaN(inDate.getTime())) throw new Error('Entry time is invalid')
      const inError = validateCurrentGateTimestamp(submissionInTime, 'Entry time', editingRecord?.inTime, { allowFuture: true, currentOnly: false })
      if (inError) throw new Error(inError)
      if (inDate.getTime() <= outDate.getTime()) throw new Error('Invalid Timeline: Entry time (In) must be AFTER Exit time (Out)')
    }

    const payload = { ...form, date: today, outTime: submissionOutTime, inTime: submissionInTime, reason: finalReason }
    delete payload.reasonOther
    if (payload.inTime && !['PENDING', 'DECLINED'].includes(payload.status)) payload.status = 'RETURNED'
    return payload
  }

  const getAcceptedEmployeePasses = (empId) => list
    .filter(gp => gp.employeeId === empId && acceptedStatuses.has(gp.status))
    .sort((a, b) => new Date(b.outTime || b.date || b.createdAt).getTime() - new Date(a.outTime || a.date || a.createdAt).getTime())

  const selectEmployee = (empId) => {
    if(!empId) {
      setLastPass(null)
      return setForm(p => ({ ...p, employeeId: '', employeeName: '' }))
    }
    const emp = employees.find(e => e.id === empId)
    if (!emp) return
    setForm(p => ({ ...p, employeeId: emp.id, employeeName: emp.name }))
    const last = getAcceptedEmployeePasses(emp.id)[0]
    setLastPass(last)
  }

  const save = async () => {
    try {
      if (editing) return toast.error('Submitted gate pass is locked. Use action approval only.')
      if (!canWrite) return toast.error('Edit permission required to create gate pass requests')
      const payload = buildGatePassPayload()
      const tid = toast.loading('Processing gate authorization...')
      if (editing) await api.put(`/gatepass/${editing}`, payload)
      else await api.post('/gatepass', payload)
      toast.success(editing ? 'Authorization revised' : 'Gate authorization issued', { id: tid })
      setModal(false); load()
    } catch (e) { toast.error(e.response?.data?.message || e.message || 'Authorization failed') }
  }

  const approve = async (gp, options = {}) => {
    if (!canExecute) return toast.error('Action permission required for gate pass approval')
    const actionError = getSameDayActionError(gp)
    if (actionError) return toast.error(actionError)
    if (!confirm('Approve this employee gate pass?')) return
    const tid = toast.loading('Approving gate pass...')
    try {
      const approvedAt = new Date().toISOString()
      await api.put(`/gatepass/${gp.id}`, {
        status: gp.outTime ? 'OUT' : 'APPROVED',
        approvedBy: 'Security',
        approvedAt,
        approvalDate: approvedAt
      })
      toast.success('Gate pass approved', { id: tid })
      if (options.closeModal) setModal(false)
      load()
    } catch (e) { toast.error(e.response?.data?.message || 'Approval failed', { id: tid }) }
  }

  const decline = async (id, options = {}) => {
    if (!canExecute) return toast.error('Action permission required for gate pass decline')
    const target = list.find(gp => gp.id === id) || editingRecord || form
    const actionError = getSameDayActionError(target)
    if (actionError) return toast.error(actionError)
    if (!confirm('Decline this employee gate pass?')) return
    const tid = toast.loading('Declining gate pass...')
    try {
      const approvedAt = new Date().toISOString()
      await api.put(`/gatepass/${id}`, { status: 'DECLINED', modifyReason: 'Declined by security', approvedAt, approvalDate: approvedAt })
      toast.success('Gate pass declined', { id: tid })
      if (options.closeModal) setModal(false)
      load()
    } catch (e) { toast.error(e.response?.data?.message || 'Decline failed', { id: tid }) }
  }

  const approveRevision = async () => {
    try {
      if (!canExecute) return toast.error('Action permission required for gate pass approval')
      const actionError = getSameDayActionError(editingRecord || form)
      if (actionError) return toast.error(actionError)
      const payload = buildGatePassPayload()
      if (!confirm('Approve this employee gate pass?')) return
      const tid = toast.loading('Approving gate pass...')
      const approvedAt = new Date().toISOString()
      await api.put(`/gatepass/${editing}`, {
        ...payload,
        status: payload.outTime ? 'OUT' : 'APPROVED',
        approvedBy: 'Security',
        approvedAt,
        approvalDate: approvedAt
      })
      toast.success('Gate pass approved', { id: tid })
      setModal(false)
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || e.message || 'Approval failed')
    }
  }

  const handleExport = () => {
    if (list.length === 0) return toast.error('Registry is empty')
    const headers = [
      { label: 'DATE', key: 'date' },
      { label: 'CODE', key: 'employee.employeeCode' },
      { label: 'NAME', key: 'employee.name' },
      { label: 'DEPARTMENT', key: 'employee.department' },
      { label: 'TYPE', key: 'passType' },
      { label: 'OUT', key: 'outTimeFormatted' },
      { label: 'IN', key: 'inTimeFormatted' },
      { label: 'STATUS', key: 'status' },
      { label: 'APPROVAL DATE', key: 'approvalDateFormatted' }
    ]
    
    const formatted = list.map(gp => ({
      ...gp,
      date: gp.date?.slice(0, 10),
      outTimeFormatted: gp.outTime ? new Date(gp.outTime).toLocaleTimeString() : '-',
      inTimeFormatted: gp.inTime ? new Date(gp.inTime).toLocaleTimeString() : '-',
      approvalDateFormatted: displayDate(gp.approvedAt || gp.approvalDate)
    }))

    const csvContent = "data:text/csv;charset=utf-8," + 
      headers.map(h => h.label).join(",") + "\n" +
      formatted.map(row => headers.map(h => {
        const val = h.key.split('.').reduce((obj, key) => obj?.[key], row);
        return `"${val || ''}"`;
      }).join(",")).join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `GatePass_Registry_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    toast.success('Gate pass registry exported')
  }

  const handleImport = (e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async (evt) => {
        const text = evt.target.result
        const lines = text.split('\n').filter(l => l.trim())
        if (lines.length < 2) return toast.error('Source file is invalid')
        const headers = lines[0].split(',').map(h => h.replace(/\(.*\)/g, '').replace(/"/g, '').trim())
        const data = lines.slice(1).map(line => {
            const values = line.split(',').map(v => v.replace(/"/g, '').trim())
            const obj = {}
            headers.forEach((h, i) => {
                const val = values[i]
                if (h.toLowerCase().includes('date')) obj.date = val
                if (h.toLowerCase().includes('code')) obj.employeeCode = val
                if (h.toLowerCase().includes('type')) obj.type = val
                if (h.toLowerCase().includes('out')) obj.outTime = val
                if (h.toLowerCase().includes('in')) obj.inTime = val
                if (h.toLowerCase().includes('reason')) obj.reason = val
                if (h.toLowerCase().includes('status')) obj.status = val
            })
            const emp = employees.find(e => e.employeeCode === obj.employeeCode)
            if (!emp) return null
            return { employeeId: emp.id, employeeCode: obj.employeeCode, date: obj.date, passType: obj.type || 'PERSONAL', outTime: obj.outTime, inTime: obj.inTime, reason: obj.reason, status: obj.status || 'APPROVED' }
        }).filter(Boolean)

        const tid = toast.loading('Synchronizing gate records...')
        try {
            await api.post('/gatepass/bulk', data)
            toast.success(`Successfully synchronized ${data.length} records`, { id: tid })
            load()
        } catch (err) { toast.error('Synchronization failed', { id: tid }) }
    }
    reader.readAsText(file)
  }

  const filtered = list.filter(gp => {
    const matchesSearch = gp.employee?.name?.toLowerCase().includes(search.toLowerCase()) ||
      gp.employee?.employeeCode?.toLowerCase().includes(search.toLowerCase()) ||
      gp.employee?.department?.toLowerCase().includes(search.toLowerCase()) ||
      gp.passType?.toLowerCase().includes(search.toLowerCase())
    const matchesExcel = recordFilterIds === null || recordFilterIds.includes(gp.id)
    const matchesStatus = !statusFilter || gp.status === statusFilter
    return matchesSearch && matchesExcel && matchesStatus
  })
  const pagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ search, recordFilterIds, statusFilter })
  })

  const selectedMonthPasses = form.employeeId
    ? getAcceptedEmployeePasses(form.employeeId).filter(gp => {
      const sourceDate = gp.date || gp.outTime || gp.createdAt
      return getDateKey(sourceDate).slice(0, 7) === todayLocalDate().slice(0, 7)
    })
    : []

  const editingRecord = editing ? list.find(gp => gp.id === editing) : null
  const isEditingGateToday = !editing || isTodayGatePass(editingRecord || form)
  const showApprovalFooter = Boolean(editing && canExecute && (!editingRecord || editingRecord.status === 'PENDING'))

  return (
    <div className="space-y-8 pb-12">
      <PageHeader 
        title="Gate Registry" 
        subtitle="Industrial-grade monitoring of personnel mobility, departmental exit authorizations, and site security compliance."
        icon={<ShieldCheck size={24} className="text-indigo-600" />}
        actions={<div className="flex gap-3">
          <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleImport} />
          {canImport && <ImportButton onClick={() => fileInputRef.current.click()} />}
          {canExport && <ExportButton onClick={handleExport} />}
          {canWrite && <button className="btn-primary" onClick={() => { setForm(newGatePassForm()); setEditing(null); setLastPass(null); setModalDept(''); setModal(true) }}><Plus size={14} /> Log Authorization</button>}
        </div>} 
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-8 gap-4 items-end">
          <div className="lg:col-span-5">
            <RecordSearchFilter
              label="Personnel Search"
              records={list}
              getLabel={gp => `${gp.employee?.employeeCode || ''} - ${gp.employee?.name || 'Unknown'} - ${gp.employee?.department || ''} - ${gp.passType || ''}`}
              value={recordFilterIds}
              onChange={setRecordFilterIds}
              placeholder="All Records"
            />
          </div>
          <div className="lg:col-span-2">
            <ExcelFilter
              label="Status"
              options={[
                { label: 'Pending', value: 'PENDING' },
                { label: 'Approved', value: 'APPROVED' },
                { label: 'Out', value: 'OUT' },
                { label: 'Returned', value: 'RETURNED' },
                { label: 'Declined', value: 'DECLINED' }
              ]}
              value={statusFilter}
              onChange={setStatusFilter}
              placeholder="All Status"
              multiple={false}
            />
          </div>
          <button onClick={() => { setSearch(''); setRecordFilterIds(null); setStatusFilter('') }} className="btn-secondary px-6 h-[42px] w-full"><RotateCcw size={14} /> Reset Filters</button>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 dark:bg-gray-800">
                <tr>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Log Date</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Personnel Portfolio</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Classification</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider text-center">Exit (Out)</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider text-center">Entry (In)</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Security Status</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Approval Date</th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filtered.length === 0 ? (
                  <tr><td colSpan={8}><Empty /></td></tr>
                ) : pagination.pageRecords.map(gp => (
                      <tr key={gp.id} data-record-id={gp.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-xs font-black text-gray-700 dark:text-gray-300 uppercase tracking-tighter">{gp.date?.slice(0, 10)}</span>
                        <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">LOGGED</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                          <User size={14} />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{gp.employee?.name}</span>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{gp.employee?.employeeCode} • {gp.employee?.department}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${gp.passType === 'OFFICIAL' ? 'bg-blue-50 text-blue-600 border-blue-100 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-800' : 'bg-amber-50 text-amber-600 border-amber-100 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800'} tracking-widest`}>
                        {gp.passType}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex flex-col items-center">
                        <LogOut size={12} className="text-rose-500 mb-1" />
                        <span className="text-xs font-black text-gray-700 dark:text-gray-300 font-mono">{gp.outTime ? new Date(gp.outTime).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}) : '—'}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex flex-col items-center">
                        <LogIn size={12} className="text-emerald-500 mb-1" />
                        <span className="text-xs font-black text-gray-700 dark:text-gray-300 font-mono">{gp.inTime ? new Date(gp.inTime).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}) : '—'}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4"><Badge status={gp.status} /></td>
                    <td className="px-6 py-4">
                      <span className="text-[10px] font-black uppercase tracking-tight text-gray-500 dark:text-gray-400">
                        {displayDateTime(getGateActionDate(gp))}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        {gp.status === 'PENDING' && canExecute && (
                          <>
                            <button
                              onClick={() => approve(gp)}
                              disabled={!isTodayGatePass(gp)}
                              className={`btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest ${isTodayGatePass(gp) ? 'text-emerald-600 border-emerald-100 bg-emerald-50 hover:bg-emerald-600 hover:text-white' : 'cursor-not-allowed opacity-50'}`}
                              title={isTodayGatePass(gp) ? 'Approve Gate Pass' : 'Only today gate pass can be approved'}
                            >
                              <CheckCircle2 size={14} />
                            </button>
                            <button
                              onClick={() => decline(gp.id)}
                              disabled={!isTodayGatePass(gp)}
                              className={`btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest ${isTodayGatePass(gp) ? 'text-rose-600 border-rose-100 bg-rose-50 hover:bg-rose-600 hover:text-white' : 'cursor-not-allowed opacity-50'}`}
                              title={isTodayGatePass(gp) ? 'Decline Gate Pass' : 'Only today gate pass can be rejected'}
                            >
                              <XCircle size={14} />
                            </button>
                          </>
                        )}
                        <button onClick={() => { setForm(prepareGatePassForm(gp)); setEditing(gp.id); setModalDept(gp.employee?.department); setLastPass(getAcceptedEmployeePasses(gp.employeeId)[0] || null); setModal(true) }} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="Correct Entry"><Edit size={14} /></button>
                        {canDeleteSingle && <button onClick={() => { if(confirm('Are you sure you want to delete this gate authorization record?')) api.delete(`/gatepass/${gp.id}`).then(load) }} className="btn-secondary py-1.5 px-3 text-[10px] font-black text-rose-600 border-rose-100 bg-rose-50 hover:bg-rose-600 hover:text-white uppercase tracking-widest" title="Delete Entry"><Trash2 size={14} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={pagination.page}
            totalRecords={pagination.totalRecords}
            pageSize={pagination.pageSize}
            onPageChange={pagination.setPage}
            label="gate passes"
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Revise Site Authorization' : 'Issue Gate Authorization'} size="xl">
        <div className="space-y-6 py-6">
          <FormRow cols={3}>
            <SearchableSelect
              label="Functional Unit"
              options={[{ name: 'All Departments', id: '' }, ...departments]}
              value={modalDept}
              labelKey="name"
              valueKey="name"
              onChange={val => { setModalDept(val === 'All Departments' ? '' : val); setLastPass(null); setForm(p => ({...p, employeeId: '', employeeName: ''})) }}
              placeholder="All Units..."
              openOnFocus={false}
              disabled={Boolean(editing)}
            />
            <div className="relative">
              <SearchableSelect
                label="Personnel Identity *"
                options={employees.filter(e => (e.isActive || e.id === form.employeeId) && (!modalDept || e.department === modalDept)).map(e => ({ label: `${e.employeeCode} - ${e.name}`, value: e.id, subLabel: e.department }))}
                value={form.employeeId}
                onChange={selectEmployee}
                placeholder="Search directory..."
                openOnFocus={false}
                disabled={Boolean(editing)}
              />
              {lastPass && (
                <div className="absolute top-0 right-0">
                  <div className="flex items-center gap-1.5 px-2 py-0.5 bg-indigo-50 dark:bg-indigo-900/20 text-[9px] font-black text-indigo-600 rounded border border-indigo-100 dark:border-indigo-800 uppercase tracking-widest">
                    <Clock size={10} /> Last Accepted
                  </div>
                </div>
              )}
            </div>
            <div>
              <label className="label uppercase tracking-widest text-[10px]">Authorization Date</label>
              <div className="relative">
                <CalendarDays size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  className="input-field pl-9 font-black"
                  value={todayLocalDate()}
                  readOnly
                  aria-readonly="true"
                />
              </div>
            </div>
          </FormRow>

          <FormRow cols={2}>
            <div>
                <label className="label uppercase tracking-widest flex justify-between items-center text-[10px]">
                  <span>Exit Timestamp (Out)</span>
                  {!editing && <button onClick={() => set('outTime', toLocalDateTimeValue())} className="text-[9px] font-black text-indigo-600 hover:underline">SET NOW</button>}
                </label>
                <div className="relative">
                  <LogOut size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="time"
                    className="input-field pl-9 font-black"
                    value={form.outTime ? form.outTime.split('T')[1] : ''}
                    onChange={e => setGateTime('outTime', e.target.value, 'Exit time')}
                    readOnly={Boolean(editing)}
                  />
                </div>
            </div>
            <div>
                <label className="label uppercase tracking-widest flex justify-between items-center text-[10px]">
                  <span>{editing ? 'Approved Return Time (In)' : 'Entry Timestamp (In)'}</span>
                  {(!editing || (canExecute && form.status === 'PENDING')) && <button onClick={() => set('inTime', toLocalDateTimeValue())} className="text-[9px] font-black text-indigo-600 hover:underline">SET NOW</button>}
                </label>
                <div className="relative">
                  <LogIn size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="time"
                    className="input-field pl-9 font-black"
                    value={form.inTime ? form.inTime.split('T')[1] : ''}
                    onChange={e => setGateTime('inTime', e.target.value, 'Entry time', { allowFuture: true, currentOnly: false })}
                    readOnly={Boolean(editing && (!canExecute || form.status !== 'PENDING'))}
                  />
                </div>
            </div>
          </FormRow>

          {editing && (
            <div className="rounded-2xl border border-violet-200 bg-violet-50/80 p-4 dark:border-violet-500/20 dark:bg-violet-500/10">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-violet-700 dark:text-violet-300">Approval Details</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Gate request ka approval status, movement time, aur return duration yaha dikhega.</p>
                </div>
                <Badge status={form.status || 'PENDING'} />
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Approved Date</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{displayDateTime(getGateActionDate(form))}</p>
                </div>
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Approved By</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{form.approvedBy || '-'}</p>
                </div>
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Exit Out</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{displayDateTime(form.outTime)}</p>
                </div>
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Entry In</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{displayDateTime(form.inTime)}</p>
                </div>
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Duration</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{getGateDuration(form.outTime, form.inTime)}</p>
                </div>
              </div>
            </div>
          )}

          {editing && !isEditingGateToday && (
            <div className="rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-[10px] font-black uppercase tracking-widest text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              Same-day authorization rule: ye gate pass today ka nahi hai, isliye approve/reject allowed nahi hoga.
            </div>
          )}

          <FormRow cols={form.reason === 'OTHER' ? 2 : 1}>
            <SearchableSelect
              label="Justification Reason *"
              options={reasonOptions}
              value={form.reason}
              onChange={val => setForm(p => ({ ...p, reason: val, reasonOther: val === 'OTHER' ? p.reasonOther : '' }))}
              placeholder="Choose reason..."
              openOnFocus={false}
              disabled={Boolean(editing)}
            />
            {form.reason === 'OTHER' && (
              <div>
                <label className="label uppercase tracking-widest">Other Reason *</label>
                <div className="relative">
                  <FileText size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input className="input-field pl-9 font-bold" value={form.reasonOther || ''} onChange={e => set('reasonOther', e.target.value)} placeholder="Type exact gate pass reason..." readOnly={Boolean(editing)} />
                </div>
              </div>
            )}
          </FormRow>

          <div className="rounded-[22px] border border-slate-200/80 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-white/5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-black uppercase tracking-[0.18em] text-slate-900 dark:text-white">Accepted Gate Pass History</h3>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">Current month records for selected employee. Pending requests are hidden until accepted.</p>
              </div>
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-300">
                {selectedMonthPasses.length} Records
              </span>
            </div>
            {selectedMonthPasses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-4 py-5 text-center text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:border-white/10 dark:bg-black/10">
                No accepted gate pass record for this month.
              </div>
            ) : (
              <div className="custom-scrollbar max-h-56 overflow-auto">
                <table className="w-full min-w-[720px] text-left">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:border-white/10 dark:text-slate-400">
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Reason</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2 text-center">Out</th>
                      <th className="px-3 py-2 text-center">In</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                    {selectedMonthPasses.map(gp => (
                      <tr key={gp.id} data-record-id={gp.id} className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        <td className="px-3 py-2">{gp.date?.slice(0, 10) || '-'}</td>
                        <td className="px-3 py-2">{gp.reason || '-'}</td>
                        <td className="px-3 py-2">{gp.passType || '-'}</td>
                        <td className="px-3 py-2 text-center font-mono">{gp.outTime ? new Date(gp.outTime).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}) : '-'}</td>
                        <td className="px-3 py-2 text-center font-mono">{gp.inTime ? new Date(gp.inTime).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}) : '-'}</td>
                        <td className="px-3 py-2"><Badge status={gp.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="flex justify-end items-center gap-3 pt-6 border-t dark:border-gray-800">
              <button className="btn-secondary" onClick={() => setModal(false)}>Cancel Protocol</button>
              {showApprovalFooter && (
                <>
                  <button 
                    className={`inline-flex h-10 items-center justify-center rounded-xl border px-6 text-xs font-black uppercase tracking-widest transition ${
                      isEditingGateToday
                        ? 'border-rose-500 bg-rose-600 text-white shadow-lg shadow-rose-950/20 hover:bg-rose-500'
                        : 'cursor-not-allowed border-rose-500/30 bg-rose-900/30 text-rose-100/70 opacity-60'
                    }`}
                    onClick={() => decline(editing, { closeModal: true })}
                    disabled={!isEditingGateToday}
                  >
                    Reject
                  </button>
                  <button 
                    className={`inline-flex h-10 items-center justify-center rounded-xl border px-6 text-xs font-black uppercase tracking-widest transition ${
                      isEditingGateToday
                        ? 'border-emerald-500 bg-emerald-600 text-white shadow-lg shadow-emerald-950/20 hover:bg-emerald-500'
                        : 'cursor-not-allowed border-emerald-500/30 bg-emerald-900/30 text-emerald-100/70 opacity-60'
                    }`}
                    onClick={approveRevision}
                    disabled={!isEditingGateToday}
                  >
                    Approve
                  </button>
                </>
              )}
              {!editing && <button className="btn-primary px-10" onClick={save}>Issue Authorization</button>}
          </div>
        </div>
      </Modal>
    </div>
  )
}
