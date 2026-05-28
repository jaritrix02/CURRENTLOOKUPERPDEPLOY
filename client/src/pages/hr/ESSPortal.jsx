import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import api from '../../services/api'
import { PageHeader, Spinner, Badge, Empty, CalendarPicker, ExcelFilter, SortableHeader, useTableSort, Modal, HRRegisterPrintTemplate } from '../../components/ui'
import { isSelfOnlyScope } from '../../utils/accessScope'
import {
  User, Clock, IndianRupee, FileText, Download, Calendar, Printer,
  ClipboardList, Timer, Activity, Briefcase, Mail, Phone, Building2, RotateCcw
} from 'lucide-react'

const currentMonth = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

const formatDate = (value) => {
  if (!value) return 'N/A'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10)
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const money = (value) => `Rs. ${Number(value || 0).toLocaleString('en-IN')}`

const formatAadhar = (value) => {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 12)
  return digits ? digits.match(/.{1,4}/g)?.join('-') : '-'
}

const formatPan = (value) => {
  const clean = String(value || '').replace(/[^a-z0-9]/gi, '').toUpperCase()
  return clean.length === 10 ? `${clean.slice(0, 5)}-${clean.slice(5, 9)}-${clean.slice(9)}` : clean || '-'
}

const StatCard = ({ label, value, color, icon: Icon }) => {
  const colors = {
    blue: 'border-blue-500 text-blue-600',
    green: 'border-emerald-500 text-emerald-600',
    amber: 'border-amber-500 text-amber-600',
    purple: 'border-purple-500 text-purple-600',
  }
  return (
    <div className={`card p-5 border-t-4 shadow-sm ${colors[color] || colors.blue}`}>
      <div className="mb-3 flex items-start justify-between">
        <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">{label}</p>
        <div className="rounded-xl bg-gray-50 p-2 text-gray-400 dark:bg-gray-800/50"><Icon size={18} /></div>
      </div>
      <p className="text-2xl font-black tracking-tighter text-gray-900 dark:text-white">{value}</p>
    </div>
  )
}

const InfoTile = ({ label, value, icon: Icon }) => (
  <div className="rounded-lg border border-gray-100 p-4 dark:border-gray-800">
    <p className="label flex items-center gap-2"><Icon size={13} /> {label}</p>
    <p className="mt-1 break-words text-sm font-black uppercase text-gray-900 dark:text-white">{value || '-'}</p>
  </div>
)

export default function ESSPortal() {
  const user = useSelector(state => state.auth.user)
  const selfScope = isSelfOnlyScope(user)
  const [data, setData] = useState(null)
  const [employees, setEmployees] = useState([])
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [month, setMonth] = useState(currentMonth())
  const [departmentFilterIds, setDepartmentFilterIds] = useState(null)
  const [employeeFilterIds, setEmployeeFilterIds] = useState(null)
  const [loading, setLoading] = useState(true)
  const [printPreview, setPrintPreview] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const res = await api.get('/ess/me', {
        params: {
          employeeId: selfScope ? undefined : (selectedEmployeeId || undefined),
          month,
        }
      })
      const nextData = res.data.data
      setData(nextData)
      setEmployees(nextData?.employees || [])
      if (!selectedEmployeeId && nextData?.employee?.id) setSelectedEmployeeId(nextData.employee.id)
    } catch (e) {
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [selectedEmployeeId, month, selfScope])

  useEffect(() => {
    if (!selfScope) return
    setDepartmentFilterIds(null)
    setEmployeeFilterIds(null)
    if (data?.employee?.id && selectedEmployeeId !== data.employee.id) {
      setSelectedEmployeeId(data.employee.id)
    }
  }, [selfScope, data?.employee?.id, selectedEmployeeId])

  const departmentOptions = useMemo(() => {
    const departments = [...new Set(employees.map(employee => employee.department).filter(Boolean))]
    return departments.sort((a, b) => a.localeCompare(b)).map(name => ({ label: name, value: name }))
  }, [employees])

  const departmentMatchedEmployees = useMemo(() => {
    if (departmentFilterIds === null) return employees
    return employees.filter(employee => departmentFilterIds.includes(employee.department))
  }, [employees, departmentFilterIds])

  const employeeOptions = useMemo(() => (
    departmentMatchedEmployees.map(employee => ({
      label: `${employee.employeeCode || ''} - ${employee.name || 'Unknown'}`,
      value: employee.id,
      subLabel: employee.department || ''
    }))
  ), [departmentMatchedEmployees])

  const filteredEmployees = useMemo(() => {
    if (employeeFilterIds === null) return departmentMatchedEmployees
    return departmentMatchedEmployees.filter(employee => employeeFilterIds.includes(employee.id))
  }, [departmentMatchedEmployees, employeeFilterIds])
  const { sortedRecords: sortedEmployees, sortConfig, requestSort } = useTableSort(filteredEmployees)

  useEffect(() => {
    if (selfScope) return
    if (!sortedEmployees.length) return
    if (!sortedEmployees.some(employee => employee.id === selectedEmployeeId)) {
      setSelectedEmployeeId(sortedEmployees[0].id)
    }
  }, [sortedEmployees, selectedEmployeeId, selfScope])

  const resetEmployeeFilters = () => {
    setDepartmentFilterIds(null)
    setEmployeeFilterIds(null)
  }

  const summary = data?.attendanceSummary || {}
  const selected = data?.employee
  const profileItems = [
    { label: 'Department', value: selected?.department, icon: Building2 },
    { label: 'Designation', value: selected?.designation, icon: Briefcase },
    { label: 'Employee Type', value: selected?.employeeType, icon: FileText },
    { label: 'Joining Date', value: formatDate(selected?.joiningDate), icon: Calendar },
    { label: 'Phone', value: selected?.phone, icon: Phone },
    { label: 'Alternative Number', value: selected?.alternativeNumber, icon: Phone },
    { label: 'Email', value: selected?.email, icon: Mail },
    { label: 'Aadhar Number', value: formatAadhar(selected?.aadharNumber), icon: FileText },
    { label: 'PAN Number', value: formatPan(selected?.panNumber), icon: FileText },
    { label: 'PF / UAN Number', value: selected?.uanNumber, icon: FileText },
    { label: 'ESI Number', value: selected?.esiNumber, icon: FileText },
    { label: 'Member ID', value: selected?.memberId, icon: FileText },
  ]
  const essPrintColumns = [
    { label: 'Date', key: item => formatDate(item.date) },
    { label: 'Check In', key: item => item.checkIn || '--:--' },
    { label: 'Check Out', key: item => item.checkOut || '--:--' },
    { label: 'Hours', key: item => `${Number(item.hoursWorked || 0).toFixed(1)}h`, align: 'center' },
    { label: 'Status', key: 'status', align: 'center' },
  ]
  const essPrintSummary = [
    { label: 'Employee', value: selected?.name || '-' },
    { label: 'Code', value: selected?.employeeCode || '-' },
    { label: 'Department', value: selected?.department || '-' },
    { label: 'Month', value: month },
    { label: 'Work Days', value: summary.workDays || 0 },
    { label: 'Total Hours', value: `${summary.totalHours || 0}h` },
    { label: 'Overtime', value: `${summary.overtimeHours || 0}h` },
    { label: 'Absent / Leave', value: `${summary.absent || 0} / ${summary.leave || 0}` },
  ]

  if (loading && !data) return <div className="flex h-96 items-center justify-center"><Spinner /></div>
  if (!data) return <div className="py-24"><Empty message="PERSONNEL PROFILE NOT FOUND" /></div>

  return (
    <div className="record-page-shell">
      <PageHeader
        title="ESS Portal"
        subtitle="Employee self-service profile, monthly work log, payroll history, and workflow requests."
        icon={<User size={24} className="text-indigo-600" />}
        actions={
          <div className="flex h-[42px] w-full items-center gap-3 sm:w-auto">
            <button className="btn-secondary h-[42px]" onClick={() => setPrintPreview(true)}>
              <Printer size={14} /> Print Preview
            </button>
            <span className="shrink-0 text-[10px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400">
              Record Month
            </span>
            <div className="w-44">
              <CalendarPicker
                mode="month"
                value={month}
                onChange={value => setMonth(value || currentMonth())}
                placeholder="Select month"
              />
            </div>
          </div>
        }
      />

      <div className={`grid min-h-0 flex-1 grid-cols-1 gap-6 ${selfScope ? '' : 'lg:grid-cols-[320px_minmax(0,1fr)]'}`}>
        {!selfScope && <aside className="card flex min-h-0 flex-col overflow-hidden">
          <div className="border-b border-gray-100 p-4 dark:border-gray-800">
            <p className="mb-3 text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">All Employees</p>
            <div className="space-y-3">
              <ExcelFilter
                label="Department"
                options={departmentOptions}
                value={departmentFilterIds}
                onChange={value => {
                  setDepartmentFilterIds(value)
                  setEmployeeFilterIds(null)
                }}
                placeholder="All Departments"
              />
              <ExcelFilter
                label="All Employees"
                options={employeeOptions}
                value={employeeFilterIds}
                onChange={setEmployeeFilterIds}
                placeholder="All Employees"
              />
              <button type="button" className="btn-secondary h-10 w-full justify-center text-[10px]" onClick={resetEmployeeFilters}>
                <RotateCcw size={13} /> Reset Filters
              </button>
            </div>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <SortableHeader label="Employee" sortKey="name" sortConfig={sortConfig} onSort={requestSort} />
            <SortableHeader label="Department" sortKey="department" sortConfig={sortConfig} onSort={requestSort} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
            {sortedEmployees.map(employee => {
              const active = employee.id === selectedEmployeeId
              return (
                <button
                  key={employee.id}
                  type="button"
                  onClick={() => setSelectedEmployeeId(employee.id)}
                  className={`flex w-full items-center gap-3 border-b border-gray-100 p-4 text-left transition-colors dark:border-gray-800 ${
                    active ? 'bg-indigo-50 dark:bg-indigo-500/10' : 'hover:bg-gray-50 dark:hover:bg-gray-800/60'
                  }`}
                >
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-gray-100 dark:border-gray-700 dark:bg-gray-800">
                    {employee.profileImage ? (
                      <img src={employee.profileImage} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-gray-400"><User size={16} /></div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-xs font-black uppercase text-gray-900 dark:text-white">{employee.name}</p>
                      {!employee.isActive && <Badge status="INACTIVE" />}
                    </div>
                    <p className="truncate text-[10px] font-bold uppercase tracking-wider text-indigo-600">{employee.employeeCode}</p>
                    <p className="truncate text-[9px] font-bold uppercase tracking-wider text-gray-400">{employee.department || '-'}</p>
                  </div>
                </button>
              )
            })}
            {sortedEmployees.length === 0 && (
              <p className="p-8 text-center text-[10px] font-black uppercase tracking-widest text-gray-400">No employee found</p>
            )}
          </div>
        </aside>}

        <section className="min-h-0 overflow-y-auto pr-1 custom-scrollbar">
          <div className="space-y-6">
            <div className="card p-6">
              <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-5">
                  <div className="h-16 w-16 overflow-hidden rounded-2xl border border-gray-200 bg-gray-100 dark:border-gray-700 dark:bg-gray-800">
                    {selected?.profileImage ? (
                      <img src={selected.profileImage} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-gray-400"><User size={26} /></div>
                    )}
                  </div>
                  <div>
                    <h1 className="text-2xl font-black uppercase tracking-tighter text-gray-900 dark:text-white">{selected?.name}</h1>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">{selected?.designation} / {selected?.department}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Badge status={selected?.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-300">
                        {selected?.employeeCode}
                      </span>
                    </div>
                  </div>
                </div>
                {loading && <Spinner size="sm" />}
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                {profileItems.map(item => <InfoTile key={item.label} {...item} />)}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Work Days" value={summary.workDays || 0} color="green" icon={Clock} />
              <StatCard label="Total Hours" value={`${summary.totalHours || 0}h`} color="blue" icon={Timer} />
              <StatCard label="Overtime Hours" value={`${summary.overtimeHours || 0}h`} color="purple" icon={Activity} />
              <StatCard label="Absent / Leave" value={`${summary.absent || 0} / ${summary.leave || 0}`} color="amber" icon={Calendar} />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <div className="card overflow-hidden">
                <div className="border-b border-gray-100 p-5 dark:border-gray-800">
                  <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-emerald-600">Live Attendance Log</h3>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{month} month work details</p>
                </div>
                <div className="max-h-[430px] overflow-y-auto custom-scrollbar">
                  {data.recentAttendance?.length > 0 ? data.recentAttendance.map((att, index) => (
                    <div key={`${att.date}-${index}`} className="flex items-center justify-between border-b border-gray-100 p-4 dark:border-gray-800">
                      <div className="flex items-center gap-4">
                        <div className="rounded-xl bg-gray-50 p-2 text-gray-400 dark:bg-gray-800"><Calendar size={14} /></div>
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">{formatDate(att.date)}</p>
                          <p className="text-xs font-black tracking-tight text-gray-900 dark:text-white">{att.checkIn || '--:--'} - {att.checkOut || '--:--'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-black text-indigo-600">{Number(att.hoursWorked || 0).toFixed(1)}h</span>
                        <Badge status={att.status} />
                      </div>
                    </div>
                  )) : (
                    <p className="p-12 text-center text-[10px] font-bold uppercase tracking-widest text-gray-400">No attendance log in selected month</p>
                  )}
                </div>
              </div>

              <div className="card overflow-hidden">
                <div className="border-b border-gray-100 p-5 dark:border-gray-800">
                  <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-purple-600">Payroll History</h3>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">Last processed salary records</p>
                </div>
                <div className="max-h-[430px] overflow-y-auto custom-scrollbar">
                  {data.recentSalarySlips?.length > 0 ? data.recentSalarySlips.map((slip) => (
                    <div key={slip.id} className="flex items-center justify-between border-b border-gray-100 p-4 dark:border-gray-800">
                      <div className="flex items-center gap-4">
                        <div className="rounded-xl bg-gray-50 p-2 text-gray-400 dark:bg-gray-800"><IndianRupee size={14} /></div>
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">{slip.month} / {slip.year}</p>
                          <p className="text-xs font-black tracking-tight text-emerald-600">{money(slip.netPayable)}</p>
                        </div>
                      </div>
                      <button className="btn-secondary px-3 py-2 text-[10px]"><Download size={12} /> Slip</button>
                    </div>
                  )) : (
                    <p className="p-12 text-center text-[10px] font-bold uppercase tracking-widest text-gray-400">No salary slip found</p>
                  )}
                </div>
              </div>

              <div className="card overflow-hidden xl:col-span-2">
                <div className="border-b border-gray-100 p-5 dark:border-gray-800">
                  <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-amber-600">Workflow Requests</h3>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">Leave and gate pass request trail</p>
                </div>
                <div className="grid grid-cols-1 divide-y divide-gray-100 dark:divide-gray-800 md:grid-cols-2 md:divide-x md:divide-y-0">
                  {data.myRequests?.length > 0 ? data.myRequests.map((req, index) => (
                    <div key={`${req.type}-${index}`} className="flex items-center justify-between p-4">
                      <div className="flex items-center gap-4">
                        <div className="rounded-xl bg-gray-50 p-2 text-gray-400 dark:bg-gray-800"><ClipboardList size={14} /></div>
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">{req.type}</p>
                          <p className="text-xs font-black tracking-tight text-gray-900 dark:text-white">{formatDate(req.date)}</p>
                        </div>
                      </div>
                      <Badge status={req.status} />
                    </div>
                  )) : (
                    <p className="p-12 text-center text-[10px] font-bold uppercase tracking-widest text-gray-400 md:col-span-2">No workflow request found</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
      <Modal open={printPreview} onClose={() => setPrintPreview(false)} title="ESS Portal Print Preview" size="2xl">
        <div className="space-y-5 py-4">
          <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-700 dark:bg-slate-900">
            <HRRegisterPrintTemplate
              title="ESS Portal Employee Record"
              subtitle="Employee profile, selected month attendance, and payroll summary"
              documentCode="HR-ESS-PORTAL"
              records={data.recentAttendance || []}
              columns={essPrintColumns}
              summary={essPrintSummary}
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
            <button className="btn-secondary" onClick={() => setPrintPreview(false)}>Close Preview</button>
            <button className="btn-primary px-10" onClick={() => window.print()}><Printer size={14} /> Print</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
