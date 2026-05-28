import { useEffect, useState, useMemo } from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, PageHeader, Spinner, Empty, FormRow, SearchableSelect, ExcelFilter, Badge, ExportButton, HRRegisterPrintTemplate, RecordPagination, useRecordPagination, CalendarPicker } from '../../components/ui'
import { usePermissions } from '../../hooks/usePermissions'
import { Briefcase, Trash2, Edit3, Plus, RotateCcw, Users, UserPlus, Building2, FileText, Printer, CheckCircle, XCircle, LockKeyhole, Eye } from 'lucide-react'

const toDateInputValue = (value = new Date()) => {
  if (!value) return ''
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10)
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

const createBlankMandate = () => ({
  title: '',
  department: '',
  positionType: 'FULL_TIME',
  openings: 1,
  status: 'OPEN',
  description: '',
  requirements: '',
  startDate: toDateInputValue(),
  endDate: ''
})

const normalizeMandate = (item = {}) => ({
  ...createBlankMandate(),
  ...item,
  startDate: toDateInputValue(item.startDate || item.postedDate || item.date || new Date()),
  endDate: toDateInputValue(item.endDate || item.closingDate || item.lastDate),
  description: item.description || item.requirements || '',
  requirements: item.requirements || item.description || '',
  status: item.status || 'OPEN'
})

const displayDate = (value) => {
  const text = String(value || '').trim()
  if (!text) return '-'
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? text.slice(0, 10) : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function Recruitment() {
  const { canWrite, canExecute, canDeleteSingle, canDeleteMulti } = usePermissions('hr_recruitment')
  const [list, setList] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(createBlankMandate())
  const [editing, setEditing] = useState(null)
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [monthFilter, setMonthFilter] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const [printPreview, setPrintPreview] = useState(false)
  const [printRecord, setPrintRecord] = useState(null)
  const [viewRecord, setViewRecord] = useState(null)

  const load = async () => {
    try {
      const [jobRes, deptRes] = await Promise.all([
        api.get('/jobs'),
        api.get('/departments')
      ])
      const jobs = (jobRes.data.data || []).map(normalizeMandate)
      setList(jobs)
      setDepartments(deptRes.data.data)
    } catch (e) {
      toast.error('Failed to load job registry')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return
    if (!confirm(`Are you sure you want to purge ${selectedIds.length} job mandates?`)) return
    const tid = toast.loading('Purging mandates...')
    try {
      await Promise.all(selectedIds.map(id => api.delete(`/jobs/${id}`)))
      toast.success('Mandates purged successfully', { id: tid })
      setSelectedIds([])
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Purge failed', { id: tid })
    }
  }

  const handleDeleteRecord = async (item) => {
    if (!canDeleteSingle) return
    const title = item.title || 'this mandate'
    if (!confirm(`Permanently delete "${title}"?`)) return
    const tid = toast.loading('Deleting mandate...')
    try {
      await api.delete(`/jobs/${item.id}`)
      setSelectedIds(prev => prev.filter(id => id !== item.id))
      toast.success('Mandate deleted', { id: tid })
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Delete failed', { id: tid })
    }
  }

  const save = async () => {
    if (editing) return toast.error('Submitted mandate is locked. Use action approval only.')
    if (!form.title || !form.department || !String(form.description || '').trim() || !form.endDate) return toast.error('Mandate title, department, scope, and last date are mandatory')
    if (toDateInputValue(form.endDate) < toDateInputValue(form.startDate || new Date())) return toast.error('Last date start date se pehle nahi ho sakti')
    if (editing && list.find(item => item.id === editing)?.status === 'CLOSED') return toast.error('Closed mandate cannot be edited')
    const payload = normalizeMandate({
      ...form,
      startDate: form.startDate || toDateInputValue(),
      endDate: toDateInputValue(form.endDate)
    })
    const tid = toast.loading('Syncing mandate...')
    try {
      if (editing) await api.put(`/jobs/${editing}`, payload)
      else await api.post('/jobs', payload)
      toast.success(editing ? 'Mandate corrected' : 'Mandate published', { id: tid })
      setModal(false); load()
    } catch (e) { toast.error(e.response?.data?.message || 'Sync failed', { id: tid }) }
  }

  const updateMandateStatus = async (item, status) => {
    if (!canExecute) return toast.error('Action permission required for mandate approval')
    if (item.status === 'CLOSED') return toast.error('Closed mandate can only be viewed')
    const shouldCloseAndLock = status === 'DECLINED'
    const nextStatus = shouldCloseAndLock ? 'CLOSED' : status
    const prompts = {
      APPROVED: `Approve mandate "${item.title}"?`,
      DECLINED: `Decline mandate "${item.title}"? This will close and lock the mandate.`,
      CLOSED: `Close mandate "${item.title}"? Once closed, it cannot be edited.`
    }
    if (!confirm(prompts[status] || `Update mandate "${item.title}"?`)) return
    const tid = toast.loading(nextStatus === 'CLOSED' ? 'Closing mandate...' : 'Updating mandate status...')
    try {
      const stamp = new Date().toISOString()
      await api.put(`/jobs/${item.id}`, {
        status: nextStatus,
        decisionStatus: status,
        approvalDate: ['APPROVED', 'DECLINED'].includes(status) ? stamp : item.approvalDate,
        approvedAt: status === 'APPROVED' ? stamp : item.approvedAt,
        declinedAt: status === 'DECLINED' ? stamp : item.declinedAt,
        closedAt: nextStatus === 'CLOSED' ? stamp : item.closedAt,
        closeReason: status === 'DECLINED' ? 'Declined mandate' : item.closeReason
      })
      setSelectedIds(prev => prev.filter(id => id !== item.id))
      setModal(false)
      setEditing(null)
      toast.success(
        status === 'DECLINED'
          ? 'Mandate declined, closed and locked'
          : status === 'CLOSED'
            ? 'Mandate closed and locked'
            : `Mandate ${status.toLowerCase()}`,
        { id: tid }
      )
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Mandate status could not be updated', { id: tid })
    }
  }

  const filteredStatuses = useMemo(() => {
    const visibleStatuses = new Set(list.map(i => i.status).filter(Boolean))
    return [
      { label: 'Open', value: 'OPEN' },
      { label: 'Approved', value: 'APPROVED' },
      { label: 'Declined', value: 'DECLINED' },
      { label: 'Closed', value: 'CLOSED' },
      { label: 'On Hold', value: 'ON_HOLD' }
    ].filter(s => visibleStatuses.has(s.value))
  }, [list])

  const filteredMandateOptions = useMemo(() => {
    let base = list
    if (statusFilter) base = base.filter(i => i.status === statusFilter)
    if (monthFilter) base = base.filter(i => String(i.startDate || '').slice(0, 7) === monthFilter || String(i.endDate || '').slice(0, 7) === monthFilter)
    return base.map(item => ({ label: `${item.title || 'Unknown'} - ${item.department || ''}`, value: item.id }))
  }, [list, statusFilter, monthFilter])

  const filtered = useMemo(() => {
    return list.filter(item => {
      const matchesStatus = !statusFilter || item.status === statusFilter
      const matchesMonth = !monthFilter || String(item.startDate || '').slice(0, 7) === monthFilter || String(item.endDate || '').slice(0, 7) === monthFilter
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(item.id)
      return matchesStatus && matchesMonth && matchesExcel
    })
  }, [list, statusFilter, monthFilter, recordFilterIds])

  const recruitmentPagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ statusFilter, monthFilter, recordFilterIds })
  })
  const pagedRecruitment = recruitmentPagination.pageRecords
  const recruitmentPrintSummary = [
    { label: 'Mandates', value: filtered.length },
    { label: 'Headcount', value: filtered.reduce((sum, item) => sum + Number(item.openings || 0), 0) },
    { label: 'Open', value: filtered.filter(item => item.status === 'OPEN').length },
    { label: 'Closed', value: filtered.filter(item => item.status === 'CLOSED').length },
  ]
  const recruitmentPrintColumns = [
    { label: 'Mandate', key: 'title' },
    { label: 'Department', key: 'department' },
    { label: 'Type', key: 'positionType' },
    { label: 'Headcount', key: 'openings', align: 'center' },
    { label: 'Start', key: item => displayDate(item.startDate) },
    { label: 'Last Date', key: item => displayDate(item.endDate) },
    { label: 'Status', key: 'status', align: 'center' },
    { label: 'Approval Date', key: item => displayDate(item.approvalDate || item.approvedAt || item.declinedAt || item.closedAt || item.autoClosedAt) },
    { label: 'Scope', key: item => item.description || item.requirements || '-' },
  ]
  const isMandateLockedForEdit = Boolean(editing)

  const handleExport = () => {
    if (filtered.length === 0) return toast.error('Registry is empty')
    const headers = ['Title', 'Department', 'Type', 'Openings', 'Start Date', 'Last Date', 'Status', 'Approval Date']
    const rows = filtered.map(j => [j.title, j.department, j.positionType, j.openings, j.startDate, j.endDate, j.status, displayDate(j.approvalDate || j.approvedAt || j.declinedAt || j.closedAt || j.autoClosedAt)])
    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n")
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.setAttribute("download", `Recruitment_Registry_${new Date().toISOString().slice(0,10)}.csv`)
    link.click()
    toast.success('Registry data exported')
  }

  return (
    <>
    <div className="record-page-shell no-print">
      <PageHeader 
        title="Talent Acquisition" 
        subtitle="Industrial-grade recruitment monitoring, active sourcing mandates, and strategic headcount planning."
        icon={<Briefcase size={24} className="text-indigo-600" />}
        actions={<div className="flex gap-3">
          <button className="btn-secondary h-[42px]" onClick={() => setPrintPreview(true)}>
            <Printer size={14} /> Print Preview
          </button>
          <ExportButton onClick={handleExport} />
          {canDeleteMulti && selectedIds.length > 0 && (
            <button className="btn-secondary text-rose-600 border-rose-100 bg-rose-50 hover:bg-rose-600 hover:text-white h-[42px]" onClick={handleBulkDelete}>
              <Trash2 size={14} /> Batch Purge ({selectedIds.length})
            </button>
          )}
          {canWrite && <button className="btn-primary h-[42px]" onClick={() => { setForm(createBlankMandate()); setEditing(null); setModal(true) }}><Plus size={14} /> Log Mandate</button>}
        </div>} 
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-end">
          <CalendarPicker
            mode="month"
            label="Talent Month"
            value={monthFilter}
            onChange={v => { setMonthFilter(v); setRecordFilterIds(null) }}
            placeholder="Select month"
          />
          <ExcelFilter
            label="Status"
            options={filteredStatuses}
            value={statusFilter}
            onChange={v => { setStatusFilter(v); setRecordFilterIds(null) }}
            placeholder="All Status"
            multiple={false}
          />
          <div className="w-full">
            <ExcelFilter
              label="Mandate"
              options={filteredMandateOptions}
              value={recordFilterIds}
              onChange={setRecordFilterIds}
              placeholder="Search Mandates"
            />
          </div>
          <button onClick={() => { setStatusFilter(''); setMonthFilter(''); setRecordFilterIds(null) }} className="btn-secondary px-6 h-[42px]"><RotateCcw size={14} /> Reset Filters</button>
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
                      <input type="checkbox" className="accent-indigo-600 w-4 h-4 rounded cursor-pointer" onChange={e => setSelectedIds(e.target.checked ? pagedRecruitment.map(i => i.id) : [])} checked={pagedRecruitment.length > 0 && pagedRecruitment.every(item => selectedIds.includes(item.id))} />
                    </th>
                  )}
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Mandate Profile</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Functional Context</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider text-center">Headcount</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Approval Date</th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filtered.length === 0 ? (
                  <tr><td colSpan={canDeleteMulti ? 7 : 6}><Empty /></td></tr>
                ) : pagedRecruitment.map(item => (
                      <tr key={item.id} data-record-id={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    {canDeleteMulti && (
                      <td className="px-6 py-4">
                        <input type="checkbox" className="accent-indigo-600 w-4 h-4 rounded cursor-pointer" checked={selectedIds.includes(item.id)} onChange={() => setSelectedIds(p => p.includes(item.id) ? p.filter(i => i !== item.id) : [...p, item.id])} />
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                          <UserPlus size={14} />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{item.title || 'Untitled Mandate'}</span>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{String(item.positionType || '').replace('_', ' ')}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-tight">
                          <Building2 size={12} className="text-indigo-500" /> {item.department || 'Unassigned Unit'}
                        </div>
                        <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">
                          {item.startDate || '-'} to {item.endDate || '-'}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-800">
                        <Users size={12} /> {item.openings || 0}
                      </div>
                    </td>
                    <td className="px-6 py-4"><Badge status={item.status} /></td>
                    <td className="px-6 py-4">
                      <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400">
                        {displayDate(item.approvalDate || item.approvedAt || item.declinedAt || item.closedAt || item.autoClosedAt)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setViewRecord(item)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="View Mandate"><Eye size={14} /></button>
                        <button onClick={() => setPrintRecord(item)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="Print Preview"><Printer size={14} /></button>
                        {item.status === 'CLOSED' ? (
                          <>
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-gray-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-gray-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400">
                              <LockKeyhole size={13} /> Locked
                            </span>
                            {canDeleteSingle && <button onClick={() => handleDeleteRecord(item)} className="btn-secondary py-1.5 px-3 text-[10px] font-black text-rose-600 border-rose-100 bg-rose-50 hover:bg-rose-600 hover:text-white uppercase tracking-widest" title="Delete Record"><Trash2 size={14} /></button>}
                          </>
                        ) : (
                          <>
                            <button onClick={() => { setForm(normalizeMandate(item)); setEditing(item.id); setModal(true) }} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="Correct Mandate"><Edit3 size={14} /></button>
                            {canDeleteSingle && <button onClick={() => handleDeleteRecord(item)} className="btn-secondary py-1.5 px-3 text-[10px] font-black text-rose-600 border-rose-100 bg-rose-50 hover:bg-rose-600 hover:text-white uppercase tracking-widest" title="Delete Record"><Trash2 size={14} /></button>}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={recruitmentPagination.page}
            totalRecords={recruitmentPagination.totalRecords}
            pageSize={recruitmentPagination.pageSize}
            onPageChange={recruitmentPagination.setPage}
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Revise Mandate Protocol' : 'Log Strategic Career Opportunity'} size="xl">
        <div className="space-y-6 py-6">
          {isMandateLockedForEdit && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[10px] font-black uppercase tracking-widest text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
              Submitted mandate data is locked. Use approval, reject, or close actions below.
            </div>
          )}
          <FormRow cols={2}>
            <div>
              <label className="label uppercase tracking-widest">Mandate Title *</label>
              <div className="relative">
                <Briefcase size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="text" className={`input-field pl-9 font-black uppercase tracking-tight ${isMandateLockedForEdit ? 'cursor-not-allowed bg-gray-50 text-gray-500 dark:bg-gray-900 dark:text-gray-400' : ''}`} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. OPERATIONS ANALYST" readOnly={isMandateLockedForEdit} />
              </div>
            </div>
            {isMandateLockedForEdit ? (
              <div>
                <label className="label uppercase tracking-widest">Functional Unit *</label>
                <div className="input-field flex items-center font-black uppercase tracking-tight text-gray-500 dark:text-gray-400">{form.department || '-'}</div>
              </div>
            ) : (
              <SearchableSelect
                label="Functional Unit *"
                options={departments.map(d => ({ label: d.name, value: d.name }))}
                value={form.department}
                onChange={val => setForm({ ...form, department: val })}
                placeholder="Search units..."
                openOnFocus={false}
              />
            )}
          </FormRow>
          <FormRow cols={2}>
            {isMandateLockedForEdit ? (
              <div>
                <label className="label uppercase tracking-widest">Engagement Classification *</label>
                <div className="input-field flex items-center font-black uppercase tracking-tight text-gray-500 dark:text-gray-400">{String(form.positionType || '-').replace('_', ' ')}</div>
              </div>
            ) : (
              <SearchableSelect
                label="Engagement Classification *"
                options={[{ label: 'PERMANENT (FULL TIME)', value: 'FULL_TIME' }, { label: 'ASSOCIATE (PART TIME)', value: 'PART_TIME' }, { label: 'PROJECT (CONTRACT)', value: 'CONTRACT' }, { label: 'APPRENTICE (INTERN)', value: 'INTERN' }]}
                value={form.positionType}
                onChange={v => setForm({ ...form, positionType: v })}
                openOnFocus={false}
              />
            )}
            <div>
              <label className="label uppercase tracking-widest">Target Headcount *</label>
              <div className="relative">
                <Users size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="number" className={`input-field pl-9 font-black ${isMandateLockedForEdit ? 'cursor-not-allowed bg-gray-50 text-gray-500 dark:bg-gray-900 dark:text-gray-400' : ''}`} value={form.openings} onChange={e => setForm({ ...form, openings: e.target.value })} readOnly={isMandateLockedForEdit} />
              </div>
            </div>
          </FormRow>
          <FormRow cols={2}>
            {isMandateLockedForEdit ? (
              <>
                <div>
                  <label className="label uppercase tracking-widest">Start Date</label>
                  <input className="input-field cursor-not-allowed bg-gray-50 font-black text-gray-500 dark:bg-gray-900 dark:text-gray-400" value={form.startDate || '-'} readOnly />
                </div>
                <div>
                  <label className="label uppercase tracking-widest">Last Date *</label>
                  <input className="input-field cursor-not-allowed bg-gray-50 font-black text-gray-500 dark:bg-gray-900 dark:text-gray-400" value={form.endDate || '-'} readOnly />
                </div>
              </>
            ) : (
              <>
                <CalendarPicker
                  label="Start Date"
                  value={form.startDate || toDateInputValue()}
                  onChange={val => setForm({ ...form, startDate: val || toDateInputValue() })}
                />
                <CalendarPicker
                  label="Last Date *"
                  value={form.endDate}
                  onChange={val => setForm({ ...form, endDate: val })}
                />
              </>
            )}
          </FormRow>
          <div>
            <label className="label uppercase tracking-widest">Mandate Scope & Technical Requirements *</label>
            <div className="relative">
              <FileText size={14} className="absolute left-3 top-4 text-gray-400" />
              <textarea className={`input-field pl-9 h-32 font-bold ${isMandateLockedForEdit ? 'cursor-not-allowed bg-gray-50 text-gray-500 dark:bg-gray-900 dark:text-gray-400' : ''}`} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Enter comprehensive job scope, technical mandates, and professional requirements..." readOnly={isMandateLockedForEdit} />
            </div>
          </div>
          <div className="flex flex-col gap-3 pt-6 border-t dark:border-gray-800 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap gap-2">
              {editing && form.status !== 'CLOSED' && canExecute && (
                <>
                  {form.status !== 'APPROVED' && (
                    <button
                      className="btn-secondary text-emerald-600 border-emerald-100 bg-emerald-50 hover:bg-emerald-600 hover:text-white"
                      onClick={() => updateMandateStatus({ ...form, id: editing }, 'APPROVED')}
                    >
                      <CheckCircle size={14} /> Approve
                    </button>
                  )}
                  {form.status !== 'DECLINED' && (
                    <button
                      className="btn-secondary text-rose-600 border-rose-100 bg-rose-50 hover:bg-rose-600 hover:text-white"
                      onClick={() => updateMandateStatus({ ...form, id: editing }, 'DECLINED')}
                    >
                      <XCircle size={14} /> Reject
                    </button>
                  )}
                  <button
                    className="btn-secondary text-gray-600 border-gray-200 bg-gray-50 hover:bg-gray-700 hover:text-white"
                    onClick={() => updateMandateStatus({ ...form, id: editing }, 'CLOSED')}
                  >
                    <LockKeyhole size={14} /> Close & Lock
                  </button>
                </>
              )}
            </div>
            <div className="flex justify-end gap-3">
              <button className="btn-secondary" onClick={() => setModal(false)}>Cancel Mandate</button>
              {!editing && <button className="btn-primary px-12" onClick={save}>Publish Mandate</button>}
            </div>
          </div>
        </div>
      </Modal>

      <Modal open={!!viewRecord} onClose={() => setViewRecord(null)} title="Talent Acquisition View" size="xl">
        {viewRecord && (
          <div className="space-y-6 py-4">
            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-4">
              <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
                <p className="label">Mandate Title</p>
                <p className="text-sm font-black text-gray-900 dark:text-white uppercase">{viewRecord.title || '-'}</p>
              </div>
              <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
                <p className="label">Department</p>
                <p className="text-sm font-black text-gray-900 dark:text-white uppercase">{viewRecord.department || '-'}</p>
              </div>
              <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
                <p className="label">Headcount</p>
                <p className="text-sm font-black text-gray-900 dark:text-white">{viewRecord.openings || 0}</p>
              </div>
              <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
                <p className="label">Status</p>
                <Badge status={viewRecord.status} />
              </div>
              <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
                <p className="label">Start Date</p>
                <p className="text-sm font-black text-gray-900 dark:text-white">{viewRecord.startDate || '-'}</p>
              </div>
              <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
                <p className="label">Last Date</p>
                <p className="text-sm font-black text-gray-900 dark:text-white">{viewRecord.endDate || '-'}</p>
              </div>
              <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
                <p className="label">Approval Date</p>
                <p className="text-sm font-black text-gray-900 dark:text-white">{displayDate(viewRecord.approvalDate || viewRecord.approvedAt || viewRecord.declinedAt || viewRecord.closedAt || viewRecord.autoClosedAt)}</p>
              </div>
            </div>

            <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
              <p className="label">Engagement Classification</p>
              <p className="text-sm font-black text-gray-900 dark:text-white uppercase">{String(viewRecord.positionType || '-').replace('_', ' ')}</p>
            </div>

            <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
              <p className="label">Mandate Scope & Technical Requirements</p>
              <p className="whitespace-pre-wrap text-sm font-semibold leading-7 text-gray-800 dark:text-gray-100">{viewRecord.description || viewRecord.requirements || '-'}</p>
            </div>

            <div className="flex justify-end border-t pt-5 dark:border-gray-800">
              <button className="btn-secondary px-10" onClick={() => setViewRecord(null)}>Close View</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={printPreview} onClose={() => setPrintPreview(false)} title="Talent Acquisition Print Preview" size="2xl">
        <div className="space-y-6 py-4">
          <div className="max-h-[68vh] overflow-auto rounded-lg border border-gray-200 bg-gray-100 p-4 dark:border-gray-700 dark:bg-gray-900">
            <HRRegisterPrintTemplate
              title="Talent Acquisition Register"
              subtitle="Recruitment mandates, sourcing status, headcount, and closure summary"
              documentCode="HR-TALENT-ACQUISITION"
              records={filtered}
              columns={recruitmentPrintColumns}
              summary={recruitmentPrintSummary}
            />
          </div>
          <div className="flex justify-end gap-3 border-t pt-5 dark:border-gray-800">
            <button className="btn-secondary" onClick={() => setPrintPreview(false)}>Close Preview</button>
            <button className="btn-primary px-10" onClick={() => window.print()}><Printer size={14} /> Print</button>
          </div>
        </div>
      </Modal>
      <Modal open={!!printRecord} onClose={() => setPrintRecord(null)} title="Talent Acquisition Record Print Preview" size="2xl">
        {printRecord && (
          <div className="space-y-6 py-4">
            <div className="max-h-[68vh] overflow-auto rounded-lg border border-gray-200 bg-gray-100 p-4 dark:border-gray-700 dark:bg-gray-900">
              <HRRegisterPrintTemplate
                title="Talent Acquisition Register"
                subtitle="Single mandate print preview"
                documentCode="HR-TALENT-ACQUISITION"
                records={[printRecord]}
                columns={recruitmentPrintColumns}
                summary={[
                  { label: 'Mandate', value: printRecord.title || '-' },
                  { label: 'Department', value: printRecord.department || '-' },
                  { label: 'Status', value: printRecord.status || '-' },
                ]}
              />
            </div>
            <div className="flex justify-end gap-3 border-t pt-5 dark:border-gray-800">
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
          title="Talent Acquisition Register"
          subtitle="Recruitment mandates, sourcing status, headcount, and closure summary"
          documentCode="HR-TALENT-ACQUISITION"
          records={filtered}
          columns={recruitmentPrintColumns}
          summary={recruitmentPrintSummary}
        />
      </div>
    )}
    {printRecord && (
      <div className="print-only">
        <HRRegisterPrintTemplate
          title="Talent Acquisition Register"
          subtitle="Single mandate print preview"
          documentCode="HR-TALENT-ACQUISITION"
          records={[printRecord]}
          columns={recruitmentPrintColumns}
          summary={[
            { label: 'Mandate', value: printRecord.title || '-' },
            { label: 'Department', value: printRecord.department || '-' },
            { label: 'Status', value: printRecord.status || '-' },
          ]}
        />
      </div>
    )}
    </>
  )
}
