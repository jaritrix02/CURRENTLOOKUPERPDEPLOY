import { useSelector } from 'react-redux'
import { useEffect, useState } from 'react'
import api from '../services/api'
import { Badge, CalendarPicker, Empty, PageHeader, Spinner } from '../components/ui'
import {
  User,
  ShieldCheck,
  Mail,
  Phone,
  Building2,
  Briefcase,
  CalendarDays,
  CreditCard,
  Landmark,
  Fingerprint,
  Clock,
  Timer,
  Activity,
  Calendar,
  ClipboardList,
} from 'lucide-react'

const field = (value) => {
  if (value === 0) return 0
  return value || '-'
}

const currentMonth = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

const formatDate = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10)
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const formatTime = (value) => {
  if (!value) return '--:--'
  const asDate = new Date(value)
  if (!Number.isNaN(asDate.getTime()) && String(value).includes('T')) {
    return asDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  }
  return String(value)
}

const numberValue = (value) => Number(value || 0).toFixed(1)

function ReadOnlyField({ label, value, icon }) {
  return (
    <div className="min-h-[76px] rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-200/70 bg-indigo-50 text-indigo-600 dark:border-indigo-400/15 dark:bg-indigo-400/10 dark:text-indigo-200">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-1 break-words text-sm font-black text-slate-950 dark:text-white">{field(value)}</p>
        </div>
      </div>
    </div>
  )
}

function DetailSection({ title, children }) {
  return (
    <div className="card p-5">
      <div className="mb-4 flex items-center justify-between border-b border-slate-200/80 pb-3 dark:border-white/10">
        <h3 className="text-[11px] font-black uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">{title}</h3>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {children}
      </div>
    </div>
  )
}

function StatCard({ label, value, color, icon: Icon }) {
  const colors = {
    blue: 'border-blue-500/70 text-blue-500',
    green: 'border-emerald-500/70 text-emerald-500',
    amber: 'border-amber-500/70 text-amber-500',
    purple: 'border-violet-500/70 text-violet-500',
  }
  return (
    <div className={`card border-t-4 p-5 shadow-sm ${colors[color] || colors.blue}`}>
      <div className="mb-3 flex items-start justify-between">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">{label}</p>
        <div className="rounded-xl border border-slate-200/80 bg-white/70 p-2 text-slate-400 dark:border-white/10 dark:bg-white/5">
          <Icon size={18} />
        </div>
      </div>
      <p className="text-2xl font-black tracking-tight text-slate-950 dark:text-white">{value}</p>
    </div>
  )
}

function PunchRow({ record }) {
  return (
    <div className="grid gap-3 border-b border-slate-200/70 p-4 dark:border-white/10 lg:grid-cols-[minmax(150px,1fr)_minmax(110px,0.7fr)_minmax(110px,0.7fr)_90px_auto] lg:items-center">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white/70 text-slate-400 dark:border-white/10 dark:bg-white/5">
          <Calendar size={15} />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Punch Date</p>
          <p className="truncate text-sm font-black text-slate-950 dark:text-white">{formatDate(record.date)}</p>
        </div>
      </div>
      <div>
        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Punch In</p>
        <p className="text-sm font-black text-emerald-600">{formatTime(record.checkIn)}</p>
      </div>
      <div>
        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Punch Out</p>
        <p className="text-sm font-black text-rose-500">{formatTime(record.checkOut)}</p>
      </div>
      <div>
        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Hours</p>
        <p className="text-sm font-black text-indigo-600 dark:text-indigo-300">{numberValue(record.hoursWorked)}h</p>
      </div>
      <div className="lg:justify-self-end">
        <Badge status={record.status} />
      </div>
    </div>
  )
}

function WorkflowRow({ request, index }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-200/70 p-4 dark:border-white/10">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white/70 text-slate-400 dark:border-white/10 dark:bg-white/5">
          <ClipboardList size={15} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            {request.type || `Request ${index + 1}`}
          </p>
          <p className="text-sm font-black text-slate-950 dark:text-white">{formatDate(request.date)}</p>
        </div>
      </div>
      <Badge status={request.status} />
    </div>
  )
}

export default function Profile() {
  const { user } = useSelector(s => s.auth)
  const [profileEmployee, setProfileEmployee] = useState(null)
  const [essData, setEssData] = useState(null)
  const [month, setMonth] = useState(currentMonth())
  const [loadingEmployee, setLoadingEmployee] = useState(false)
  const [loadingEss, setLoadingEss] = useState(false)
  const employeeId = user?.employee?.id
  const employee = profileEmployee || essData?.employee || user?.employee
  const summary = essData?.attendanceSummary || {}
  const displayName = employee?.name || user?.name || 'User'
  const displayEmail = employee?.email || user?.email
  const profileBadge = employee?.designation || employee?.employeeCategory || user?.role || 'USER'
  const isLoading = loadingEmployee || loadingEss

  useEffect(() => {
    if (!employeeId) {
      setProfileEmployee(null)
      return
    }
    setLoadingEmployee(true)
    api.get(`/employees/${employeeId}`)
      .then(res => setProfileEmployee(res.data?.data || null))
      .catch(() => setProfileEmployee(null))
      .finally(() => setLoadingEmployee(false))
  }, [employeeId])

  useEffect(() => {
    if (!employeeId) {
      setEssData(null)
      return
    }
    setLoadingEss(true)
    api.get('/ess/me', { params: { employeeId, month } })
      .then(res => setEssData(res.data?.data || null))
      .catch(() => setEssData(null))
      .finally(() => setLoadingEss(false))
  }, [employeeId, month])

  return (
    <div className="record-page-shell">
      <PageHeader
        title="My Profile"
        subtitle="Read-only account details, employee master record, and monthly punch log."
        icon={<User size={24} className="text-indigo-600" />}
        actions={
          employeeId && (
            <div className="flex h-[42px] w-full items-center gap-3 sm:w-auto">
              <span className="shrink-0 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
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
          )
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto pr-1 custom-scrollbar">
        {employee ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
              <div className="card p-5">
                <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                  <div className="flex min-w-0 items-center gap-5">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100 shadow-sm dark:border-white/10 dark:bg-white/5">
                      {employee?.profileImage ? (
                        <img src={employee.profileImage} alt={displayName} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-slate-400">
                          <User size={30} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-[0.25em] text-indigo-600 dark:text-indigo-300">Employee Profile</p>
                      <h2 className="mt-1 truncate text-2xl font-black uppercase tracking-tight text-slate-950 dark:text-white">{displayName}</h2>
                      <p className="mt-1 truncate text-xs font-bold text-slate-500 dark:text-slate-400">{displayEmail || user?.email}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Badge status={employee?.isActive === false ? 'INACTIVE' : 'ACTIVE'} />
                        <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:border-indigo-400/15 dark:bg-indigo-400/10 dark:text-indigo-200">
                          {profileBadge}
                        </span>
                        {employee?.employeeCode && (
                          <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-sky-700 dark:border-sky-400/15 dark:bg-sky-400/10 dark:text-sky-200">
                            {employee.employeeCode}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[10px] font-black uppercase leading-relaxed tracking-wider text-amber-700 dark:border-amber-400/15 dark:bg-amber-400/10 dark:text-amber-200">
                    Profile read-only hai. HR/Admin employee master se changes karega.
                  </div>
                </div>
              </div>

              <div className="card p-5">
                <div className="mb-4 flex items-center justify-between border-b border-slate-200/80 pb-3 dark:border-white/10">
                  <h3 className="text-[11px] font-black uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">Login Access</h3>
                  {isLoading && <div className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-500/20 border-t-indigo-500" />}
                </div>
                <div className="space-y-3">
                  <ReadOnlyField label="Operator Name" value={user?.name} icon={<User size={16} />} />
                  <ReadOnlyField label="Login Email" value={user?.email} icon={<Mail size={16} />} />
                  <ReadOnlyField label="Access Level" value={user?.role} icon={<ShieldCheck size={16} />} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Work Days" value={summary.workDays || 0} color="green" icon={Clock} />
              <StatCard label="Total Hours" value={`${summary.totalHours || 0}h`} color="blue" icon={Timer} />
              <StatCard label="Overtime Hours" value={`${summary.overtimeHours || 0}h`} color="purple" icon={Activity} />
              <StatCard label="Absent / Leave" value={`${summary.absent || 0} / ${summary.leave || 0}`} color="amber" icon={Calendar} />
            </div>

            <DetailSection title="Job Details">
              <ReadOnlyField label="Employee Code" value={employee.employeeCode} icon={<Fingerprint size={16} />} />
              <ReadOnlyField label="Department" value={employee.department} icon={<Building2 size={16} />} />
              <ReadOnlyField label="Designation" value={employee.designation} icon={<Briefcase size={16} />} />
              <ReadOnlyField label="Category" value={employee.employeeCategory} icon={<ShieldCheck size={16} />} />
              <ReadOnlyField label="Employee Type" value={employee.employeeType} icon={<Briefcase size={16} />} />
              <ReadOnlyField label="Joining Date" value={formatDate(employee.joiningDate)} icon={<CalendarDays size={16} />} />
            </DetailSection>

            <DetailSection title="Identity & Contact">
              <ReadOnlyField label="Full Name" value={employee.name} icon={<User size={16} />} />
              <ReadOnlyField label="Father Name" value={employee.fatherName} icon={<User size={16} />} />
              <ReadOnlyField label="Date of Birth" value={formatDate(employee.dateOfBirth || employee.dob)} icon={<CalendarDays size={16} />} />
              <ReadOnlyField label="Official Email" value={employee.email} icon={<Mail size={16} />} />
              <ReadOnlyField label="Mobile Number" value={employee.phone} icon={<Phone size={16} />} />
              <ReadOnlyField label="Alternative Number" value={employee.alternativeNumber} icon={<Phone size={16} />} />
              <ReadOnlyField label="Aadhar Number" value={employee.aadharNumber} icon={<Fingerprint size={16} />} />
              <ReadOnlyField label="PAN Number" value={employee.panNumber} icon={<CreditCard size={16} />} />
              <ReadOnlyField label="Biometric ID" value={employee.biometricId} icon={<Fingerprint size={16} />} />
              <ReadOnlyField label="PF / UAN Number" value={employee.uanNumber} icon={<ShieldCheck size={16} />} />
              <ReadOnlyField label="Member ID" value={employee.memberId} icon={<ShieldCheck size={16} />} />
              <ReadOnlyField label="ESI Number" value={employee.esiNumber} icon={<ShieldCheck size={16} />} />
            </DetailSection>

            <DetailSection title="Bank Details">
              <ReadOnlyField label="Bank Name" value={employee.bankName} icon={<Landmark size={16} />} />
              <ReadOnlyField label="Account Number" value={employee.accountNo} icon={<CreditCard size={16} />} />
              <ReadOnlyField label="IFSC Code" value={employee.ifscCode} icon={<Landmark size={16} />} />
            </DetailSection>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
              <div className="card overflow-hidden">
                <div className="border-b border-slate-200/80 p-5 dark:border-white/10">
                  <h3 className="text-[11px] font-black uppercase tracking-[0.22em] text-emerald-600">Punch Attendance Log</h3>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{month} month punch record</p>
                </div>
                <div className="max-h-[360px] overflow-y-auto custom-scrollbar">
                  {essData?.recentAttendance?.length > 0 ? essData.recentAttendance.map((att, index) => (
                    <PunchRow key={`${att.id || att.date}-${index}`} record={att} />
                  )) : (
                    <p className="p-12 text-center text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">No punch record in selected month</p>
                  )}
                </div>
              </div>

              <div className="card overflow-hidden">
                <div className="border-b border-slate-200/80 p-5 dark:border-white/10">
                  <h3 className="text-[11px] font-black uppercase tracking-[0.22em] text-amber-600">Workflow Trail</h3>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Leave and gate pass status</p>
                </div>
                <div className="max-h-[360px] overflow-y-auto custom-scrollbar">
                  {essData?.myRequests?.length > 0 ? essData.myRequests.map((req, index) => (
                    <WorkflowRow key={`${req.type || 'request'}-${index}`} request={req} index={index} />
                  )) : (
                    <p className="p-12 text-center text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">No workflow request found</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="card py-20">
            {isLoading ? <Spinner /> : <Empty message="No employee record linked with this login" />}
          </div>
        )}
      </div>
    </div>
  )
}
