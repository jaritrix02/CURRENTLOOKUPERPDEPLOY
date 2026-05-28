import { useEffect, useState } from 'react'
import { BadgeIndianRupee, Calculator, FileSpreadsheet, Gauge, Layers3, Scale, TrendingUp } from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'
import { socket } from '../../services/socket'

const money = (value) => `Rs. ${Number(value || 0).toLocaleString('en-IN')}`

const links = [
  { to: '/costing/jobs', label: 'Costing Register', description: 'Saved drawings, material weights, and set cost', group: 'Costing Desk', icon: FileSpreadsheet, tone: 'cyan', progress: 82 },
  { to: '/costing/jobs', label: 'Weight Calculator', description: 'Piece-wise weight and sheet utilization', group: 'Costing Desk', icon: Scale, tone: 'emerald', progress: 74 },
  { to: '/costing/jobs', label: 'Material Analysis', description: 'Material consumption and cost visibility', group: 'Analysis', icon: Layers3, tone: 'amber', progress: 68 },
  { to: '/costing/jobs', label: 'Cost Review', description: 'Set cost, average cost, and department breakdown', group: 'Analysis', icon: BadgeIndianRupee, tone: 'violet', progress: 72 }
]

export default function CostingDashboard() {
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await api.get('/dashboard/costing')
      const data = res.data.data || {}
      const overview = data.overview || {}
      const recentJobs = data.lists?.recentJobs || []
      setStats([
        { label: 'Total Jobs', value: overview.totalJobs || 0, hint: 'Saved costings', icon: Calculator, tone: 'cyan' },
        { label: 'Set Cost', value: money(overview.totalSetCost), hint: 'All jobs', icon: BadgeIndianRupee, tone: 'amber' },
        { label: 'Total Weight', value: `${overview.totalWeight || 0} kg`, hint: 'Computed output', icon: Scale, tone: 'emerald' },
        { label: 'Average Cost', value: money(overview.averageSetCost), hint: 'Per drawing', icon: TrendingUp, tone: 'violet' },
        { label: 'Utilization', value: `${overview.avgUtilization || 0}%`, hint: 'Sheet usage', icon: Gauge, tone: 'blue' },
        { label: 'Line Items', value: overview.totalLineItems || 0, hint: 'Cost rows', icon: Layers3, tone: 'cyan' }
      ])
      setActivity(recentJobs.slice(0, 5).map(job => ({
        label: job.drawingNo || 'Costing Job',
        detail: `${job.departmentType || 'Dept'} - ${money(job.totalSetCost)}`,
        tone: 'cyan'
      })))
    } catch (error) {
      setStats([])
      setActivity([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    socket.on('costing:updated', loadData)
    return () => socket.off('costing:updated', loadData)
  }, [])

  return (
    <ModuleCommandDashboard
      title="Costing Command Center"
      subtitle="Weight calculation, set costing, material analysis, utilization, and costing register."
      eyebrow="Costing & Modeling"
      icon={Calculator}
      accent="cyan"
      stats={stats}
      links={links}
      activity={activity}
      loading={loading}
      showRail={false}
    />
  )
}
