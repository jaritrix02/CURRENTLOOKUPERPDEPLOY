import { useEffect, useState } from 'react'
import { CheckSquare, ClipboardCheck, Lightbulb, ShieldCheck, Sparkles } from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'

const links = [
  { to: '/ci/checklists', label: 'Checklists', description: 'Audit, routine checks, and completion tracking', group: 'Lean Control', icon: CheckSquare, tone: 'blue', progress: 76 },
  { to: '/ci/kaizens', label: 'Kaizen Records', description: 'Improvement ideas and approval workflow', group: 'Improvement', icon: Lightbulb, tone: 'amber', progress: 82 },
  { to: '/ci/pokayokes', label: 'Poka-Yoke', description: 'Mistake-proofing controls and records', group: 'Improvement', icon: ShieldCheck, tone: 'emerald', progress: 68 }
]

export default function CIDashboard() {
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/ci/checklists').catch(() => ({ data: { data: [] } })),
      api.get('/ci/kaizens').catch(() => ({ data: { data: [] } })),
      api.get('/ci/pokayokes').catch(() => ({ data: { data: [] } }))
    ]).then(([checkRes, kaizenRes, pokaRes]) => {
      const checklists = checkRes.data.data || []
      const kaizens = kaizenRes.data.data || []
      const pokayokes = pokaRes.data.data || []
      setStats([
        { label: 'Checklists', value: checklists.length, hint: 'Control checks', icon: ClipboardCheck, tone: 'blue' },
        { label: 'Kaizens', value: kaizens.length, hint: 'Improvements', icon: Lightbulb, tone: 'amber' },
        { label: 'Approved', value: kaizens.filter(item => item.status === 'APPROVED').length, hint: 'Authorized ideas', icon: Sparkles, tone: 'emerald' },
        { label: 'Pending', value: kaizens.filter(item => item.status === 'PENDING').length, hint: 'Needs review', icon: Lightbulb, tone: 'violet' },
        { label: 'Poka-Yokes', value: pokayokes.length, hint: 'Error proofing', icon: ShieldCheck, tone: 'emerald' }
      ])
      setActivity(kaizens.slice(0, 5).map(item => ({
        label: item.title || item.idea || 'Kaizen',
        detail: item.status || 'PENDING',
        tone: item.status === 'APPROVED' ? 'emerald' : 'amber'
      })))
    }).finally(() => setLoading(false))
  }, [])

  return (
    <ModuleCommandDashboard
      title="Continuous Improvement Command Center"
      subtitle="Checklists, kaizen records, poka-yoke controls, approvals, and improvement tracking."
      eyebrow="Optimization"
      icon={Lightbulb}
      accent="amber"
      stats={stats}
      links={links}
      activity={activity}
      loading={loading}
      showRail={false}
    />
  )
}
