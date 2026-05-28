import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Gauge, Settings, Siren, Wrench } from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'

const links = [
  { to: '/maintenance/machines', label: 'Machine Master', description: 'Machine registry, status, and technical details', group: 'Asset Control', icon: Settings, tone: 'blue', progress: 82 },
  { to: '/maintenance/breakdowns', label: 'Breakdown Reports', description: 'Breakdown logging, repair status, and downtime', group: 'Maintenance Desk', icon: AlertTriangle, tone: 'rose', progress: 74 }
]

export default function MaintenanceDashboard({ hideHeader = false }) {
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/machines').catch(() => ({ data: { data: [] } })),
      api.get('/breakdowns').catch(() => ({ data: { data: [] } }))
    ]).then(([machineRes, breakdownRes]) => {
      const machines = machineRes.data.data || []
      const breakdowns = breakdownRes.data.data || []
      const today = new Date().toISOString().slice(0, 10)

      setStats([
        { label: 'Machines', value: machines.length, hint: 'Asset master', icon: Settings, tone: 'blue' },
        { label: 'Active', value: machines.filter(machine => machine.status === 'ACTIVE').length, hint: 'Running assets', icon: CheckCircle2, tone: 'emerald' },
        { label: 'Maintenance', value: machines.filter(machine => machine.status === 'MAINTENANCE').length, hint: 'Under service', icon: Wrench, tone: 'amber' },
        { label: 'Breakdowns', value: breakdowns.length, hint: 'Reported issues', icon: AlertTriangle, tone: 'rose' },
        { label: 'Open Issues', value: breakdowns.filter(item => item.status === 'OPEN').length, hint: 'Needs action', icon: Siren, tone: 'rose' },
        { label: 'Today Issues', value: breakdowns.filter(item => item.reportedAt?.slice(0, 10) === today).length, hint: 'Current day', icon: Gauge, tone: 'violet' }
      ])

      setActivity(breakdowns.slice(0, 5).map(item => ({
        label: item.machine?.name || item.machineName || 'Breakdown',
        detail: `${item.status || 'OPEN'} - ${item.reason || item.issue || 'Maintenance'}`,
        tone: item.status === 'CLOSED' ? 'emerald' : 'rose'
      })))
    }).finally(() => setLoading(false))
  }, [])

  return (
    <ModuleCommandDashboard
      title="Maintenance Command Center"
      subtitle="Machine health, breakdowns, open issues, downtime visibility, and maintenance action control."
      eyebrow="Maintenance"
      icon={Wrench}
      accent="rose"
      stats={stats}
      links={links}
      activity={activity}
      loading={loading}
      hideHeader={hideHeader}
      showRail={false}
    />
  )
}
