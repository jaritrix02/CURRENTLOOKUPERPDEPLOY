import { useEffect, useState } from 'react'
import { ClipboardList, Factory, FileCog, GitBranch, PackageCheck, PackageMinus, Route, ScanLine, Settings2 } from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'

const links = [
  { to: '/manufacturing/bom', label: 'Recipe / BOM', description: 'Bill of materials and recipe controls', group: 'Planning', icon: FileCog, tone: 'violet', progress: 84 },
  { to: '/manufacturing/work-orders', label: 'Production WO', description: 'Production work order lifecycle', group: 'Planning', icon: ClipboardList, tone: 'blue', progress: 82 },
  { to: '/manufacturing/job-card', label: 'Job Route Card', description: 'Shop floor route and job tracking', group: 'Execution', icon: Route, tone: 'cyan', progress: 72 },
  { to: '/manufacturing/material-issue', label: 'Issue Slip', description: 'Material issue to production', group: 'Execution', icon: PackageMinus, tone: 'amber', progress: 76 },
  { to: '/manufacturing/output', label: 'Output Recording', description: 'Finished/SFG production output entry', group: 'Execution', icon: PackageCheck, tone: 'emerald', progress: 80 },
  { to: '/manufacturing/conversion', label: 'Stock Conversion', description: 'Semi-finished conversion control', group: 'Conversion', icon: GitBranch, tone: 'violet', progress: 66 },
  { to: '/manufacturing/process-qc', label: 'Process QC', description: 'In-process quality checkpoint', group: 'Quality', icon: ScanLine, tone: 'rose', progress: 70 }
]

export default function ManufacturingDashboard({ hideHeader = false }) {
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/manufacturing').catch(() => ({ data: { data: [] } })),
      api.get('/bom').catch(() => ({ data: { data: [] } }))
    ]).then(([woRes, bomRes]) => {
      const workOrders = woRes.data.data || []
      const boms = bomRes.data.data || []
      setStats([
        { label: 'Work Orders', value: workOrders.length, hint: 'Production WO', icon: ClipboardList, tone: 'blue' },
        { label: 'Pending WO', value: workOrders.filter(wo => wo.status === 'PENDING').length, hint: 'Awaiting action', icon: Settings2, tone: 'amber' },
        { label: 'Active WO', value: workOrders.filter(wo => wo.status === 'APPROVED' || wo.status === 'IN_PROGRESS').length, hint: 'Shop floor', icon: Factory, tone: 'emerald' },
        { label: 'Completed', value: workOrders.filter(wo => wo.status === 'COMPLETED').length, hint: 'Closed jobs', icon: PackageCheck, tone: 'violet' },
        { label: 'Total BOMs', value: boms.length, hint: 'Recipes', icon: FileCog, tone: 'cyan' },
        { label: 'Active BOMs', value: boms.filter(bom => bom.isActive).length, hint: 'Enabled', icon: GitBranch, tone: 'emerald' }
      ])

      setActivity(workOrders.slice(0, 5).map(wo => ({
        label: wo.workOrderNo || wo.orderNo || 'Work Order',
        detail: `${wo.status || 'OPEN'} - ${wo.productName || wo.itemName || 'Production'}`,
        tone: wo.status === 'COMPLETED' ? 'emerald' : wo.status === 'PENDING' ? 'amber' : 'blue'
      })))
    }).finally(() => setLoading(false))
  }, [])

  return (
    <ModuleCommandDashboard
      title="Manufacturing Command Center"
      subtitle="Production planning, BOM, work orders, route cards, material issue, and output control."
      eyebrow="Production"
      icon={Factory}
      accent="blue"
      stats={stats}
      links={links}
      activity={activity}
      loading={loading}
      hideHeader={hideHeader}
      showRail={false}
    />
  )
}
