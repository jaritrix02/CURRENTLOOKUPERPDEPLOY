import { useEffect, useState } from 'react'
import { BadgeCheck, ClipboardCheck, FileCheck2, Gauge, Link2, Microscope, ScanLine, ShieldCheck, Trophy } from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'

const links = [
  { to: '/qc/incoming-inspection', label: 'Incoming Inspection', description: 'Material verification, approval, and certificate print', group: 'Inspection', icon: FileCheck2, tone: 'emerald', progress: 80 },
  { to: '/qc/semi-finished', label: 'SFG Quality', description: 'Semi-finished goods quality control', group: 'Inspection', icon: ScanLine, tone: 'cyan', progress: 72 },
  { to: '/qc/process', label: 'In-Process QC', description: 'Production stage inspection', group: 'Inspection', icon: Gauge, tone: 'violet', progress: 76 },
  { to: '/qc/final', label: 'Final Inspection', description: 'Finished goods inspection and release', group: 'Release', icon: Trophy, tone: 'emerald', progress: 84 },
  { to: '/qc/parameters', label: 'QC Parameter Master', description: 'Reusable inspection parameter setup', group: 'Control', icon: ClipboardCheck, tone: 'blue', progress: 68 },
  { to: '/qc/item-standards', label: 'Item QC Standard', description: 'Item-wise parameter and standard values', group: 'Control', icon: Link2, tone: 'violet', progress: 68 }
]

export default function QCDashboard({ hideHeader = false }) {
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/qc').catch(() => ({ data: { data: [] } })),
      api.get('/qc/parameters').catch(() => ({ data: { data: [] } }))
    ]).then(([qcRes, paramRes]) => {
      const reports = qcRes.data.data || []
      const params = paramRes.data.data || []
      const passed = reports.filter(report => report.passOrFail).length
      const failed = reports.length - passed
      const passRate = reports.length ? Math.round((passed / reports.length) * 100) : 0

      setStats([
        { label: 'Total Reports', value: reports.length, hint: 'QC register', icon: Microscope, tone: 'blue' },
        { label: 'Passed', value: passed, hint: 'Accepted lots', icon: BadgeCheck, tone: 'emerald' },
        { label: 'Failed', value: failed, hint: 'Rejected alerts', icon: ShieldCheck, tone: 'rose' },
        { label: 'Pass Rate', value: `${passRate}%`, hint: 'Quality index', icon: Gauge, tone: passRate >= 80 ? 'emerald' : 'amber' },
        { label: 'Incoming Checks', value: reports.filter(report => report.stage === 'RAW').length, hint: 'Incoming inspection', icon: FileCheck2, tone: 'amber' },
        { label: 'Parameters', value: params.length, hint: 'QC masters', icon: ClipboardCheck, tone: 'violet' }
      ])

      setActivity(reports.slice(0, 5).map(report => ({
        label: report.reportNo || report.itemName || 'QC Report',
        detail: `${report.stage || 'QC'} - ${report.passOrFail ? 'PASSED' : 'FAILED'}`,
        tone: report.passOrFail ? 'emerald' : 'rose'
      })))
    }).finally(() => setLoading(false))
  }, [])

  return (
    <ModuleCommandDashboard
      title="Quality Command Center"
      subtitle="Raw material, SFG, in-process, final inspection, and QC parameter control."
      eyebrow="Quality Control"
      icon={Microscope}
      accent="emerald"
      stats={stats}
      links={links}
      activity={activity}
      loading={loading}
      hideHeader={hideHeader}
      showRail={false}
    />
  )
}
