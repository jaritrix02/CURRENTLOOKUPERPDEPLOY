import { useState, useEffect, useMemo, useRef } from 'react'
import { useSelector } from 'react-redux'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, Badge, PageHeader, Spinner, Empty, FormRow, CalendarPicker, SearchableSelect, ExcelFilter, ExportButton, ImportButton, RecordPagination, useRecordPagination, HRRegisterPrintTemplate } from '../../components/ui'
import { IndianRupee, Trash2, Edit3, Plus, RotateCcw, ShieldCheck, XCircle, User, Info, FileText, Wallet, Building2, Calendar as CalendarIcon, ChevronRight, Printer } from 'lucide-react'
import { usePermissions } from '../../hooks/usePermissions'

const toDateInputValue = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

const createBlankAdvance = () => ({ employeeId: '', employeeName: '', amount: '', approvedAmount: '', reason: '', date: toDateInputValue(), status: 'PENDING' })

const displayDate = (value) => {
  const text = String(value || '').trim()
  if (!text) return '-'
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? text.slice(0, 10) : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const getApprovalDate = (advance) => {
  const approvalDate = advance?.approvedAt || advance?.approvalDate || advance?.authorizedAt
  if (approvalDate) return approvalDate
  return ['APPROVED', 'DECLINED', 'REJECTED'].includes(String(advance?.status || '').toUpperCase())
    ? advance?.updatedAt || advance?.createdAt
    : null
}

const getApprovedAmount = (advance) => {
  const approvedAmount = Number(advance?.approvedAmount ?? advance?.amount ?? 0)
  return Number.isFinite(approvedAmount) ? approvedAmount : 0
}

const getApprovedBy = (advance) => advance?.approvedBy || (advance?.status === 'APPROVED' ? 'HR / Admin' : '-')

export default function EmployeeAdvances() {
  const { user } = useSelector(s => s.auth)
  const { canWrite, canExecute, canDeleteSingle, canDeleteMulti } = usePermissions('hr_advances')
  const [list, setList] = useState([])
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(createBlankAdvance())
  const [editing, setEditing] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])
  const fileInputRef = useRef(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [employeeFilterId, setEmployeeFilterId] = useState('')
  const [monthFilter, setMonthFilter] = useState('')
  const [modalDept, setModalDept] = useState('')
  const [printPreview, setPrintPreview] = useState(false)
  const [printRecord, setPrintRecord] = useState(null)

  const load = async () => {
    setLoading(true)
    try {
      const [advRes, empRes, depRes] = await Promise.allSettled([
        api.get('/advances'),
        api.get('/employees?minimal=true'),
        api.get('/departments')
      ])
      if (advRes.status !== 'fulfilled') throw advRes.reason
      const advanceRows = (advRes.value.data.data || []).map(item => ({ ...item, status: item.status === 'REJECTED' ? 'DECLINED' : item.status }))
      const employeeMap = new Map()
      if (user?.employee?.id) employeeMap.set(user.employee.id, user.employee)
      advanceRows.forEach(row => {
        if (row.employee?.id) employeeMap.set(row.employee.id, row.employee)
      })
      if (empRes.status === 'fulfilled') {
        (empRes.value.data.data || []).forEach(employee => employeeMap.set(employee.id, employee))
      }
      const employeeRows = Array.from(employeeMap.values()).filter(Boolean)
      const departmentRows = depRes.status === 'fulfilled'
        ? (depRes.value.data.data || [])
        : Array.from(new Set(employeeRows.map(employee => employee.department).filter(Boolean))).map(name => ({ id: name, name }))
      setList(advanceRows)
      setEmployees(employeeRows)
      setDepartments(departmentRows)
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to synchronize advance registry')
    } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const selectEmployee = (empId) => {
    if(!empId) return setForm(p => ({ ...p, employeeId: '', employeeName: '' }));
    const emp = employees.find(e => e.id === empId)
    if (emp) setForm(p => ({ ...p, employeeId: emp.id, employeeName: emp.name }))
  }

  const approve = async (id) => {
    if (!canExecute) return toast.error('Action permission required for approval')
    const source = id === editing ? form : list.find(adv => adv.id === id)
    const approvedAmount = getApprovedAmount(source)
    if (!approvedAmount || approvedAmount <= 0) return toast.error('Approved amount is required before approval')
    if (!confirm('Authorize this financial disbursement?')) return
    const tid = toast.loading('Authorizing disbursement...')
    try {
        const approvedAt = new Date().toISOString()
        await api.put(`/advances/${id}`, { status: 'APPROVED', approvedAmount, approvedBy: user?.name, approvedAt, approvalDate: approvedAt })
        toast.success('Disbursement authorized', { id: tid })
        setModal(false)
        setEditing(null)
        load()
    } catch (e) { toast.error('Authorization failed', { id: tid }) }
  }

  const decline = async (id) => {
    if (!canExecute) return toast.error('Action permission required for decline')
    if (!confirm('Decline this advance request?')) return
    const tid = toast.loading('Declining disbursement...')
    try {
      const approvedAt = new Date().toISOString()
      await api.put(`/advances/${id}`, { status: 'DECLINED', approvedBy: user?.name, approvedAt, approvalDate: approvedAt })
      toast.success('Disbursement declined', { id: tid })
      setModal(false)
      setEditing(null)
      load()
    } catch (e) { toast.error('Decline failed', { id: tid }) }
  }

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return
    if (!confirm(`Permanently purge ${selectedIds.length} advance records?`)) return
    const tid = toast.loading('Purging selected records...')
    try {
      await Promise.all(selectedIds.map(id => api.delete(`/advances/${id}`)))
      toast.success('Records purged successfully', { id: tid })
      setSelectedIds([]); load()
    } catch (e) { toast.error('Batch purge failed', { id: tid }) }
  }

  const save = async () => {
    if (editing && !canExecute) return toast.error('Action permission required for approval changes')
    if (!editing && (!form.employeeId || !form.amount || !form.reason)) return toast.error('Personnel, Amount, and Justification are mandatory')
    if (editing && form.approvedAmount !== '' && (!Number.isFinite(Number(form.approvedAmount)) || Number(form.approvedAmount) <= 0)) {
      return toast.error('Approved amount must be greater than zero')
    }
    const tid = toast.loading('Synchronizing registry entry...')
    try {
      const payload = editing
        ? { approvedAmount: form.approvedAmount === '' ? undefined : Number(form.approvedAmount) }
        : { employeeId: form.employeeId, amount: Number(form.amount), date: toDateInputValue(), reason: form.reason, status: 'PENDING' }
      if (editing) await api.put(`/advances/${editing}`, payload)
      else await api.post('/advances', payload)
      toast.success(editing ? 'Approval amount saved' : 'Disbursement logged', { id: tid })
      setModal(false); load()
    } catch (e) { toast.error(e.response?.data?.message || 'Synchronization failed', { id: tid }) }
  }

  const handleExport = () => {
    if (filtered.length === 0) return toast.error('Registry is empty')
    const headers = ['Date', 'Code', 'Personnel', 'Department', 'Requested Amount', 'Approved Amount', 'Purpose', 'Status', 'Approval Date']
    const rows = filtered.map(adv => [
      adv.date?.slice(0, 10),
      adv.employee?.employeeCode,
      adv.employee?.name,
      adv.employee?.department,
      adv.amount,
      adv.approvedAmount ?? '',
      adv.purpose || adv.reason,
      adv.status,
      displayDate(getApprovalDate(adv))
    ])
    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n")
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.setAttribute("download", `Advance_Registry_${new Date().toISOString().slice(0,10)}.csv`)
    link.click()
    toast.success('Registry data exported')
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
                if (h.toLowerCase().includes('approved') && h.toLowerCase().includes('amount')) obj.approvedAmount = parseFloat(val) || 0
                else if (h.toLowerCase().includes('amount')) obj.amount = parseFloat(val) || 0
                if (h.toLowerCase().includes('reason')) obj.reason = val
                if (h.toLowerCase().includes('status')) obj.status = val
            })
            const emp = employees.find(e => e.employeeCode === obj.employeeCode)
            if (!emp) return null
            return { employeeId: emp.id, employeeCode: obj.employeeCode, date: obj.date, amount: obj.amount, approvedAmount: obj.approvedAmount, reason: obj.reason, status: obj.status || 'PENDING' }
        }).filter(Boolean)

        const tid = toast.loading('Synchronizing advance records...')
        try {
            await api.post('/advances/bulk', data)
            toast.success(`Successfully synchronized ${data.length} records`, { id: tid })
            load()
        } catch (err) { toast.error('Synchronization failed', { id: tid }) }
    }
    reader.readAsText(file)
  }

  const monthFilteredAdvances = useMemo(() => {
    return list.filter(adv => !monthFilter || adv.date?.slice(0, 7) === monthFilter)
  }, [list, monthFilter])

  const filteredDepartments = useMemo(() => {
    const visibleDepartments = new Set(monthFilteredAdvances.map(adv => adv.employee?.department).filter(Boolean))
    return departments.filter(dept => visibleDepartments.has(dept.name))
  }, [departments, monthFilteredAdvances])

  const departmentFilteredAdvances = useMemo(() => {
    return monthFilteredAdvances.filter(adv => !departmentFilter || adv.employee?.department === departmentFilter)
  }, [monthFilteredAdvances, departmentFilter])

  const filteredEmployeeOptions = useMemo(() => {
    const seen = new Set()
    const options = []
    departmentFilteredAdvances.forEach(adv => {
      if (!adv.employeeId || seen.has(adv.employeeId)) return
      seen.add(adv.employeeId)
      options.push({
        label: `${adv.employee?.employeeCode || ''} - ${adv.employee?.name || 'Unknown'}`,
        value: adv.employeeId,
        subLabel: adv.employee?.department || ''
      })
    })
    return options
  }, [departmentFilteredAdvances])

  const employeeFilteredAdvances = useMemo(() => {
    return departmentFilteredAdvances.filter(adv => !employeeFilterId || adv.employeeId === employeeFilterId)
  }, [departmentFilteredAdvances, employeeFilterId])

  const filteredStatusOptions = useMemo(() => {
    const visibleStatuses = new Set(employeeFilteredAdvances.map(adv => adv.status).filter(Boolean))
    return [
      { label: 'Pending', value: 'PENDING' },
      { label: 'Approved', value: 'APPROVED' },
      { label: 'Declined', value: 'DECLINED' }
    ].filter(status => visibleStatuses.has(status.value))
  }, [employeeFilteredAdvances])

  const filtered = useMemo(() => {
    return employeeFilteredAdvances.filter(adv => !statusFilter || adv.status === statusFilter)
  }, [employeeFilteredAdvances, statusFilter])

  const advancePagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ statusFilter, departmentFilter, employeeFilterId, monthFilter })
  })
  const pagedAdvances = advancePagination.pageRecords

  const selectedEmployeeData = employees.find(e => e.id === form.employeeId)
  const lastAdvance = form.employeeId
    ? [...list]
        .filter(adv => adv.employeeId === form.employeeId && adv.id !== editing && adv.status === 'APPROVED')
        .sort((a, b) => new Date(b.date) - new Date(a.date))[0]
    : null
  const advancePrintSummary = [
    { label: 'Records', value: filtered.length },
    { label: 'Pending', value: filtered.filter(adv => adv.status === 'PENDING').length },
    { label: 'Approved', value: filtered.filter(adv => adv.status === 'APPROVED').length },
    { label: 'Requested Amount', value: `INR ${filtered.reduce((sum, adv) => sum + Number(adv.amount || 0), 0).toLocaleString('en-IN')}` },
    { label: 'Approved Amount', value: `INR ${filtered.reduce((sum, adv) => sum + (adv.status === 'APPROVED' ? getApprovedAmount(adv) : 0), 0).toLocaleString('en-IN')}` },
  ]
  const advancePrintColumns = [
    { label: 'Date', key: adv => displayDate(adv.date) },
    { label: 'Employee', key: adv => `${adv.employee?.employeeCode || '-'} - ${adv.employee?.name || '-'}` },
    { label: 'Department', key: 'employee.department' },
    { label: 'Requested Amount', key: adv => `INR ${Number(adv.amount || 0).toLocaleString('en-IN')}`, align: 'right' },
    { label: 'Approved Amount', key: adv => adv.status === 'APPROVED' ? `INR ${getApprovedAmount(adv).toLocaleString('en-IN')}` : '-', align: 'right' },
    { label: 'Purpose', key: adv => adv.purpose || adv.reason || '-' },
    { label: 'Status', key: 'status', align: 'center' },
    { label: 'Approval Date', key: adv => displayDate(getApprovalDate(adv)) },
  ]
  const singleAdvancePrintColumns = advancePrintColumns.filter(column => !['Requested Amount', 'Approved Amount', 'Status', 'Approval Date'].includes(column.label))

  return (
    <div className="record-page-shell">
      <PageHeader 
        title="Advance Ledger" 
        subtitle="Industrial-grade monitoring of personnel financial assistance, disbursement authorizations, and payroll deduction cycles."
        icon={<Wallet size={24} className="text-indigo-600" />}
        actions={<div className="flex gap-3">
          <button className="btn-secondary h-[42px]" onClick={() => setPrintPreview(true)}>
            <Printer size={14} /> Print Preview
          </button>
          <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleImport} />
          {canWrite && <ImportButton onClick={() => fileInputRef.current.click()} />}
          <ExportButton onClick={handleExport} />
          {canWrite && <button className="btn-primary" onClick={() => { setForm(createBlankAdvance()); setEditing(null); setModalDept(''); setModal(true) }}><Plus size={14} /> Log Disbursement</button>}
        </div>} 
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-end">
          <CalendarPicker
            mode="month"
            label="Advance Month"
            value={monthFilter}
            onChange={value => {
              setMonthFilter(value)
              setDepartmentFilter('')
              setEmployeeFilterId('')
              setStatusFilter('')
              setSelectedIds([])
            }}
            placeholder="Select month"
          />
          <ExcelFilter
            label="Department"
            options={filteredDepartments}
            value={departmentFilter}
            labelKey="name"
            valueKey="name"
            onChange={value => { setDepartmentFilter(value); setEmployeeFilterId(''); setStatusFilter(''); setSelectedIds([]) }}
            placeholder="All Departments"
            multiple={false}
          />
          <ExcelFilter
            label="Personnel"
            options={filteredEmployeeOptions}
            value={employeeFilterId}
            onChange={value => { setEmployeeFilterId(value); setStatusFilter(''); setSelectedIds([]) }}
            placeholder="All Employees"
            multiple={false}
          />
          <ExcelFilter
            label="Status"
            options={filteredStatusOptions}
            value={statusFilter}
            onChange={value => { setStatusFilter(value); setSelectedIds([]) }}
            placeholder="All Status Records"
            multiple={false}
          />
          {canDeleteMulti && selectedIds.length > 0 && (
            <button className="btn-secondary text-rose-600 border-rose-100 bg-rose-50 hover:bg-rose-600 hover:text-white px-6 h-[42px]" onClick={handleBulkDelete}>
              <Trash2 size={14} /> Batch Purge ({selectedIds.length})
            </button>
          )}
          <button onClick={() => { setStatusFilter(''); setDepartmentFilter(''); setEmployeeFilterId(''); setMonthFilter(''); setSelectedIds([]) }} className="btn-secondary px-6 h-[42px]"><RotateCcw size={14} /> Reset Filters</button>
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
                      <input type="checkbox" className="accent-indigo-600 w-4 h-4 rounded cursor-pointer" onChange={e => setSelectedIds(e.target.checked ? pagedAdvances.map(a => a.id) : [])} checked={pagedAdvances.length > 0 && pagedAdvances.every(adv => selectedIds.includes(adv.id))} />
                    </th>
                  )}
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Log Date</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Personnel Portfolio</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider text-center">Requested Amount</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider text-center">Approved Amount</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Purpose & Reference</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Approval Date</th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filtered.length === 0 ? (
                  <tr><td colSpan={canDeleteMulti ? 9 : 8}><Empty /></td></tr>
                ) : pagedAdvances.map(adv => (
                      <tr key={adv.id} data-record-id={adv.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    {canDeleteMulti && (
                      <td className="px-6 py-4">
                        <input type="checkbox" className="accent-indigo-600 w-4 h-4 rounded cursor-pointer" checked={selectedIds.includes(adv.id)} onChange={() => setSelectedIds(p => p.includes(adv.id) ? p.filter(i => i !== adv.id) : [...p, adv.id])} />
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-xs font-black text-gray-700 dark:text-gray-300 uppercase tracking-tighter">{adv.date?.slice(0, 10)}</span>
                        <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">LOGGED</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                          <User size={14} />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{adv.employee?.name}</span>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{adv.employee?.employeeCode} • {adv.employee?.department}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                       <span className="text-sm font-black text-gray-900 dark:text-white tracking-tight">₹{adv.amount?.toLocaleString()}</span>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className={`text-sm font-black tracking-tight ${adv.status === 'APPROVED' ? 'text-emerald-500' : 'text-gray-400'}`}>
                        {adv.status === 'APPROVED' ? `₹${getApprovedAmount(adv).toLocaleString('en-IN')}` : '-'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-tight line-clamp-1">{adv.purpose || adv.reason}</span>
                        <span className="text-[9px] font-black text-indigo-500 uppercase tracking-widest mt-0.5">{adv.referenceNo}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4"><Badge status={adv.status} /></td>
                    <td className="px-6 py-4">
                      <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400">
                        {displayDate(getApprovalDate(adv))}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setPrintRecord(adv)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="Print Preview"><Printer size={14} /></button>
                        <button onClick={() => { setForm({...adv, approvedAmount: adv.approvedAmount ?? adv.amount ?? '', date: toDateInputValue(), reason: adv.purpose || adv.reason}); setEditing(adv.id); setModalDept(adv.employee?.department || ''); setModal(true) }} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="Correct Entry"><Edit3 size={14} /></button>
                        {canDeleteSingle && (
                          <button onClick={() => { if(confirm('Permanently purge this disbursement record?')) api.delete(`/advances/${adv.id}`).then(load) }} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest text-rose-600 border-rose-100 bg-rose-50 hover:bg-rose-600 hover:text-white" title="Delete Entry"><Trash2 size={14} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={advancePagination.page}
            totalRecords={advancePagination.totalRecords}
            pageSize={advancePagination.pageSize}
            onPageChange={advancePagination.setPage}
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Revise Disbursement Audit' : 'Authorize Advance Disbursement'} size="xl" autoFocusFirst={false}>
        <div className="space-y-6 py-6">
          {editing && (
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-violet-200 bg-violet-50/80 p-4 dark:border-violet-500/20 dark:bg-violet-500/10 md:grid-cols-4">
              <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Requested Amount</p>
                <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">INR {Number(form.amount || 0).toLocaleString('en-IN')}</p>
              </div>
              <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Approved Amount</p>
                <p className="mt-1 text-sm font-black text-emerald-600 dark:text-emerald-300">INR {Number(form.approvedAmount || form.amount || 0).toLocaleString('en-IN')}</p>
              </div>
              <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Status</p>
                <div className="mt-1"><Badge status={form.status || 'PENDING'} /></div>
              </div>
              <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Approved By</p>
                <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{getApprovedBy(form)}</p>
              </div>
            </div>
          )}
          {editing ? (
            <FormRow cols={2}>
              <div>
                <label className="label uppercase tracking-widest">Functional Unit</label>
                <div className="input-field flex items-center gap-3 bg-gray-50 font-black text-gray-900 dark:bg-gray-900/70 dark:text-white">
                  <Building2 size={14} className="text-indigo-500" />
                  <span>{selectedEmployeeData?.department || modalDept || '-'}</span>
                </div>
              </div>
              <div>
                <label className="label uppercase tracking-widest">Personnel Identity</label>
                <div className="input-field flex items-center gap-3 bg-gray-50 font-black text-gray-900 dark:bg-gray-900/70 dark:text-white">
                  <User size={14} className="text-indigo-500" />
                  <span>{selectedEmployeeData ? `${selectedEmployeeData.employeeCode} - ${selectedEmployeeData.name}` : '-'}</span>
                </div>
              </div>
            </FormRow>
          ) : (
            <FormRow cols={2}>
              <SearchableSelect
                label="Functional Unit"
                options={[
                  { name: 'All Departments', value: '' },
                  ...departments.map(dept => ({ ...dept, value: dept.name }))
                ]}
                value={modalDept}
                labelKey="name"
                valueKey="value"
                onChange={val => {
                  setModalDept(val || '')
                  setForm(p => ({ ...p, employeeId: '' }))
                }}
                placeholder="Filter units..."
                openOnFocus={false}
              />
              <SearchableSelect
                label="Personnel Identity *"
                options={employees.filter(e => (e.isActive || e.id === form.employeeId) && (!modalDept || e.department === modalDept)).map(e => ({ label: `${e.employeeCode} - ${e.name}`, value: e.id, subLabel: e.department }))}
                value={form.employeeId}
                onChange={selectEmployee}
                placeholder="Search directory..."
              />
            </FormRow>
          )}

          <FormRow cols={editing && canExecute ? 3 : 2}>
            <div>
              <label className="label uppercase tracking-widest">Requested Amount (₹) *</label>
              <div className="relative">
                <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="number"
                  className={`input-field pl-9 font-black ${editing ? 'cursor-not-allowed bg-gray-50 text-gray-500 dark:bg-gray-900/70 dark:text-gray-400' : ''}`}
                  value={form.amount}
                  onChange={e => set('amount', e.target.value)}
                  placeholder="0.00"
                  readOnly={Boolean(editing)}
                />
              </div>
            </div>
            {editing && canExecute && (
              <div>
                <label className="label uppercase tracking-widest text-emerald-600">Approved Amount (₹) *</label>
                <div className="relative">
                  <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-500" />
                  <input
                    type="number"
                    className={`input-field pl-9 font-black border-emerald-200 focus:border-emerald-500 ${form.status !== 'PENDING' ? 'cursor-not-allowed bg-gray-50 text-gray-500 dark:bg-gray-900/70 dark:text-gray-400' : ''}`}
                    value={form.approvedAmount ?? ''}
                    onChange={e => set('approvedAmount', e.target.value)}
                    placeholder="Sanction amount"
                    readOnly={form.status !== 'PENDING'}
                  />
                </div>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Employee requested amount is locked. Approver can sanction this final amount.
                </p>
              </div>
            )}
            <div>
              <label className="label uppercase tracking-widest">Authorization Date</label>
              <div className="input-field flex items-center gap-3 bg-gray-50 font-black text-gray-900 dark:bg-gray-900/70 dark:text-white">
                <CalendarIcon size={14} className="text-indigo-500" />
                <span>{displayDate(toDateInputValue())}</span>
              </div>
            </div>
          </FormRow>

          {editing && (
            <div className="rounded-2xl border border-violet-200 bg-violet-50/80 p-4 dark:border-violet-500/20 dark:bg-violet-500/10">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-violet-700 dark:text-violet-300">Approval Details</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Requested amount locked rahega; approved amount aur decision yaha clearly dikhega.</p>
                </div>
                <Badge status={form.status || 'PENDING'} />
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Approval Date</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{displayDate(getApprovalDate(form))}</p>
                </div>
              </div>
            </div>
          )}
          
          <div>
            <label className="label uppercase tracking-widest text-indigo-600 font-black">Disbursement Justification *</label>
            <div className="relative">
              <FileText size={14} className="absolute left-3 top-4 text-gray-400" />
              <textarea
                className={`input-field pl-9 h-28 font-bold border-indigo-200 focus:border-indigo-500 ${editing ? 'cursor-not-allowed bg-gray-50 text-gray-500 dark:bg-gray-900/70 dark:text-gray-400' : ''}`}
                value={form.reason}
                onChange={e => set('reason', e.target.value)}
                placeholder="Enter detailed justification for financial assistance (e.g., Medical Emergency, Critical Welfare)..."
                readOnly={Boolean(editing)}
              />
            </div>
            {editing && (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
                Submitted employee request is locked after creation. Only approval amount/status can be updated from this audit screen.
              </p>
            )}
          </div>

          <div className="border-t dark:border-gray-800 pt-6 space-y-4">
            <div className="rounded-2xl border border-indigo-100 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-900/20 p-4">
              <div className="mb-3 flex items-center gap-3">
                <div className="rounded-xl bg-indigo-600 p-2 text-white"><Info size={16} /></div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600">Last Advance Details</p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">{selectedEmployeeData ? `${selectedEmployeeData.employeeCode} - ${selectedEmployeeData.name}` : 'Select employee to view previous advance'}</p>
                </div>
              </div>
              {!form.employeeId ? (
                <p className="rounded-xl bg-white/80 dark:bg-gray-900/50 p-3 text-xs font-black uppercase tracking-wider text-gray-500">Please select personnel first. Last advance details will show here.</p>
              ) : lastAdvance ? (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-white/80 dark:bg-gray-900/50 p-3">
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Date</p>
                    <p className="mt-1 text-xs font-black text-gray-900 dark:text-white">{new Date(lastAdvance.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                  </div>
                  <div className="rounded-xl bg-white/80 dark:bg-gray-900/50 p-3">
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Approved Amount</p>
                    <p className="mt-1 text-xs font-black text-gray-900 dark:text-white">INR {getApprovedAmount(lastAdvance).toLocaleString('en-IN')}</p>
                  </div>
                  <div className="rounded-xl bg-white/80 dark:bg-gray-900/50 p-3">
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Reason</p>
                    <p className="mt-1 text-xs font-black text-gray-900 dark:text-white line-clamp-2">{lastAdvance.purpose || lastAdvance.reason || '-'}</p>
                  </div>
                  <div className="rounded-xl bg-white/80 dark:bg-gray-900/50 p-3">
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Status</p>
                    <p className="mt-1 text-xs font-black text-gray-900 dark:text-white">{lastAdvance.status || '-'}</p>
                  </div>
                </div>
              ) : (
                <p className="rounded-xl bg-white/80 dark:bg-gray-900/50 p-3 text-xs font-black uppercase tracking-wider text-gray-500">No previous advance found for this employee.</p>
              )}
            </div>

            <div className="flex flex-col gap-3 border-t pt-5 dark:border-gray-800 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap gap-2">
                {editing && form.status === 'PENDING' && canExecute && (
                  <>
                    <button className="inline-flex h-10 items-center gap-2 rounded-xl border border-emerald-500 bg-emerald-600 px-5 text-xs font-black uppercase tracking-widest text-white shadow-lg shadow-emerald-900/20 transition hover:bg-emerald-500" onClick={() => approve(editing)}>
                      <ShieldCheck size={14} /> Approve
                    </button>
                    <button className="inline-flex h-10 items-center gap-2 rounded-xl border border-rose-500 bg-rose-600 px-5 text-xs font-black uppercase tracking-widest text-white shadow-lg shadow-rose-900/20 transition hover:bg-rose-500" onClick={() => decline(editing)}>
                      <XCircle size={14} /> Reject
                    </button>
                  </>
                )}
              </div>
              <div className="flex justify-end gap-3">
                <button className="btn-secondary" onClick={() => setModal(false)}>{editing ? 'Close' : 'Cancel Action'}</button>
                {!editing && <button className="btn-primary px-12" onClick={save}>Log Advance Request</button>}
              </div>
            </div>
          </div>
        </div>
      </Modal>

      <Modal open={printPreview} onClose={() => setPrintPreview(false)} title="Advance Ledger Print Preview" size="2xl">
        <div className="space-y-5 py-4">
          <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-700 dark:bg-slate-900">
            <HRRegisterPrintTemplate
              title="Advance Ledger Register"
              subtitle="Personnel advance, authorization, and payroll deduction summary"
              documentCode="HR-ADVANCE-LEDGER"
              records={filtered}
              columns={advancePrintColumns}
              summary={advancePrintSummary}
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
            <button className="btn-secondary" onClick={() => setPrintPreview(false)}>Close Preview</button>
            <button className="btn-primary px-10" onClick={() => window.print()}><Printer size={14} /> Print</button>
          </div>
        </div>
      </Modal>
      <Modal open={!!printRecord} onClose={() => setPrintRecord(null)} title="Advance Ledger Record Print Preview" size="2xl">
        {printRecord && (
          <div className="space-y-5 py-4">
            <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-700 dark:bg-slate-900">
              <HRRegisterPrintTemplate
                title="Advance Ledger Register"
                subtitle="Single advance request preview"
                documentCode="HR-ADVANCE-LEDGER"
                records={[printRecord]}
                columns={singleAdvancePrintColumns}
                summary={[
                  { label: 'Employee', value: printRecord.employee?.name || '-' },
                  { label: 'Requested Amount', value: `INR ${Number(printRecord.amount || 0).toLocaleString('en-IN')}` },
                  { label: 'Approved Amount', value: printRecord.status === 'APPROVED' ? `INR ${getApprovedAmount(printRecord).toLocaleString('en-IN')}` : '-' },
                  { label: 'Status', value: printRecord.status || '-' },
                  { label: 'Approved By', value: getApprovedBy(printRecord) },
                ]}
              />
            </div>
            <div className="flex justify-end gap-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
              <button className="btn-secondary" onClick={() => setPrintRecord(null)}>Close Preview</button>
              <button className="btn-primary px-10" onClick={() => window.print()}><Printer size={14} /> Print</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
