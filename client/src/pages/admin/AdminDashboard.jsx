import { useEffect, useState } from 'react'
import { Activity, BarChart3, ChartNoAxesCombined, ContactRound, Database, Factory, FlaskConical, FolderKanban, ScanLine, ShieldAlert, ShieldCheck, ShoppingBag, UserRoundCheck, Warehouse, Wrench, Users } from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'

const links = [
  { to: '/admin/users', label: 'User Registry', description: 'Access, operators, passwords, and permissions', group: 'Administration', icon: Users, tone: 'blue', progress: 86 },
  { to: '/admin/audit-logs', label: 'Full Audit Record', description: 'Add, modify, delete, and submitted data audit', group: 'Administration', icon: ShieldAlert, tone: 'rose', progress: 80 },
  { to: '/admin/tasks', label: 'Work Management', description: 'Task calendar, project board, and admin workflow', group: 'Administration', icon: FolderKanban, tone: 'violet', progress: 88 },
  { to: '/?view=user', label: 'Employee Self Service', description: 'Employee self-service profile and requests', group: 'ERP Workspaces', icon: UserRoundCheck, tone: 'cyan', progress: 82 },
  { to: '/hr', label: 'People & Payroll Suite', description: 'People and payroll command center', group: 'ERP Workspaces', icon: ContactRound, tone: 'blue', progress: 78 },
  { to: '/purchase', label: 'Procurement Control', description: 'Procurement command center', group: 'ERP Workspaces', icon: ShoppingBag, tone: 'amber', progress: 74 },
  { to: '/sales', label: 'Sales Operations', description: 'Sales command center', group: 'ERP Workspaces', icon: ChartNoAxesCombined, tone: 'emerald', progress: 70 },
  { to: '/inventory', label: 'Inventory Control', description: 'Stock command center', group: 'ERP Workspaces', icon: Warehouse, tone: 'cyan', progress: 76 },
  { to: '/manufacturing', label: 'Manufacturing Control', description: 'Production command center', group: 'ERP Workspaces', icon: Factory, tone: 'blue', progress: 72 },
  { to: '/qc', label: 'Quality Assurance', description: 'QC command center', group: 'ERP Workspaces', icon: FlaskConical, tone: 'emerald', progress: 68 },
  { to: '/gate', label: 'Gate & Access Control', description: 'Access control command center', group: 'ERP Workspaces', icon: ScanLine, tone: 'violet', progress: 66 },
  { to: '/maintenance', label: 'Maintenance Control', description: 'Machine health command center', group: 'ERP Workspaces', icon: Wrench, tone: 'rose', progress: 64 },
  { to: '/masters', label: 'Master Data Center', description: 'Core master command center', group: 'ERP Workspaces', icon: Database, tone: 'cyan', progress: 78 }
]

export default function AdminDashboard() {
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/users').catch(() => ({ data: { data: [] } })),
      api.get('/attendance/delete-audit', { params: { limit: 1 } }).catch(() => ({ data: { total: 0 } }))
    ]).then(([userRes, auditRes]) => {
      const users = userRes.data.data || []
      setStats([
        { label: 'System Users', value: users.length, hint: 'ERP operators', icon: Users, tone: 'blue' },
        { label: 'Active Accounts', value: users.filter(user => user.isActive).length, hint: 'Enabled login', icon: Activity, tone: 'emerald' },
        { label: 'Administrators', value: users.filter(user => user.role === 'ADMIN').length, hint: 'Admin role', icon: ShieldCheck, tone: 'violet' },
        { label: 'Security Events', value: auditRes.data.total || 0, hint: 'Audit records', icon: ShieldAlert, tone: 'rose' },
        { label: 'Workspaces', value: 10, hint: 'ERP areas', icon: BarChart3, tone: 'cyan' }
      ])
      setActivity(users.slice(0, 5).map(user => ({
        label: user.name || user.email,
        detail: `${user.role || 'USER'} - ${user.isActive ? 'ACTIVE' : 'INACTIVE'}`,
        tone: user.isActive ? 'emerald' : 'rose'
      })))
    }).finally(() => setLoading(false))
  }, [])

  return (
    <ModuleCommandDashboard
      title="Admin Control Command Center"
      subtitle="Users, access permissions, audit records, system tasks, and module dashboards."
      eyebrow="System Administration"
      icon={ShieldCheck}
      accent="violet"
      stats={stats}
      links={links}
      activity={activity}
      loading={loading}
      showRail={false}
    />
  )
}
