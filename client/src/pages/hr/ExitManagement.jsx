import { useEffect, useState, useMemo } from 'react'
import { useSelector } from 'react-redux'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, PageHeader, Spinner, Empty, FormRow, SearchableSelect, ExcelFilter, Badge, CalendarPicker, RecordPagination, SortableHeader, useRecordPagination, useTableSort, HRRegisterPrintTemplate } from '../../components/ui'
import { usePermissions } from '../../hooks/usePermissions'
import { LogOut, Trash2, Edit3, Plus, RotateCcw, User, FileText, ShieldCheck, History, XCircle, Upload, X, Eye, Printer } from 'lucide-react'

const blank = { employeeId: '', exitDate: new Date().toISOString().slice(0, 10), reason: '', type: 'RESIGNATION', status: 'PENDING', documents: [] }
const MAX_DOCUMENT_SIZE = 5 * 1024 * 1024

const createDocumentRow = () => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  documentName: '',
  file: null,
  previewUrl: ''
})

const formatBytes = (bytes = 0) => {
  const size = Number(bytes || 0)
  if (!size) return '0 KB'
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

const displayDate = (value) => {
  const text = String(value || '').trim()
  if (!text) return '-'
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? text.slice(0, 10) : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function ExitManagement() {
  const { user } = useSelector(s => s.auth)
  const { canWrite, canExecute, canDeleteSingle, canDeleteMulti } = usePermissions('hr_exit')
  const [list, setList] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [employeeFilterIds, setEmployeeFilterIds] = useState(null)
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])
  const [documentRows, setDocumentRows] = useState([createDocumentRow()])
  const [saving, setSaving] = useState(false)
  const [printPreview, setPrintPreview] = useState(false)
  const [printRecord, setPrintRecord] = useState(null)

  const filteredRecordOptions = useMemo(() => {
    let base = list
    if (employeeFilterIds && employeeFilterIds.length > 0) {
      base = base.filter(item => employeeFilterIds.includes(item.employeeId))
    }
    return base.map(item => ({ label: `${item.employee?.employeeCode || ''} - ${item.employee?.name || 'Unknown'}`, value: item.id }))
  }, [list, employeeFilterIds])

  const filteredEmployeeOptions = useMemo(() => {
    const exitingIds = new Set(list.map(item => item.employeeId).filter(Boolean))
    let base = employees.filter(emp => exitingIds.has(emp.id))

    if (recordFilterIds && recordFilterIds.length > 0) {
      const activeEmployeeIds = new Set(list.filter(item => recordFilterIds.includes(item.id)).map(item => item.employeeId))
      base = base.filter(emp => activeEmployeeIds.has(emp.id))
    }
    return base.map(emp => ({ label: `${emp.employeeCode} - ${emp.name}`, value: emp.id, subLabel: emp.department }))
  }, [employees, list, recordFilterIds])

  const load = async () => {
    try {
      const [exitRes, empRes] = await Promise.all([
        api.get('/exits'),
        api.get('/employees?minimal=true')
      ])
      setList(exitRes.data.data)
      setEmployees(empRes.data.data)
    } catch (e) {
      toast.error('Failed to load separation registry')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const resetDocumentRows = () => {
    documentRows.forEach(row => {
      if (row.previewUrl) URL.revokeObjectURL(row.previewUrl)
    })
    setDocumentRows([createDocumentRow()])
  }

  const openAddModal = () => {
    resetDocumentRows()
    setForm({ ...blank, documents: [] })
    setEditing(null)
    setModal(true)
  }

  const openEditModal = (item) => {
    resetDocumentRows()
    setForm({ ...blank, ...item, documents: Array.isArray(item.documents) ? item.documents : [] })
    setEditing(item.id)
    setModal(true)
  }

  const closeModal = () => {
    resetDocumentRows()
    setModal(false)
  }

  const addDocumentRow = () => setDocumentRows(rows => [...rows, createDocumentRow()])

  const updateDocumentRow = (rowId, patch) => {
    setDocumentRows(rows => rows.map(row => row.id === rowId ? { ...row, ...patch } : row))
  }

  const handleDocumentSelect = (rowId, file) => {
    if (!file) return
    if (file.size > MAX_DOCUMENT_SIZE) return toast.error('Document file size must be less than 5MB')
    const oldRow = documentRows.find(row => row.id === rowId)
    if (oldRow?.previewUrl) URL.revokeObjectURL(oldRow.previewUrl)
    updateDocumentRow(rowId, { file, previewUrl: URL.createObjectURL(file) })
  }

  const removeDocumentRow = (rowId) => {
    const row = documentRows.find(item => item.id === rowId)
    if (row?.previewUrl) URL.revokeObjectURL(row.previewUrl)
    setDocumentRows(rows => rows.length === 1
      ? [{ ...rows[0], documentName: '', file: null, previewUrl: '' }]
      : rows.filter(item => item.id !== rowId)
    )
  }

  const clearDocumentFile = (rowId) => {
    const row = documentRows.find(item => item.id === rowId)
    if (row?.previewUrl) URL.revokeObjectURL(row.previewUrl)
    updateDocumentRow(rowId, { file: null, previewUrl: '' })
  }

  const removeSavedDocument = (documentId) => {
    setForm(previous => ({
      ...previous,
      documents: (previous.documents || []).filter(doc => doc.id !== documentId)
    }))
  }

  const uploadPendingDocuments = async () => {
    const pending = documentRows.filter(row => row.file)
    for (const row of pending) {
      if (!row.documentName.trim()) throw new Error('Document name is required for every uploaded file')
    }

    const uploaded = []
    for (const row of pending) {
      const payload = new FormData()
      payload.append('documentName', row.documentName.trim())
      payload.append('file', row.file)
      const res = await api.post('/exits/upload-document', payload, { headers: { 'Content-Type': 'multipart/form-data' } })
      if (res.data?.data) uploaded.push(res.data.data)
    }
    return uploaded
  }

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return
    if (!confirm(`Are you sure you want to purge ${selectedIds.length} separation records?`)) return
    const tid = toast.loading('Purging records...')
    try {
      await Promise.all(selectedIds.map(id => api.delete(`/exits/${id}`)))
      toast.success('Records purged successfully', { id: tid })
      setSelectedIds([]); load()
    } catch (e) { toast.error('Purge failed', { id: tid }) }
  }

  const save = async (statusOverride = null) => {
    if (saving) return
    if (!form.employeeId || !form.exitDate) return toast.error('Mandatory fields missing')
    if (editing && !canExecute) return toast.error('Action permission required for separation approval')
    if (editing && !statusOverride) return toast.error('Submitted separation data is locked. Use accept or decline only.')
    const tid = toast.loading('Syncing separation record...')
    setSaving(true)
    try {
      const uploadedDocuments = await uploadPendingDocuments()
      const nextStatus = statusOverride || form.status || 'PENDING'
      const approvalStamp = ['APPROVED', 'DECLINED', 'REJECTED'].includes(String(nextStatus).toUpperCase())
        ? new Date().toISOString()
        : null
      const payload = {
        ...form,
        status: nextStatus,
        ...(approvalStamp ? { approvedAt: approvalStamp, approvalDate: approvalStamp, approvedBy: user?.name } : {}),
        documents: [...(form.documents || []), ...uploadedDocuments]
      }
      if (editing) await api.put(`/exits/${editing}`, payload)
      else await api.post('/exits', payload)
      toast.success(editing ? 'Dossier revised' : 'Separation archived', { id: tid })
      closeModal()
      load()
    } catch (e) { toast.error(e.response?.data?.message || e.message || 'Sync failed', { id: tid }) }
    finally { setSaving(false) }
  }

  const filtered = list.filter(item => {
    const matchesEmployee = employeeFilterIds === null || employeeFilterIds.includes(item.employeeId)
    const matchesExcel = recordFilterIds === null || recordFilterIds.includes(item.id)
    return matchesEmployee && matchesExcel
  })
  const { sortedRecords: sortedExits, sortConfig, requestSort } = useTableSort(filtered)
  const exitPagination = useRecordPagination(sortedExits, {
    resetKey: JSON.stringify({ employeeFilterIds, recordFilterIds, sortConfig })
  })
  const pagedExits = exitPagination.pageRecords
  const exitPrintSummary = [
    { label: 'Records', value: sortedExits.length },
    { label: 'Pending', value: sortedExits.filter(item => item.status === 'PENDING').length },
    { label: 'Approved', value: sortedExits.filter(item => item.status === 'APPROVED').length },
    { label: 'Declined', value: sortedExits.filter(item => item.status === 'DECLINED').length },
  ]
  const exitPrintColumns = [
    { label: 'Employee', key: item => `${item.employee?.employeeCode || '-'} - ${item.employee?.name || '-'}` },
    { label: 'Department', key: 'employee.department' },
    { label: 'Separation Date', key: item => displayDate(item.exitDate) },
    { label: 'Type', key: 'type' },
    { label: 'Reason', key: 'reason' },
    { label: 'Status', key: 'status', align: 'center' },
    { label: 'Approval Date', key: item => displayDate(item.approvedAt || item.approvalDate) },
    { label: 'Documents', key: item => `${Array.isArray(item.documents) ? item.documents.length : 0} file(s)`, align: 'center' },
  ]
  const isExitLockedForEdit = Boolean(editing)
  const selectedExitEmployee = form.employee || employees.find(e => e.id === form.employeeId)
  return (
    <>
    <div className="record-page-shell no-print">
      <PageHeader 
        title="Exit Protocols" 
        subtitle="Manage industrial personnel separation, decommissioning workflows, and terminal settlement archives."
        icon={<LogOut size={24} className="text-indigo-600" />}
        actions={<div className="flex gap-3">
          <button className="btn-secondary h-[42px]" onClick={() => setPrintPreview(true)}>
            <Printer size={14} /> Print Preview
          </button>
          {canWrite && <>
          {canDeleteMulti && selectedIds.length > 0 && (
            <button className="btn-secondary text-rose-600 border-rose-100 bg-rose-50 hover:bg-rose-600 hover:text-white h-[42px]" onClick={handleBulkDelete}>
              <Trash2 size={14} /> Batch Purge ({selectedIds.length})
            </button>
          )}
          <button className="btn-primary h-[42px]" onClick={openAddModal}><Plus size={14} /> Log Separation</button>
          </>}
        </div>} 
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
          <ExcelFilter
            label="Personnel Selection"
            options={filteredEmployeeOptions}
            value={employeeFilterIds}
            onChange={setEmployeeFilterIds}
            placeholder="All Personnel"
          />
          <ExcelFilter
            label="Exit Log"
            options={filteredRecordOptions}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="Search Records"
          />
          <button onClick={() => { setEmployeeFilterIds(null); setRecordFilterIds(null) }} className="btn-secondary px-6 h-[42px] w-full"><RotateCcw size={14} /> Reset Filters</button>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gray-50 dark:bg-gray-800">
                <tr>
                  {canDeleteMulti && (
                    <th className="px-6 py-4 w-10">
                      <input type="checkbox" className="accent-indigo-600 w-4 h-4 rounded cursor-pointer" onChange={e => setSelectedIds(e.target.checked ? pagedExits.map(i => i.id) : [])} checked={pagedExits.length > 0 && pagedExits.every(item => selectedIds.includes(item.id))} />
                    </th>
                  )}
                  <th className="px-6 py-4 border-b dark:border-gray-700"><SortableHeader label="Personnel Portfolio" sortKey="employee.name" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-4 border-b dark:border-gray-700"><SortableHeader label="Separation Profile" sortKey="exitDate" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-4 border-b dark:border-gray-700"><SortableHeader label="Security Status" sortKey="status" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-4 border-b dark:border-gray-700"><SortableHeader label="Approval Date" sortKey="approvedAt" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-4 text-right text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest border-b dark:border-gray-700">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filtered.length === 0 ? (
                  <tr><td colSpan={canDeleteMulti ? 6 : 5}><Empty /></td></tr>
                ) : pagedExits.map(item => (
                      <tr key={item.id} data-record-id={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    {canDeleteMulti && (
                      <td className="px-6 py-4">
                        <input type="checkbox" className="accent-indigo-600 w-4 h-4 rounded cursor-pointer" checked={selectedIds.includes(item.id)} onChange={() => setSelectedIds(p => p.includes(item.id) ? p.filter(i => i !== item.id) : [...p, item.id])} />
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors border border-transparent group-hover:border-indigo-100 dark:group-hover:border-indigo-900">
                          <User size={14} />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{item.employee?.name}</span>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{item.employee?.employeeCode} • {item.employee?.department}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2 text-[10px] font-black text-gray-700 dark:text-gray-300 uppercase tracking-widest">
                          <History size={12} className="text-indigo-500" /> {new Date(item.exitDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </div>
                        <span className="text-[9px] font-black text-indigo-600 dark:text-indigo-400 uppercase bg-indigo-50 dark:bg-indigo-900/20 px-2.5 py-0.5 rounded border border-indigo-100 dark:border-indigo-800 w-fit tracking-[0.1em]">
                          {item.type}
                        </span>
                        {Array.isArray(item.documents) && item.documents.length > 0 && (
                          <span className="text-[9px] font-black text-emerald-600 dark:text-emerald-400 uppercase bg-emerald-50 dark:bg-emerald-900/20 px-2.5 py-0.5 rounded border border-emerald-100 dark:border-emerald-800 w-fit tracking-[0.1em]">
                            {item.documents.length} Document(s)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4"><Badge status={item.status} /></td>
                    <td className="px-6 py-4">
                      <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400">
                        {displayDate(item.approvedAt || item.approvalDate)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setPrintRecord(item)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest h-9" title="Print Preview"><Printer size={14} /></button>
                        {(canWrite || canExecute) && <button onClick={() => openEditModal(item)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest h-9" title="View / Approve Dossier"><Edit3 size={14} /></button>}
                        {canDeleteSingle && <button onClick={() => { if(confirm('Permanently purge this separation record?')) api.delete(`/exits/${item.id}`).then(load) }} className="btn-secondary py-1.5 px-3 text-[10px] font-black text-rose-600 border-rose-100 bg-rose-50 hover:bg-rose-600 hover:text-white uppercase tracking-widest h-9" title="Purge Record"><Trash2 size={14} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={exitPagination.page}
            totalRecords={exitPagination.totalRecords}
            pageSize={exitPagination.pageSize}
            onPageChange={exitPagination.setPage}
          />
        </div>
      )}

      <Modal open={modal} onClose={closeModal} title={editing ? 'Revise Separation Dossier' : 'Commission Decommissioning Protocol'} size="xl">
        <div className="space-y-6 py-6">
          {isExitLockedForEdit && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[10px] font-black uppercase tracking-widest text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
              Submitted separation data is locked. Use accept or decline from this footer.
            </div>
          )}
          {isExitLockedForEdit ? (
            <div>
              <label className="label uppercase tracking-widest">Personnel Identity *</label>
              <div className="input-field flex items-center font-black uppercase tracking-tight text-gray-500 dark:text-gray-400">
                {form.employee ? `${form.employee.employeeCode || ''} - ${form.employee.name || ''}` : employees.find(e => e.id === form.employeeId)?.name || '-'}
              </div>
            </div>
          ) : (
            <SearchableSelect
              label="Personnel Identity *"
              options={employees.filter(e => e.isActive || e.id === form.employeeId).map(e => ({ label: `${e.employeeCode} - ${e.name}`, value: e.id, subLabel: e.department }))}
              value={form.employeeId}
              onChange={val => setForm({ ...form, employeeId: val })}
              placeholder="Search directory..."
            />
          )}
          <FormRow cols={2}>
            {isExitLockedForEdit ? (
              <>
                <div>
                  <label className="label uppercase tracking-widest">Separation Date *</label>
                  <input className="input-field cursor-not-allowed bg-gray-50 font-black text-gray-500 dark:bg-gray-900 dark:text-gray-400" value={form.exitDate || '-'} readOnly />
                </div>
                <div>
                  <label className="label uppercase tracking-widest">Exit Classification *</label>
                  <div className="input-field flex items-center font-black uppercase tracking-tight text-gray-500 dark:text-gray-400">{form.type || '-'}</div>
                </div>
              </>
            ) : (
              <>
                <CalendarPicker label="Separation Date *" value={form.exitDate} onChange={v => setForm({ ...form, exitDate: v })} />
                <SearchableSelect 
                  label="Exit Classification *" 
                  options={['RESIGNATION', 'TERMINATION', 'RETIREMENT', 'DEATH', 'ABSCONDING'].map(t => ({ label: t, value: t }))}
                  value={form.type} 
                  onChange={v => setForm({ ...form, type: v })} 
                />
              </>
            )}
          </FormRow>
          <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-4 dark:border-sky-500/20 dark:bg-sky-500/10">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-sky-700 dark:text-sky-300">Employee Requested Exit</p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Submitted separation data yaha read-only summary ke roop me visible rahega.</p>
              </div>
              <Badge status={form.status || 'PENDING'} />
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div className="rounded-xl border border-sky-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Employee</p>
                <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{selectedExitEmployee ? `${selectedExitEmployee.employeeCode || ''} - ${selectedExitEmployee.name || ''}` : '-'}</p>
              </div>
              <div className="rounded-xl border border-sky-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Separation Date</p>
                <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{displayDate(form.exitDate)}</p>
              </div>
              <div className="rounded-xl border border-sky-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Exit Type</p>
                <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{form.type || '-'}</p>
              </div>
              <div className="rounded-xl border border-sky-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Documents</p>
                <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{Array.isArray(form.documents) ? form.documents.length : 0} file(s)</p>
              </div>
            </div>
          </div>
          {isExitLockedForEdit && (
            <div className="rounded-2xl border border-violet-200 bg-violet-50/80 p-4 dark:border-violet-500/20 dark:bg-violet-500/10">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-violet-700 dark:text-violet-300">Approval Details</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Exit approval decision aur final authorization yaha dikhega.</p>
                </div>
                <Badge status={form.status || 'PENDING'} />
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Approval Date</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{displayDate(form.approvedAt || form.approvalDate)}</p>
                </div>
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Approved By</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{form.approvedBy || '-'}</p>
                </div>
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Decision</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{form.status || 'PENDING'}</p>
                </div>
                <div className="rounded-xl border border-violet-100 bg-white/80 p-3 dark:border-white/10 dark:bg-gray-950/30">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Department</p>
                  <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{selectedExitEmployee?.department || '-'}</p>
                </div>
              </div>
            </div>
          )}
          <div>
            <label className="label uppercase tracking-widest">Justification & Final Feedback *</label>
            <div className="relative">
              <FileText size={14} className="absolute left-3 top-4 text-gray-400" />
              <textarea className={`input-field pl-9 h-32 font-bold ${isExitLockedForEdit ? 'cursor-not-allowed bg-gray-50 text-gray-500 dark:bg-gray-900 dark:text-gray-400' : ''}`} value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder="Enter primary reason for separation or terminal feedback summary..." readOnly={isExitLockedForEdit} />
            </div>
          </div>
          <div className="rounded-lg border border-gray-200 bg-gray-50/50 p-4 dark:border-gray-700 dark:bg-gray-900/20">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-700 dark:text-gray-200">Resignation / Exit Documents</p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">Document name user khud type karega, phir file choose karega.</p>
              </div>
              {!isExitLockedForEdit && (
                <button type="button" className="btn-secondary py-2 px-3 text-[10px] font-black uppercase tracking-widest" onClick={addDocumentRow}>
                  <Plus size={13} /> Add Document
                </button>
              )}
            </div>

            {!isExitLockedForEdit && (
              <div className="space-y-3">
                {documentRows.map((row, index) => (
                  <div key={row.id} className="grid grid-cols-1 gap-3 rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_42px]">
                    <div>
                      <label className="label uppercase tracking-widest">Document Name {index + 1}</label>
                      <input
                        className="input-field h-[42px] font-bold"
                        value={row.documentName}
                        onChange={e => updateDocumentRow(row.id, { documentName: e.target.value })}
                        placeholder="Resignation Letter / Clearance Form..."
                      />
                    </div>
                    <div>
                      <label className="label uppercase tracking-widest">Upload File</label>
                      {row.file ? (
                        <div className="flex h-[42px] items-center gap-3 rounded border border-gray-200 bg-gray-50 px-3 dark:border-gray-700 dark:bg-gray-900">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded bg-white dark:bg-gray-800">
                            {row.file.type?.startsWith('image/') ? <img src={row.previewUrl} className="h-full w-full object-cover" /> : <FileText size={17} className="text-indigo-500" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-black text-gray-900 dark:text-white">{row.file.name}</p>
                            <p className="text-[9px] font-bold uppercase text-gray-400">{formatBytes(row.file.size)}</p>
                          </div>
                          <button type="button" className="rounded p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10" onClick={() => clearDocumentFile(row.id)} title="Remove file">
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <label className="flex h-[42px] cursor-pointer items-center justify-center gap-2 rounded border border-dashed border-gray-300 bg-white px-3 text-[10px] font-black uppercase tracking-widest text-indigo-600 hover:border-indigo-400 hover:bg-indigo-50 dark:border-gray-700 dark:bg-gray-900 dark:hover:bg-indigo-500/10">
                          <Upload size={14} /> Choose File
                          <input
                            type="file"
                            className="hidden"
                            accept=".pdf,image/*"
                            onChange={e => handleDocumentSelect(row.id, e.target.files?.[0])}
                          />
                        </label>
                      )}
                    </div>
                    <button type="button" className="self-end h-[42px] rounded border border-rose-100 bg-rose-50 px-3 text-rose-600 hover:bg-rose-600 hover:text-white dark:border-rose-500/20 dark:bg-rose-500/10" onClick={() => removeDocumentRow(row.id)} title="Remove document row">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {Array.isArray(form.documents) && form.documents.length > 0 && (
              <div className="mt-4 rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
                <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-gray-700">
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-700 dark:text-gray-200">Saved Documents</p>
                  <span className="text-[10px] font-bold text-gray-400">{form.documents.length} file(s)</span>
                </div>
                <div className="divide-y divide-gray-100 dark:divide-gray-700">
                  {form.documents.map(doc => (
                    <div key={doc.id || doc.fileUrl} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-gray-900 dark:text-white">{doc.documentName || doc.fileName}</p>
                        <p className="truncate text-[10px] font-bold uppercase tracking-wider text-gray-400">{doc.fileName} - {formatBytes(doc.fileSize)}</p>
                      </div>
                      <div className="flex gap-2">
                        <a href={doc.fileUrl} target="_blank" rel="noreferrer" className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest">
                          <Eye size={13} /> Preview
                        </a>
                        {!isExitLockedForEdit && (
                          <button type="button" className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest text-rose-600" onClick={() => removeSavedDocument(doc.id)}>
                            <Trash2 size={13} /> Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-3 pt-6 border-t dark:border-gray-800">
            <button className="btn-secondary" onClick={closeModal}>Cancel Protocol</button>
            {canExecute && editing && form.status === 'PENDING' && (
              <>
                <button className="btn-secondary border-rose-100 bg-rose-50 px-8 text-rose-600 hover:bg-rose-600 hover:text-white" onClick={() => save('DECLINED')} disabled={saving}>
                  <XCircle size={14} /> Decline
                </button>
                <button className="btn-secondary border-emerald-100 bg-emerald-50 px-8 text-emerald-600 hover:bg-emerald-600 hover:text-white" onClick={() => save('APPROVED')} disabled={saving}>
                  <ShieldCheck size={14} /> Accept
                </button>
              </>
            )}
            {!editing && <button className="btn-primary px-12" onClick={() => save()} disabled={saving}>{saving ? 'Saving...' : 'Archive Separation'}</button>}
          </div>
        </div>
      </Modal>

      <Modal open={printPreview} onClose={() => setPrintPreview(false)} title="Exit Protocols Print Preview" size="2xl">
        <div className="space-y-5 py-4">
          <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-700 dark:bg-slate-900">
            <HRRegisterPrintTemplate
              title="Exit Protocols Register"
              subtitle="Personnel separation, authorization status, and attached document summary"
              documentCode="HR-EXIT-REGISTER"
              records={sortedExits}
              columns={exitPrintColumns}
              summary={exitPrintSummary}
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
            <button className="btn-secondary" onClick={() => setPrintPreview(false)}>Close Preview</button>
            <button className="btn-primary px-10" onClick={() => window.print()}><Printer size={14} /> Print</button>
          </div>
        </div>
      </Modal>
      <Modal open={!!printRecord} onClose={() => setPrintRecord(null)} title="Exit Protocol Record Print Preview" size="2xl">
        {printRecord && (
          <div className="space-y-5 py-4">
            <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-700 dark:bg-slate-900">
              <HRRegisterPrintTemplate
                title="Exit Protocols Register"
                subtitle="Single separation record preview"
                documentCode="HR-EXIT-REGISTER"
                records={[printRecord]}
                columns={exitPrintColumns}
                summary={[
                  { label: 'Employee', value: printRecord.employee?.name || '-' },
                  { label: 'Type', value: printRecord.type || '-' },
                  { label: 'Status', value: printRecord.status || '-' },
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
    {printPreview && (
      <div className="print-only">
        <HRRegisterPrintTemplate
          title="Exit Protocols Register"
          subtitle="Personnel separation, authorization status, and attached document summary"
          documentCode="HR-EXIT-REGISTER"
          records={sortedExits}
          columns={exitPrintColumns}
          summary={exitPrintSummary}
        />
      </div>
    )}
    {printRecord && (
      <div className="print-only">
        <HRRegisterPrintTemplate
          title="Exit Protocols Register"
          subtitle="Single separation record preview"
          documentCode="HR-EXIT-REGISTER"
          records={[printRecord]}
          columns={exitPrintColumns}
          summary={[
            { label: 'Employee', value: printRecord.employee?.name || '-' },
            { label: 'Type', value: printRecord.type || '-' },
            { label: 'Status', value: printRecord.status || '-' },
          ]}
        />
      </div>
    )}
    </>
  )
}
