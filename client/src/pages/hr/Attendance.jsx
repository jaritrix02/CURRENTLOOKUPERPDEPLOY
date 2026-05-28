import { useEffect, useState, useMemo, useRef } from 'react'
import {
  Activity, CheckCircle2, XCircle, Clock, Users, Plus, RotateCcw, User,
  LogIn, LogOut, Timer, Trash2, Users2, Cpu, Wifi, Power, Save
} from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { socket } from '../../services/socket'
import {
  Modal, Badge, PageHeader, Spinner, Empty, FormRow,
  SearchableSelect, ExcelFilter, ExportButton, ImportButton, RecordPagination, useRecordPagination
} from '../../components/ui'
import { exportToCSV, parseCSV } from '../../utils/exportUtils'
import {
  ATTENDANCE_STATUSES,
  attendanceExportHeaders,
  buildAttendanceImportPayload,
  combineDateTime,
  formatDisplayTime,
  toLocalDateInputValue,
  toTimeInputValue,
  validateAttendanceTimeEntry
} from '../../utils/attendanceUtils'
import { usePermissions } from '../../hooks/usePermissions'

export default function Attendance() {
  const { canWrite, canDeleteSingle, canDeleteMulti } = usePermissions('hr_attendance')
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(false)
  const [summary, setSummary] = useState(null)
  const [now, setNow] = useState(new Date())
  const [importing, setImporting] = useState(false)
  const [devices, setDevices] = useState([])
  const [rawLogs, setRawLogs] = useState([])
  const [deviceModal, setDeviceModal] = useState(false)
  const [syncingDevices, setSyncingDevices] = useState(false)
  const [savingDevice, setSavingDevice] = useState(false)
  const blankDevice = { id: '', name: '', serialNumber: '', deviceType: 'API_PUSH', ipAddress: '', port: '', location: '', isActive: true }
  const [deviceForm, setDeviceForm] = useState(blankDevice)
  const loadSeqRef = useRef(0)
  const lastLoadAtRef = useRef(0)

  const today = toLocalDateInputValue(now)
  const currentTime = toTimeInputValue(now)
  const currentTimeWithSeconds = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map(value => String(value).padStart(2, '0'))
    .join(':')

  const [filters, setFilters] = useState({
    departments: null,
    statuses: null
  })

  const [markModal, setMarkModal] = useState(false)
  const [markData, setMarkData] = useState({ employeeIds: [], date: today, checkIn: currentTime, checkOut: '', status: 'AUTO', modifyReason: '' })
  const [selectedIds, setSelectedIds] = useState([])
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [deleteModal, setDeleteModal] = useState({ open: false, ids: [] })
  const [deleteReason, setDeleteReason] = useState('')

  const hasExistingRecords = useMemo(() => {
    if (!markData.employeeIds.length) return false
    return markData.employeeIds.some(empId => records.some(r => r.employeeId === empId))
  }, [markData.employeeIds, records])

  const loadDeviceSummary = async () => {
    try {
      const devRes = await api.get('/biometric-attendance/devices')
      setDevices(devRes.data.data || [])
    } catch {
      setDevices([])
    }
  }

  const load = async ({ silent = false } = {}) => {
    const seq = loadSeqRef.current + 1
    loadSeqRef.current = seq
    if (!silent) setLoading(true)
    lastLoadAtRef.current = Date.now()
    try {
      const params = {
        from: today,
        to: today,
        activeOnly: true
      }
      const [empRes, depRes, attRes, sumRes] = await Promise.all([
        api.get('/employees?minimal=true'),
        api.get('/departments'),
        api.get('/attendance', { params }),
        api.get('/attendance/summary', { params: { date: today, activeOnly: true } })
      ])
      if (seq !== loadSeqRef.current) return
      setEmployees(empRes.data.data)
      setDepartments(depRes.data.data)
      setRecords(attRes.data.data)
      setSummary(sumRes.data.data)
      setSelectedIds([])
      setRecordFilterIds(null)
      loadDeviceSummary()
    } catch (e) {
      toast.error('Failed to load attendance data')
    } finally {
      if (seq === loadSeqRef.current) setLoading(false)
    }
  }

  useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(tick)
  }, [])

  useEffect(() => {
    load()
    const silentReload = () => load({ silent: true })
    socket.on('employee:updated', silentReload)
    socket.on('attendance:updated', silentReload)
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoadAtRef.current > 30000) load({ silent: true })
    }
    const refreshOnFocus = () => {
      if (Date.now() - lastLoadAtRef.current > 30000) load({ silent: true })
    }
    window.addEventListener('focus', refreshOnFocus)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      socket.off('employee:updated', silentReload)
      socket.off('attendance:updated', silentReload)
      window.removeEventListener('focus', refreshOnFocus)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [])

  // Merge logic to show ALL employees and their status for today
  const allPersonnelAttendance = useMemo(() => {
    const activeEmployees = employees.filter(e => e.isActive)
    const recordMap = new Map(records.map(r => [r.employeeId, r]))
    
    return activeEmployees.map(emp => {
      const record = recordMap.get(emp.id)
      if (record) return record
      
      // Return a virtual "ABSENT" record for employees with no log today
      return {
        id: `virtual-${emp.id}`,
        employeeId: emp.id,
        employee: emp,
        date: today,
        status: 'ABSENT',
        checkIn: null,
        checkOut: null,
        hoursWorked: 0,
        isVirtual: true
      }
    })
  }, [employees, records, today])

  const matchesDepartmentFilter = (record, selectedDepartments = filters.departments) => (
    selectedDepartments === null || selectedDepartments.includes(record.employee?.department)
  )

  const matchesStatusFilter = (record, selectedStatuses = filters.statuses) => (
    selectedStatuses === null || selectedStatuses.includes(record.status)
  )

  const matchesPersonnelFilter = (record, selectedRecordIds = recordFilterIds) => (
    selectedRecordIds === null || selectedRecordIds.includes(record.id)
  )

  const filteredDepartments = useMemo(() => {
    const base = allPersonnelAttendance.filter(record => matchesStatusFilter(record) && matchesPersonnelFilter(record))
    const visibleDepts = new Set(base.map(r => r.employee?.department).filter(Boolean))
    const orderedOptions = departments
      .filter(d => visibleDepts.has(d.name))
      .map(d => ({ label: d.name, value: d.name }))
    const departmentNames = new Set(orderedOptions.map(option => option.value))
    allPersonnelAttendance.forEach(record => {
      const name = record.employee?.department
      if (name && visibleDepts.has(name) && !departmentNames.has(name)) {
        orderedOptions.push({ label: name, value: name })
        departmentNames.add(name)
      }
    })
    return orderedOptions
  }, [departments, allPersonnelAttendance, filters.statuses, recordFilterIds])

  const filteredStatuses = useMemo(() => {
    const base = allPersonnelAttendance.filter(record => matchesDepartmentFilter(record) && matchesPersonnelFilter(record))
    const visibleStatuses = new Set(base.map(r => r.status).filter(Boolean))
    return ATTENDANCE_STATUSES.map(s => ({ label: s, value: s })).filter(s => visibleStatuses.has(s.value))
  }, [allPersonnelAttendance, filters.departments, recordFilterIds])

  const filteredPersonnelOptions = useMemo(() => {
    const base = allPersonnelAttendance.filter(record => matchesDepartmentFilter(record) && matchesStatusFilter(record))
    return base.map(record => ({
      label: `${record.employee?.employeeCode || ''} - ${record.employee?.name || 'Unknown'}`,
      value: record.id
    }))
  }, [allPersonnelAttendance, filters.departments, filters.statuses])

  const visibleRecords = useMemo(() => {
    return allPersonnelAttendance.filter(record => (
      matchesDepartmentFilter(record) &&
      matchesStatusFilter(record) &&
      matchesPersonnelFilter(record)
    ))
  }, [allPersonnelAttendance, filters.departments, filters.statuses, recordFilterIds])

  const attendancePagination = useRecordPagination(visibleRecords, {
    resetKey: JSON.stringify({ today, filters, recordFilterIds })
  })
  const pagedAttendanceRecords = attendancePagination.pageRecords
  const activeHeadcount = employees.filter(e => e.isActive).length
  const activeDevices = devices.filter(device => device.isActive)
  const readyDevices = activeDevices.filter(device => ['ONLINE', 'READY'].includes(device.lastStatus))

  const loadDevicePanel = async () => {
    try {
      const [devRes, logRes] = await Promise.all([
        api.get('/biometric-attendance/devices'),
        api.get('/biometric-attendance/raw-logs').catch(() => ({ data: { data: [] } }))
      ])
      setDevices(devRes.data.data || [])
      setRawLogs(logRes.data.data || [])
    } catch (e) {
      toast.error(e.response?.data?.message || 'Machine details could not be loaded')
    }
  }

  const openDevicePanel = () => {
    setDeviceForm(blankDevice)
    setDeviceModal(true)
    loadDevicePanel()
  }

  const editDevice = (device) => {
    setDeviceForm({
      id: device.id,
      name: device.name || '',
      serialNumber: device.serialNumber || '',
      deviceType: device.deviceType || 'GENERIC',
      ipAddress: device.ipAddress || '',
      port: device.port || '',
      location: device.location || '',
      isActive: device.isActive !== false
    })
  }

  const saveDevice = async () => {
    if (!deviceForm.name.trim()) return toast.error('Machine name required')
    if (!deviceForm.serialNumber.trim()) return toast.error('Machine serial number required')
    setSavingDevice(true)
    const payload = {
      ...deviceForm,
      serialNumber: deviceForm.serialNumber.trim().toUpperCase(),
      port: deviceForm.port ? Number(deviceForm.port) : null
    }
    const tid = toast.loading(deviceForm.id ? 'Updating attendance machine...' : 'Adding attendance machine...')
    try {
      if (deviceForm.id) {
        await api.put(`/biometric-attendance/devices/${deviceForm.id}`, payload)
      } else {
        await api.post('/biometric-attendance/devices', payload)
      }
      toast.success('Machine saved', { id: tid })
      setDeviceForm(blankDevice)
      loadDevicePanel()
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Machine save failed', { id: tid })
    } finally {
      setSavingDevice(false)
    }
  }

  const testDevice = async (deviceId) => {
    const tid = toast.loading('Checking machine connection...')
    try {
      const res = await api.post(`/biometric-attendance/devices/${deviceId}/test`)
      toast.success(res.data?.data?.connection?.message || 'Connection checked', { id: tid })
      loadDevicePanel()
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Machine connection failed', { id: tid })
    }
  }

  const deleteDevice = async (deviceId) => {
    const tid = toast.loading('Removing machine...')
    try {
      await api.delete(`/biometric-attendance/devices/${deviceId}`)
      toast.success('Machine removed', { id: tid })
      loadDevicePanel()
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Machine delete failed', { id: tid })
    }
  }

  const syncBiometricDevices = async () => {
    setSyncingDevices(true)
    const tid = toast.loading('Connecting active biometric machines...')
    try {
      const res = await api.post('/biometric-attendance/sync-active')
      toast.success(res.data?.message || 'Machine sync completed', { id: tid })
      loadDevicePanel()
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Machine sync failed', { id: tid })
    } finally {
      setSyncingDevices(false)
    }
  }

  const copyToken = async (token) => {
    try {
      await navigator.clipboard.writeText(token)
      toast.success('Device token copied')
    } catch {
      toast.error('Token copy failed')
    }
  }

  const openMarkModal = () => {
    const stamp = new Date()
    setMarkData({ employeeIds: [], date: toLocalDateInputValue(stamp), checkIn: toTimeInputValue(stamp), checkOut: '', status: 'AUTO', modifyReason: '' })
    setMarkModal(true)
  }

  const calculateAutoStatus = (inTime, outTime) => {
    if (!inTime) return 'ABSENT'
    if (!outTime) return 'PRESENT' // Still marked present even if they haven't checked out yet
    const [h1, m1] = inTime.split(':').map(Number)
    const [h2, m2] = outTime.split(':').map(Number)
    const start = h1 * 60 + m1
    const end = h2 * 60 + m2
    const diffHours = (end - start) / 60
    
    // Industrial standard thresholds
    if (diffHours >= 7.5) return 'PRESENT'
    if (diffHours >= 3.5) return 'HALF_DAY'
    if (diffHours > 0) return 'PRESENT' // Any work is better than absent
    return 'ABSENT'
  }

  const saveMark = async () => {
    const activeEmployeeIds = employees.filter(e => e.isActive).map(e => e.id)
    const effectiveEmployeeIds = markData.employeeIds === null ? activeEmployeeIds : markData.employeeIds

    if (!effectiveEmployeeIds || effectiveEmployeeIds.length === 0) return toast.error('Please select at least one employee')
    if (hasExistingRecords && !markData.modifyReason.trim()) return toast.error('Reason for modification is required for updating existing logs')
    
    const timeError = validateAttendanceTimeEntry({
      date: today,
      checkIn: markData.checkIn,
      checkOut: markData.checkOut,
      now
    })
    if (timeError && markData.status === 'AUTO') return toast.error(timeError)
    
    const calculatedStatus = markData.status === 'AUTO' 
      ? calculateAutoStatus(markData.checkIn, markData.checkOut)
      : markData.status

    const tid = toast.loading(`Saving attendance for ${effectiveEmployeeIds.length} personnel...`)
    try {
      const payload = effectiveEmployeeIds.map(empId => ({
        employeeId: empId,
        date: today,
        status: calculatedStatus,
        checkIn: ['ABSENT', 'WEEKOFF', 'HOLIDAY', 'LEAVE'].includes(calculatedStatus) ? null : combineDateTime(today, markData.checkIn),
        checkOut: ['ABSENT', 'WEEKOFF', 'HOLIDAY', 'LEAVE'].includes(calculatedStatus) ? null : combineDateTime(today, markData.checkOut),
        modifyReason: markData.modifyReason
      }))
      
      await api.post('/attendance/bulk', payload)
      toast.success('Attendance records processed', { id: tid })
      setMarkModal(false)
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error saving attendance', { id: tid })
    }
  }

  const requestDelete = (ids) => {
    const realIds = ids.filter(id => !id.startsWith('virtual-'))
    if (realIds.length === 0) return toast.error('Only actual records can be deleted')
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
      toast.success('Attendance deleted', { id: tid })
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
    setFilters({ departments: null, statuses: null })
    setRecordFilterIds(null)
    setSelectedIds([])
  }

  const handleExport = () => {
    if (!visibleRecords.length) return toast.error('No attendance data to export')
    exportToCSV(visibleRecords, `Attendance_Register_${today}`, attendanceExportHeaders)
    toast.success('Attendance registry exported')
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

  return (
    <div className="record-page-shell attendance-registry-page">
      <PageHeader
        title="Attendance Registry"
        subtitle="Full roster view for today. Employees with no check-in are automatically listed as ABSENT."
        icon={<Activity size={24} className="text-indigo-600" />}
        compact
        actions={<div className="flex flex-wrap items-center gap-2">
          {canDeleteMulti && selectedIds.filter(id => !id.startsWith('virtual-')).length > 0 && (
            <button className="btn-secondary text-rose-600 border-rose-200 bg-rose-50 hover:bg-rose-600 hover:text-white" onClick={() => requestDelete(selectedIds)}>
              <Trash2 size={14} /> Delete Selected
            </button>
          )}
          {canWrite && <button className="btn-secondary" onClick={openDevicePanel}><Cpu size={14} /> Machines</button>}
          {canWrite && (
            <button className="btn-secondary" onClick={syncBiometricDevices} disabled={syncingDevices}>
              <Wifi size={14} /> {syncingDevices ? 'Syncing...' : 'Sync Machines'}
            </button>
          )}
          {canWrite && <ImportButton onFileSelect={handleImportAttendance} accept=".csv" label="Import CSV" loading={importing} />}
          <ExportButton onClick={handleExport} />
          {canWrite && <button className="btn-primary" onClick={openMarkModal} title="Bulk attendance entry"><Plus size={14} /> Bulk Entry</button>}
        </div>}
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
        {[
          { l: 'Present Today', v: summary?.totalPresent || 0, i: <CheckCircle2 size={18} />, c: 'text-emerald-600', bg: 'bg-emerald-50 dark:bg-emerald-900/20', s: 'Active Personnel' },
          { l: 'Absent Today', v: activeHeadcount - (summary?.totalPresent || 0), i: <XCircle size={18} />, c: 'text-rose-600', bg: 'bg-rose-50 dark:bg-rose-900/20', s: 'Auto Calculated' },
          { l: 'Total Work Hours', v: `${summary?.totalHours?.toFixed(1) || 0}h`, i: <Clock size={18} />, c: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-900/20', s: 'Cumulative Today' },
          { l: 'Total Headcount', v: activeHeadcount, i: <Users size={18} />, c: 'text-indigo-600', bg: 'bg-indigo-50 dark:bg-indigo-900/20', s: 'Active Personnel' },
          { l: 'Active Machines', v: `${readyDevices.length}/${activeDevices.length}`, i: <Cpu size={18} />, c: 'text-violet-600', bg: 'bg-violet-50 dark:bg-violet-900/20', s: 'Connected / Active' }
        ].map((stat, i) => (
          <div key={i} className="card group flex items-start justify-between p-3 transition-all hover:border-indigo-200">
            <div>
              <p className="mb-1 text-[9px] font-black uppercase tracking-widest text-gray-500">{stat.l}</p>
              <p className="text-lg font-black tracking-tight text-gray-900 dark:text-white">{stat.v}</p>
              <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-gray-400">{stat.s}</p>
            </div>
            <div className={`rounded-xl p-2 ${stat.bg} ${stat.c}`}>{stat.i}</div>
          </div>
        ))}
      </div>

      <div className="card p-3">
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-2 xl:grid-cols-4">
          <ExcelFilter
            label="Department Filter"
            options={filteredDepartments}
            value={filters.departments}
            onChange={v => { setFilters(p => ({ ...p, departments: v })); setRecordFilterIds(null); setSelectedIds([]) }}
            placeholder="All Departments"
          />
          <ExcelFilter
            label="Status Context"
            options={filteredStatuses}
            value={filters.statuses}
            onChange={v => { setFilters(p => ({ ...p, statuses: v })); setRecordFilterIds(null); setSelectedIds([]) }}
            placeholder="All Status"
          />
          <ExcelFilter
            label="Personnel Search"
            options={filteredPersonnelOptions}
            value={recordFilterIds}
            onChange={v => { setRecordFilterIds(v); setSelectedIds([]) }}
            placeholder="All Roster"
          />
          <button className="btn-secondary w-full h-[42px] font-black uppercase tracking-widest" onClick={resetFilters}><RotateCcw size={14} /> Reset</button>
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
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {visibleRecords.length === 0 ? (
                  <tr><td colSpan={canDeleteMulti ? 7 : 6}><Empty /></td></tr>
                ) : pagedAttendanceRecords.map((r) => (
                      <tr key={r.id} data-record-id={r.id} className={`hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group ${r.isVirtual ? 'opacity-70 italic' : ''}`}>
                    {canDeleteMulti && (
                      <td className="px-6 py-3">
                        <input type="checkbox" className="accent-indigo-600 w-4 h-4 disabled:cursor-not-allowed disabled:opacity-30" disabled={r.isVirtual} checked={!r.isVirtual && selectedIds.includes(r.id)} onChange={() => !r.isVirtual && setSelectedIds(p => p.includes(r.id) ? p.filter(x => x !== r.id) : [...p, r.id])} />
                      </td>
                    )}
                    <td className="px-6 py-3">
                      <span className="text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase">{r.date?.slice(0, 10)}</span>
                    </td>
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400">
                          <User size={14} />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{r.employee?.name || 'Unknown'}</span>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{r.employee?.employeeCode || '-'} - {r.employee?.department || 'Unassigned'}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-3">
                      <Badge status={r.status} />
                      {r.isVirtual && <span className="ml-2 text-[8px] font-bold text-rose-400 uppercase tracking-widest">(AUTO)</span>}
                      {r.source === 'BIOMETRIC' && <span className="ml-2 text-[8px] font-bold text-blue-500 uppercase tracking-widest">MACHINE</span>}
                    </td>
                    <td className="px-6 py-3">
                      <div className={`flex items-center gap-2 text-xs font-bold ${r.checkIn ? 'text-emerald-600' : 'text-gray-300'}`}>
                        <LogIn size={12} /> {formatDisplayTime(r.checkIn)}
                      </div>
                    </td>
                    <td className="px-6 py-3">
                      <div className={`flex items-center gap-2 text-xs font-bold ${r.checkOut ? 'text-rose-600' : 'text-gray-300'}`}>
                        <LogOut size={12} /> {formatDisplayTime(r.checkOut)}
                      </div>
                    </td>
                    <td className="px-6 py-3 text-center">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-gray-50 dark:bg-gray-900/20 text-gray-400 border border-gray-100 dark:border-gray-800">
                        <Timer size={12} /> {r.hoursWorked ? `${r.hoursWorked.toFixed(1)}h` : '--'}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={attendancePagination.page}
            totalRecords={attendancePagination.totalRecords}
            pageSize={attendancePagination.pageSize}
            onPageChange={attendancePagination.setPage}
          />
        </div>
      )}

      <Modal open={deviceModal} onClose={() => setDeviceModal(false)} title="Biometric & Face Machine Sync" size="2xl">
        <div className="space-y-6 py-4">
          <div className="rounded-lg border border-indigo-100 bg-indigo-50/70 p-4 dark:border-indigo-900/50 dark:bg-indigo-900/10">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-indigo-600 shadow-sm dark:bg-gray-800">
                  <Cpu size={20} />
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-gray-900 dark:text-white">Machine Attendance Bridge</p>
                  <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400">Employee Master ka Biometric ID machine user id se match hona chahiye.</p>
                </div>
              </div>
              <button className="btn-primary" onClick={syncBiometricDevices} disabled={syncingDevices}>
                <Wifi size={14} /> {syncingDevices ? 'Syncing...' : 'Sync Active Machines'}
              </button>
            </div>
          </div>

          <div className="card p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="text-xs font-black uppercase tracking-widest text-gray-700 dark:text-gray-200">
                {deviceForm.id ? 'Edit Machine' : 'Add Active Machine'}
              </h3>
              {deviceForm.id && (
                <button className="btn-secondary py-2 text-[10px]" onClick={() => setDeviceForm(blankDevice)}>
                  <Plus size={13} /> New
                </button>
              )}
            </div>
            <FormRow cols={3}>
              <div>
                <label className="label uppercase tracking-widest mb-1.5 block">Machine Name *</label>
                <input
                  className="input-field font-bold h-[42px]"
                  value={deviceForm.name}
                  onChange={e => setDeviceForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="Main Gate Face Machine"
                />
              </div>
              <div>
                <label className="label uppercase tracking-widest mb-1.5 block">Serial Number *</label>
                <input
                  className="input-field font-black uppercase h-[42px]"
                  value={deviceForm.serialNumber}
                  onChange={e => setDeviceForm(p => ({ ...p, serialNumber: e.target.value.toUpperCase() }))}
                  placeholder="DEVICE001"
                />
              </div>
              <div>
                <label className="label uppercase tracking-widest mb-1.5 block">Machine Type</label>
                <SearchableSelect
                  options={[
                    { label: 'API Push / Cloud Service', value: 'API_PUSH' },
                    { label: 'ZKTeco TCP', value: 'ZKTECO_TCP' },
                    { label: 'Face Machine TCP', value: 'FACE_DEVICE' },
                    { label: 'Generic TCP', value: 'GENERIC' }
                  ]}
                  value={deviceForm.deviceType}
                  onChange={deviceType => setDeviceForm(p => ({ ...p, deviceType }))}
                  placeholder="Select machine type..."
                />
              </div>
            </FormRow>
            <FormRow cols={4}>
              <div>
                <label className="label uppercase tracking-widest mb-1.5 block">IP Address</label>
                <input
                  className="input-field font-black h-[42px]"
                  value={deviceForm.ipAddress}
                  onChange={e => setDeviceForm(p => ({ ...p, ipAddress: e.target.value }))}
                  placeholder="192.168.1.201"
                />
              </div>
              <div>
                <label className="label uppercase tracking-widest mb-1.5 block">Port</label>
                <input
                  type="number"
                  className="input-field font-black h-[42px]"
                  value={deviceForm.port}
                  onChange={e => setDeviceForm(p => ({ ...p, port: e.target.value }))}
                  placeholder="4370"
                />
              </div>
              <div>
                <label className="label uppercase tracking-widest mb-1.5 block">Location</label>
                <input
                  className="input-field font-bold h-[42px]"
                  value={deviceForm.location}
                  onChange={e => setDeviceForm(p => ({ ...p, location: e.target.value }))}
                  placeholder="Main Gate"
                />
              </div>
              <label className="flex h-[42px] items-center gap-3 self-end rounded-lg border border-gray-200 bg-white px-4 text-xs font-black uppercase tracking-widest text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-indigo-600"
                  checked={deviceForm.isActive}
                  onChange={e => setDeviceForm(p => ({ ...p, isActive: e.target.checked }))}
                />
                Active
              </label>
            </FormRow>
            <div className="flex justify-end gap-3">
              <button className="btn-secondary" onClick={() => setDeviceForm(blankDevice)}>Clear</button>
              <button className="btn-primary px-8" onClick={saveDevice} disabled={savingDevice}>
                <Save size={14} /> {savingDevice ? 'Saving...' : 'Save Machine'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6">
            <div className="card overflow-hidden">
              <div className="border-b border-gray-100 p-4 dark:border-gray-700">
                <h3 className="text-xs font-black uppercase tracking-widest text-gray-700 dark:text-gray-200">Connected Machines</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-gray-50 dark:bg-gray-900/40">
                    <tr>
                      <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-gray-500">Machine</th>
                      <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-gray-500">Network</th>
                      <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-gray-500">Token</th>
                      <th className="px-4 py-3 text-right text-[10px] font-black uppercase tracking-widest text-gray-500">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                    {devices.length === 0 ? (
                      <tr><td colSpan={4}><Empty message="No attendance machine configured" /></td></tr>
                    ) : devices.map(device => (
                      <tr key={device.id} data-record-id={device.id}>
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-3">
                            <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${device.isActive ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20' : 'bg-gray-100 text-gray-400 dark:bg-gray-700'}`}>
                              <Power size={15} />
                            </div>
                            <div>
                              <p className="text-xs font-black uppercase text-gray-900 dark:text-white">{device.name}</p>
                              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">{device.serialNumber} · {device.deviceType}</p>
                              <div className="mt-1"><Badge status={device.isActive ? 'ACTIVE' : 'INACTIVE'} /></div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <p className="text-xs font-black text-gray-700 dark:text-gray-200">{device.ipAddress || 'API Push'}</p>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                            {device.port ? `Port ${device.port}` : 'Token based'} · {device.lastStatus || 'UNKNOWN'}
                          </p>
                          {device.lastMessage && <p className="mt-1 max-w-[220px] truncate text-[10px] font-bold text-gray-400">{device.lastMessage}</p>}
                        </td>
                        <td className="px-4 py-4">
                          <button
                            className="max-w-[190px] truncate rounded-md border border-gray-200 bg-gray-50 px-2 py-1 font-mono text-[10px] font-bold text-gray-500 dark:border-gray-700 dark:bg-gray-900"
                            onClick={() => copyToken(device.authToken)}
                            title="Click to copy device token"
                          >
                            {device.authToken}
                          </button>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex justify-end gap-2">
                            <button className="btn-secondary py-2 text-[10px]" onClick={() => testDevice(device.id)}>Test</button>
                            <button className="btn-secondary py-2 text-[10px]" onClick={() => editDevice(device)}>Edit</button>
                            {canDeleteSingle && <button className="btn-secondary py-2 text-[10px] text-rose-600" onClick={() => deleteDevice(device.id)}>Delete</button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="border-b border-gray-100 p-4 dark:border-gray-700">
                <h3 className="text-xs font-black uppercase tracking-widest text-gray-700 dark:text-gray-200">Latest Punch Logs</h3>
              </div>
              <div className="max-h-[420px] overflow-y-auto custom-scrollbar divide-y divide-gray-100 dark:divide-gray-700">
                {rawLogs.length === 0 ? (
                  <Empty message="No punch logs received yet" />
                ) : rawLogs.slice(0, 20).map(log => (
                  <div key={log.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-black uppercase text-gray-900 dark:text-white">{log.employee?.name || log.biometricId}</p>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                          {log.device?.name || 'Machine'} · {new Date(log.punchTime).toLocaleString()}
                        </p>
                      </div>
                      <Badge status={log.status === 'SYNCED' ? 'APPROVED' : log.status === 'ERROR' ? 'REJECTED' : 'PENDING'}>
                        {log.status}
                      </Badge>
                    </div>
                    {log.message && <p className="mt-2 text-[10px] font-bold text-gray-500 dark:text-gray-400">{log.message}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Modal>

      <Modal open={markModal} onClose={() => setMarkModal(false)} title="Bulk Attendance Log" size="xl">
        <div className="space-y-6 py-6">
          <ExcelFilter
            label="1. Select Personnel (Excel-style Multi-Select) *"
            options={employees.filter(e => e.isActive).map(e => ({ label: `${e.employeeCode} - ${e.name}`, id: e.id, subLabel: e.department }))}
            value={markData.employeeIds}
            onChange={v => setMarkData(p => ({ ...p, employeeIds: v }))}
            labelKey="label"
            valueKey="id"
            placeholder="Select one or more employees..."
          />
          <FormRow cols={3}>
            <div>
              <label className="label uppercase tracking-widest mb-1.5 block">Attendance Date</label>
              <input className="input-field font-black bg-gray-50 h-[42px]" value={today} readOnly />
            </div>
            <div>
              <label className="label uppercase tracking-widest mb-1.5 block">Current Time</label>
              <input className="input-field font-black bg-gray-50 h-[42px]" value={currentTimeWithSeconds} readOnly />
            </div>
            <div>
              <label className="label uppercase tracking-widest mb-1.5 block text-indigo-600">Manual Status Override</label>
              <SearchableSelect
                options={[
                  { label: 'AUTO (CALC FROM TIME)', value: 'AUTO' },
                  ...ATTENDANCE_STATUSES.map(status => ({ label: status, value: status }))
                ]}
                value={markData.status}
                onChange={status => setMarkData(p => ({ ...p, status }))}
                placeholder="Select status..."
              />
            </div>
          </FormRow>
          <FormRow cols={2}>
            <div>
              <label className="label uppercase tracking-widest mb-1.5 block text-emerald-600">Common Entry Time</label>
              <div className="relative">
                <LogIn size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-500" />
                <input 
                  type="time" 
                  className="input-field pl-10 font-black h-[42px]" 
                  value={markData.checkIn} 
                  onChange={e => setMarkData(p => ({ ...p, checkIn: e.target.value }))} 
                />
              </div>
            </div>
            <div>
              <label className="label uppercase tracking-widest mb-1.5 block text-rose-600">Common Exit Time</label>
              <div className="relative">
                <LogOut size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-rose-500" />
                <input 
                  type="time" 
                  className="input-field pl-10 font-black h-[42px]" 
                  value={markData.checkOut} 
                  onChange={e => setMarkData(p => ({ ...p, checkOut: e.target.value }))} 
                />
              </div>
            </div>
          </FormRow>
          <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-900/10 border border-indigo-100 dark:border-indigo-800 flex items-start gap-4">
             <Users2 size={20} className="text-indigo-600 mt-0.5" />
             <div>
               <p className="text-[11px] font-black text-indigo-900 dark:text-indigo-200 uppercase tracking-widest mb-1"> Marking Protocol</p>
               <p className="text-[10px] font-bold text-gray-500 leading-relaxed uppercase tracking-wider">
                 Selected personnel will be marked <span className="text-emerald-600">PRESENT</span> (or Half-Day) based on the times entered above. 
                 Any employee NOT logged today will remain automatically flagged as <span className="text-rose-600">ABSENT</span>.
               </p>
             </div>
          </div>
          {hasExistingRecords && (
            <div className="animate-in fade-in slide-in-from-top-2 duration-300">
              <label className="label text-rose-600 font-black uppercase tracking-widest text-[10px] mb-2 block">Modification Justification *</label>
              <textarea 
                className="input-field font-medium border-rose-100 focus:border-rose-300 focus:ring-rose-200" 
                rows={3} 
                value={markData.modifyReason} 
                onChange={e => setMarkData(p => ({ ...p, modifyReason: e.target.value }))} 
                placeholder="One or more selected personnel already have logs. Please explain why you are overwriting them..." 
              />
              <p className="text-[9px] font-bold text-rose-400 mt-2 uppercase tracking-tight italic">Warning: This action will overwrite existing logs for some selected personnel.</p>
            </div>
          )}
          <div className="flex justify-end gap-3 pt-6 border-t dark:border-gray-800">
            <button className="btn-secondary" onClick={() => setMarkModal(false)}>Cancel Action</button>
            <button className="btn-primary px-10" onClick={saveMark}>Commit Entry</button>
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
