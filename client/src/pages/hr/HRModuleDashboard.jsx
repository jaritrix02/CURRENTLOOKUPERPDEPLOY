import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import {
  BadgeIndianRupee,
  Briefcase,
  Building2,
  CalendarDays,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserPlus,
  UserRoundCheck,
  UserRoundX,
  Users
} from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'
import { socket } from '../../services/socket'

const links = [
  { to: '/hr/employees', label: 'Employee Master', description: 'Personnel records, documents, and service details', group: 'People Core', icon: Users, tone: 'blue', progress: 92 },
  { to: '/hr/departments', label: 'Department Master', description: 'Functional departments and headcount control', group: 'People Core', icon: Building2, tone: 'cyan', progress: 78 },
  { to: '/hr/designations', label: 'Designation Master', description: 'Role titles and associated personnel', group: 'People Core', icon: Briefcase, tone: 'violet', progress: 72 },
  { to: '/hr/categories', label: 'Category Master', description: 'Personnel classification and category rules', group: 'People Core', icon: ShieldCheck, tone: 'emerald', progress: 68 },
  { to: '/hr/attendance', label: 'Attendance Entry', description: 'Live attendance registry and machine sync', group: 'Operations', icon: CalendarDays, tone: 'emerald', progress: 88 },
  { to: '/hr/attendance-history', label: 'Attendance History', description: 'Correct, filter, and audit attendance records', group: 'Operations', icon: History, tone: 'cyan', progress: 74 },
  { to: '/hr/salary-slips', label: 'Generate Salary Slip', description: 'Payroll computation and print preview', group: 'Payroll', icon: BadgeIndianRupee, tone: 'amber', progress: 82 },
  { to: '/hr/salary-records', label: 'Salary History', description: 'Payroll archive and salary slip register', group: 'Payroll', icon: History, tone: 'violet', progress: 76 },
  { to: '/hr/advances', label: 'Employee Advances', description: 'Advance ledger, approval, and repayment control', group: 'Payroll', icon: TrendingUp, tone: 'rose', progress: 70 },
  { to: '/hr/recruitment', label: 'Recruitment', description: 'Talent acquisition mandates and closures', group: 'Workflows', icon: UserPlus, tone: 'blue', progress: 64 },
  { to: '/hr/leave', label: 'Leave Management', description: 'Leave requests, approvals, and absence ledger', group: 'Workflows', icon: CalendarDays, tone: 'emerald', progress: 71 },
  { to: '/hr/performance', label: 'Performance', description: 'Appraisals and performance reviews', group: 'Workflows', icon: TrendingUp, tone: 'violet', progress: 58, adminOnly: true },
  { to: '/hr/training', label: 'Training', description: 'Skill programs and training registry', group: 'Workflows', icon: GraduationCap, tone: 'cyan', progress: 62 },
  { to: '/hr/exit', label: 'Exit Management', description: 'Separation workflow and re-activation control', group: 'Workflows', icon: LogOut, tone: 'rose', progress: 67 },
  { to: '/hr/ess-portal', label: 'ESS Portal', description: 'Employee profile and monthly work visibility', group: 'Self Service', icon: LayoutDashboard, tone: 'amber', progress: 79 }
]

export default function HRModuleDashboard({ hideHeader = false }) {
  const { user } = useSelector(s => s.auth)
  const showEssPortalInsideHR = !user || !user.permissions?.some(permission => permission.moduleName === 'dashboard_user' && permission.canRead)
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [highlights, setHighlights] = useState([])
  const [loading, setLoading] = useState(true)

  const loadStats = () => {
    Promise.all([
      api.get('/employees?minimal=true').catch(() => ({ data: { data: [] } })),
      api.get('/attendance').catch(() => ({ data: { data: [] } }))
    ]).then(([empRes, attRes]) => {
      const employees = empRes.data.data || []
      const attendance = attRes.data.data || []
      const today = new Date().toISOString().slice(0, 10)
      const todayRows = attendance.filter(row => row.date?.slice(0, 10) === today)
      const active = employees.filter(employee => employee.isActive)
      const departments = [...new Set(employees.map(employee => employee.department).filter(Boolean))]
      const presentToday = todayRows.filter(row => row.status === 'PRESENT').length
      const absentToday = todayRows.filter(row => row.status === 'ABSENT').length

      setStats([
        { label: 'Total Staff', value: employees.length, hint: 'Personnel master', icon: Users, tone: 'blue' },
        { label: 'Active Workforce', value: active.length, hint: 'Current employees', icon: UserRoundCheck, tone: 'emerald' },
        { label: 'Present Today', value: presentToday, hint: 'Attendance live', icon: UserCheck, tone: 'emerald' },
        { label: 'Absent Today', value: absentToday, hint: 'Auto calculated', icon: UserRoundX, tone: 'rose' },
        { label: 'Departments', value: departments.length, hint: 'Functional units', icon: Building2, tone: 'cyan' },
        { label: 'Payroll Controls', value: 3, hint: 'Salary, archive, advance', icon: BadgeIndianRupee, tone: 'amber' }
      ])

      setHighlights([
        {
          label: 'HR Notifications',
          value: absentToday ? `${absentToday} Alert` : 'Clear',
          detail: absentToday ? 'Absence records need HR review today' : 'No urgent HR alert for today',
          tone: absentToday ? 'rose' : 'emerald'
        },
        { label: 'Total Staff', value: employees.length, detail: 'Current personnel master', tone: 'blue' },
        { label: 'Active Workforce', value: active.length, detail: 'Employees available for assignment', tone: 'emerald' },
        { label: 'Present Today', value: presentToday, detail: 'Attendance marked today', tone: 'emerald' }
      ])

      setActivity(active.slice(0, 5).map(employee => ({
        label: employee.name,
        detail: `${employee.employeeCode || '-'} - ${employee.department || 'No Department'}`,
        tone: employee.isActive ? 'emerald' : 'rose'
      })))
    }).finally(() => setLoading(false))
  }

  useEffect(() => {
    loadStats()
    socket.on('employee:updated', loadStats)
    socket.on('attendance:updated', loadStats)
    return () => {
      socket.off('employee:updated', loadStats)
      socket.off('attendance:updated', loadStats)
    }
  }, [])

  return (
    <ModuleCommandDashboard
      title="HR & Payroll Command Center"
      subtitle="Personnel master, attendance, payroll, leave, recruitment, and employee self service."
      eyebrow="HR & People"
      icon={Users}
      accent="violet"
      stats={stats}
      links={links
        .filter(link => !link.adminOnly || user?.role === 'ADMIN')
        .filter(link => showEssPortalInsideHR || link.to !== '/hr/ess-portal')}
      activity={activity}
      highlights={highlights}
      loading={loading}
      hideHeader={hideHeader}
      showRail={false}
      showCalendar={false}
    />
  )
}
