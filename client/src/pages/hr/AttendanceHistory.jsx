import { useEffect, useState, useMemo } from 'react'
import { Activity, Edit3, LogIn, LogOut, Printer, RotateCcw, Search, Timer, Trash2, User } from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import {
  Badge, CalendarPicker, Empty, ExcelFilter, ExportButton, ImportButton,
  FormRow, Modal, PageHeader, SearchableSelect, Spinner, RecordPagination, useRecordPagination
} from '../../components/ui'
import { exportToCSV, parseCSV } from '../../utils/exportUtils'
import {
  ATTENDANCE_STATUSES,
  attendanceExportHeaders,
  buildAttendanceImportPayload,
  formatDisplayTime,
  toLocalDateInputValue,
  validateAttendanceTimeEntry
} from '../../utils/attendanceUtils'
import { usePermissions } from '../../hooks/usePermissions'

const dateKey = (value) => {
  if (!value) return ''
  if (value instanceof Date) return toLocalDateInputValue(value)
  const text = String(value).trim()
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/)
  if (match) return match[1]
  const parsed = new Date(text)
  return Number.isNaN(parsed.getTime()) ? '' : toLocalDateInputValue(parsed)
}

const toDateTimeLocalValue = (value) => {
  if (!value) return ''
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return value
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

const buildDateKeys = (from, to) => {
  const start = new Date(`${from}T00:00:00`)
  const end = new Date(`${to || from}T00:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return []
  const keys = []
  const cursor = new Date(start)
  while (cursor <= end) {
    keys.push(toLocalDateInputValue(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return keys
}

export default function AttendanceHistory() {
  const { canWrite, canDeleteSingle, canDeleteMulti } = usePermissions('hr_attendance')
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [selectedIds, setSelectedIds] = useState([])
  const [personnelFilterIds, setPersonnelFilterIds] = useState(null)
  const [modModal, setModModal] = useState(false)
  const [modData, setModData] = useState({ id: '', employeeId: '', date: '', checkIn: '', checkOut: '', status: '', modifyReason: '', isNew: false })
  const [deleteModal, setDeleteModal] = useState({ open: false, ids: [] })
  const [deleteReason, setDeleteReason] = useState('')
  const [filters, setFilters] = useState({
    from: toLocalDateInputValue(new Date()),
    to: toLocalDateInputValue(new Date()),
    departments: null,
    statuses: null
  })

  const load = async () => {
    setLoading(true)
    try {
      const [empRes, depRes, attRes] = await Promise.all([
        api.get('/employees?minimal=true'),
        api.get('/departments'),
        api.get('/attendance', { params: { from: filters.from, to: filters.to, activeOnly: true } })
      ])
      setEmployees(empRes.data.data)
      setDepartments(depRes.data.data)
      setRecords(attRes.data.data)
      setSelectedIds([])
      setPersonnelFilterIds(null)
    } catch (e) {
      toast.error('Failed to load attendance history')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [filters.from, filters.to])

  const rosterRecords = useMemo(() => {
    const activeEmployees = employees.filter(emp => emp.isActive)
    const dates = buildDateKeys(filters.from, filters.to)
    const actualKeys = new Set(records.map(record => `${record.employeeId}|${dateKey(record.date)}`))
    const virtualAbsents = []

    dates.forEach(day => {
      activeEmployees.forEach(emp => {
        const key = `${emp.id}|${day}`
        if (actualKeys.has(key)) return
        virtualAbsents.push({
          id: `virtual-${emp.id}-${day}`,
          employeeId: emp.id,
          employee: emp,
          date: day,
          status: 'ABSENT',
          checkIn: null,
          checkOut: null,
          hoursWorked: 0,
          isVirtual: true
        })
      })
    })

    const merged = new Map()
    records.forEach(record => {
      const key = `${record.employeeId}|${dateKey(record.date)}`
      if (record.employeeId && dateKey(record.date)) merged.set(key, record)
    })
    virtualAbsents.forEach(record => {
      const key = `${record.employeeId}|${dateKey(record.date)}`
      if (!merged.has(key)) merged.set(key, record)
    })

    return Array.from(merged.values()).sort((a, b) => dateKey(b.date).localeCompare(dateKey(a.date)))
  }, [employees, records, filters.from, filters.to])

  const matchesDepartmentFilter = (record, selectedDepartments = filters.departments) => (
    selectedDepartments === null || selectedDepartments.includes(record.employee?.department)
  )

  const matchesStatusFilter = (record, selectedStatuses = filters.statuses) => (
    selectedStatuses === null || selectedStatuses.includes(record.status)
  )

  const matchesPersonnelFilter = (record, selectedPersonnelIds = personnelFilterIds) => (
    selectedPersonnelIds === null || selectedPersonnelIds.includes(record.employeeId)
  )

  const filteredDepartments = useMemo(() => {
    const base = rosterRecords.filter(record => matchesStatusFilter(record) && matchesPersonnelFilter(record))
    const visibleDepts = new Set(base.map(r => r.employee?.department).filter(Boolean))
    const orderedOptions = departments
      .filter(d => visibleDepts.has(d.name))
      .map(d => ({ label: d.name, value: d.name }))
    const departmentNames = new Set(orderedOptions.map(option => option.value))
    base.forEach(record => {
      const name = record.employee?.department
      if (name && !departmentNames.has(name)) {
        orderedOptions.push({ label: name, value: name })
        departmentNames.add(name)
      }
    })
    return orderedOptions
  }, [departments, rosterRecords, filters.statuses, personnelFilterIds])

  const filteredStatuses = useMemo(() => {
    const base = rosterRecords.filter(record => matchesDepartmentFilter(record) && matchesPersonnelFilter(record))
    const visibleStatuses = new Set(base.map(r => r.status).filter(Boolean))
    return ATTENDANCE_STATUSES.map(s => ({ label: s, value: s })).filter(s => visibleStatuses.has(s.value))
  }, [rosterRecords, filters.departments, personnelFilterIds])

  const filteredPersonnelOptions = useMemo(() => {
    const base = rosterRecords.filter(record => matchesDepartmentFilter(record) && matchesStatusFilter(record))
    const seen = new Set()
    const options = []
    base.forEach(record => {
      if (!record.employeeId || seen.has(record.employeeId)) return
      seen.add(record.employeeId)
      options.push({
        label: `${record.employee?.employeeCode || ''} - ${record.employee?.name || 'Unknown'}`,
        value: record.employeeId,
        subLabel: record.employee?.department || ''
      })
    })
    return options
  }, [rosterRecords, filters.departments, filters.statuses])

  const visibleRecords = useMemo(() => {
    return rosterRecords.filter(record => (
      matchesDepartmentFilter(record) &&
      matchesStatusFilter(record) &&
      matchesPersonnelFilter(record)
    ))
  }, [rosterRecords, filters.departments, filters.statuses, personnelFilterIds])

  const attendanceHistoryPagination = useRecordPagination(visibleRecords, {
    resetKey: JSON.stringify({ filters, personnelFilterIds })
  })
  const pagedAttendanceRecords = attendanceHistoryPagination.pageRecords

  const handleExport = () => {
    if (!visibleRecords.length) return toast.error('No attendance data to export')
    exportToCSV(visibleRecords, `Attendance_History_${filters.from}_to_${filters.to}`, attendanceExportHeaders)
    toast.success('Attendance history exported')
  }

  const handleImportAttendance = async (file) => {
    if (!file || importing) return
    if (!file.name.toLowerCase().endsWith('.csv')) return toast.error('Please upload CSV file')
    setImporting(true)
    try {
      const rows = await parseCSV(file)
      const payload = buildAttendanceImportPayload(rows, employees)
      if (!payload.length) throw new Error('No attendance rows found in CSV')
      const tid = toast.loading('Importing attendance records...')
      try {
        const res = await api.post('/attendance/bulk', payload)
        toast.success(res.data?.message || `Imported ${payload.length} attendance records`, { id: tid })
        load()
      } catch (e) {
        toast.error(e.response?.data?.message || 'Attendance import failed', { id: tid })
      }
    } catch (e) {
      toast.error(e.message || 'CSV file could not be imported')
    } finally {
      setImporting(false)
    }
  }

  const openModify = (record) => {
    setModData({
      id: record.isVirtual ? '' : record.id,
      employeeId: record.employeeId || '',
      date: dateKey(record.date) || filters.from,
      status: record.isVirtual ? 'PRESENT' : (record.status || 'PRESENT'),
      checkIn: toDateTimeLocalValue(record.checkIn),
      checkOut: toDateTimeLocalValue(record.checkOut),
      modifyReason: '',
      isNew: !!record.isVirtual
    })
    setModModal(true)
  }

  const saveModify = async () => {
    if (!modData.modifyReason.trim()) return toast.error('Reason for modification is required')
    const checkIn = modData.status === 'ABSENT' ? '' : modData.checkIn
    const checkOut = modData.status === 'ABSENT' ? '' : modData.checkOut
    const timeError = validateAttendanceTimeEntry({
      date: modData.date,
      checkIn,
      checkOut
    })
    if (timeError) return toast.error(timeError)
    if (modData.isNew && !modData.employeeId) return toast.error('Employee is required')
    const tid = toast.loading(modData.isNew ? 'Creating attendance record...' : 'Updating attendance record...')
    try {
      if (modData.isNew) {
        await api.post('/attendance', {
          employeeId: modData.employeeId,
          date: modData.date,
          status: modData.status,
          checkIn,
          checkOut,
          modifyReason: modData.modifyReason.trim()
        })
      } else {
        await api.put(`/attendance/${modData.id}`, { ...modData, checkIn, checkOut, modifyReason: modData.modifyReason.trim() })
      }
      toast.success(modData.isNew ? 'Attendance record created with reason' : 'Attendance record updated with reason', { id: tid })
      setModModal(false)
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to update record', { id: tid })
    }
  }

  const requestDelete = (ids) => {
    const realIds = ids.filter(id => !String(id).startsWith('virtual-'))
    if (!realIds.length) return toast.error('Only actual records can be deleted')
    setDeleteModal({ open: true, ids: realIds })
    setDeleteReason('')
  }

  const executeDelete = async () => {
    const ids = deleteModal.ids.filter(Boolean)
    if (!ids.length) return toast.error('Please select record(s) to delete')
    if (!deleteReason.trim()) return toast.error('Delete reason is required')
    const tid = toast.loading('Deleting attendance record...')
    try {
      if (ids.length === 1) {
        await api.delete(`/attendance/${ids[0]}`, { data: { reason: deleteReason.trim() } })
      } else {
        await api.post('/attendance/delete-bulk', { ids, reason: deleteReason.trim() })
      }
      toast.success('Attendance deleted and reason saved', { id: tid })
      setDeleteModal({ open: false, ids: [] })
      setSelectedIds([])
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Attendance delete failed', { id: tid })
    }
  }

  const toggleSelectAll = (checked) => {
    setSelectedIds(checked ? pagedAttendanceRecords.filter(record => !record.isVirtual).map(record => record.id) : [])
  }

  const resetFilters = () => {
    setFilters({
      from: toLocalDateInputValue(new Date()),
      to: toLocalDateInputValue(new Date()),
      departments: null,
      statuses: null
    })
    setPersonnelFilterIds(null)
    setSelectedIds([])
  }

  return (
    <div className="record-page-shell">
      <PageHeader
        title="Attendance History"
        subtitle="Review date-range attendance records, import data, export reports, and remove incorrect entries with reason."
        icon={<Activity size={24} className="text-indigo-600" />}
        actions={<div className="flex gap-3">
          {canDeleteMulti && selectedIds.length > 0 && (
            <button className="btn-secondary text-rose-600 border-rose-200 bg-rose-50 hover:bg-rose-600 hover:text-white" onClick={() => requestDelete(selectedIds)}>
              <Trash2 size={14} /> Delete Selected ({selectedIds.length})
            </button>
          )}
          {canWrite && <ImportButton onFileSelect={handleImportAttendance} accept=".csv" label="Import CSV" loading={importing} />}
          <ExportButton onClick={handleExport} />
        </div>}
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-end">
          <CalendarPicker label="From Date" value={filters.from} onChange={v => setFilters(p => ({ ...p, from: v }))} />
          <CalendarPicker label="To Date" value={filters.to} onChange={v => setFilters(p => ({ ...p, to: v }))} />
          <ExcelFilter
            label="Department"
            options={filteredDepartments}
            value={filters.departments}
            onChange={v => { setFilters(p => ({ ...p, departments: v })); setPersonnelFilterIds(null); setSelectedIds([]) }}
            placeholder="All Departments"
          />
          <ExcelFilter
            label="Status"
            options={filteredStatuses}
            value={filters.statuses}
            onChange={v => { setFilters(p => ({ ...p, statuses: v })); setPersonnelFilterIds(null); setSelectedIds([]) }}
            placeholder="All Status"
          />
          <div className="w-full">
            <ExcelFilter
              label="Personnel"
              options={filteredPersonnelOptions}
              value={personnelFilterIds}
              onChange={v => { setPersonnelFilterIds(v); setSelectedIds([]) }}
              placeholder="All Personnel"
            />
          </div>
          <button className="btn-secondary w-full h-[42px]" onClick={resetFilters}><RotateCcw size={14} /> Reset Filters</button>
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
                      <input type="checkbox" className="accent-indigo-600 w-4 h-4" checked={pagedAttendanceRecords.some(record => !record.isVirtual) && pagedAttendanceRecords.filter(record => !record.isVirtual).every(record => selectedIds.includes(record.id))} onChange={e => toggleSelectAll(e.target.checked)} />
                    </th>
                  )}
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Personnel Details</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Check In</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Check Out</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider text-center">Duration</th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {visibleRecords.length === 0 ? (
                  <tr><td colSpan={canDeleteMulti ? 8 : 7}><Empty /></td></tr>
                ) : pagedAttendanceRecords.map(record => (
                      <tr key={record.id} data-record-id={record.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    {canDeleteMulti && (
                      <td className="px-6 py-4">
                        <input type="checkbox" className="accent-indigo-600 w-4 h-4 disabled:cursor-not-allowed disabled:opacity-30" disabled={record.isVirtual} checked={!record.isVirtual && selectedIds.includes(record.id)} onChange={() => !record.isVirtual && setSelectedIds(p => p.includes(record.id) ? p.filter(x => x !== record.id) : [...p, record.id])} />
                      </td>
                    )}
                    <td className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase">{record.date?.slice(0, 10)}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400"><User size={14} /></div>
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{record.employee?.name || 'Unknown Personnel'}</span>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{record.employee?.employeeCode || '-'} - {record.employee?.department || 'Unassigned Unit'}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <Badge status={record.status} />
                      {record.isVirtual && <span className="ml-2 text-[8px] font-bold text-rose-400 uppercase tracking-widest">(AUTO)</span>}
                    </td>
                    <td className="px-6 py-4"><span className="flex items-center gap-2 text-xs font-bold text-emerald-600"><LogIn size={12} /> {formatDisplayTime(record.checkIn)}</span></td>
                    <td className="px-6 py-4"><span className="flex items-center gap-2 text-xs font-bold text-rose-600"><LogOut size={12} /> {formatDisplayTime(record.checkOut)}</span></td>
                    <td className="px-6 py-4 text-center">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-800">
                        <Timer size={12} /> {record.hoursWorked ? `${record.hoursWorked.toFixed(1)}h` : '--'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        {canWrite && <button onClick={() => openModify(record)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest text-indigo-600" title={record.isVirtual ? 'Create Attendance Entry' : 'Correct Entry'}><Edit3 size={14} /></button>}
                        {canDeleteSingle && !record.isVirtual && <button onClick={() => requestDelete([record.id])} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest text-rose-600" title="Delete Record"><Trash2 size={14} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={attendanceHistoryPagination.page}
            totalRecords={attendanceHistoryPagination.totalRecords}
            pageSize={attendanceHistoryPagination.pageSize}
            onPageChange={attendanceHistoryPagination.setPage}
          />
        </div>
      )}

      <Modal open={modModal} onClose={() => setModModal(false)} title="Correct Attendance History Entry" size="xl">
        <div className="space-y-6 py-6">
          <SearchableSelect
            label="Corrected Status"
            options={ATTENDANCE_STATUSES.map(status => ({ label: status, value: status }))}
            value={modData.status}
            onChange={value => setModData(previous => ({ ...previous, status: value }))}
          />
          <FormRow cols={2}>
            <div>
              <label className="label uppercase tracking-widest mb-1.5 block">Actual Entry Time</label>
              <input
                type="datetime-local"
                className="input-field font-black disabled:bg-gray-50 disabled:text-gray-400"
                value={modData.status === 'ABSENT' ? '' : modData.checkIn}
                onChange={event => setModData(previous => ({ ...previous, checkIn: event.target.value }))}
                disabled={modData.status === 'ABSENT'}
              />
            </div>
            <div>
              <label className="label uppercase tracking-widest mb-1.5 block">Actual Exit Time</label>
              <input
                type="datetime-local"
                className="input-field font-black disabled:bg-gray-50 disabled:text-gray-400"
                value={modData.status === 'ABSENT' ? '' : modData.checkOut}
                onChange={event => setModData(previous => ({ ...previous, checkOut: event.target.value }))}
                disabled={modData.status === 'ABSENT'}
              />
            </div>
          </FormRow>
          <div>
            <label className="label">Modification Reason *</label>
            <textarea
              className="input-field font-medium"
              rows={4}
              value={modData.modifyReason}
              onChange={event => setModData(previous => ({ ...previous, modifyReason: event.target.value }))}
              placeholder="Why is this attendance record being corrected?"
            />
          </div>
          <div className="flex justify-end gap-3 pt-6 border-t dark:border-gray-800">
            <button className="btn-secondary" onClick={() => setModModal(false)}>Cancel</button>
            <button className="btn-primary px-10" onClick={saveModify}>Save Correction</button>
          </div>
        </div>
      </Modal>

      <Modal open={deleteModal.open} onClose={() => setDeleteModal({ open: false, ids: [] })} title="Delete Attendance Reason" size="lg">
        <div className="space-y-5 py-4">
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-900/20 dark:text-rose-300">
            {deleteModal.ids.length} attendance record(s) will be deleted. Reason will be saved for admin audit.
          </div>
          <div>
            <label className="label">Delete Reason *</label>
            <textarea className="input-field font-medium" rows={4} value={deleteReason} onChange={e => setDeleteReason(e.target.value)} placeholder="Why is this attendance record being deleted?" />
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t dark:border-gray-800">
            <button className="btn-secondary" onClick={() => setDeleteModal({ open: false, ids: [] })}>Cancel</button>
            <button className="btn-primary bg-rose-600 hover:bg-rose-700 px-8" onClick={executeDelete}><Trash2 size={14} /> Delete</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
