import { useEffect, useState } from 'react'
import { DoorOpen, IdCard, LogIn, LogOut, PackageCheck, PackageMinus, Shield, Truck } from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'

const links = [
  { to: '/gate/inward', label: 'Material Inward', description: 'Incoming material gate entry', group: 'Material Gate', icon: LogIn, tone: 'emerald', progress: 84 },
  { to: '/gate/outward', label: 'Material Outward', description: 'Outgoing material gate pass', group: 'Material Gate', icon: LogOut, tone: 'amber', progress: 72 },
  { to: '/gate/visitor', label: 'Visitor Register', description: 'Visitor gate pass and approval', group: 'Access Gate', icon: DoorOpen, tone: 'blue', progress: 78 },
  { to: '/gate/employee', label: 'Employee Gate Pass', description: 'Employee exit/return authorization', group: 'Access Gate', icon: IdCard, tone: 'violet', progress: 76 }
]

export default function GateDashboard({ hideHeader = false }) {
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/gate-pass').catch(() => ({ data: { data: [] } })),
      api.get('/gatepass').catch(() => ({ data: { data: [] } })),
      api.get('/visitor-gate-passes').catch(() => ({ data: { data: [] } }))
    ]).then(([materialRes, empRes, visitorRes]) => {
      const material = materialRes.data.data || []
      const employeePasses = empRes.data.data || []
      const visitors = visitorRes.data.data || []
      const today = new Date().toISOString().slice(0, 10)

      setStats([
        { label: 'Material Passes', value: material.length, hint: 'Gate records', icon: Truck, tone: 'blue' },
        { label: 'Today Inward', value: material.filter(item => item.date?.slice(0, 10) === today).length, hint: 'Current day', icon: PackageCheck, tone: 'emerald' },
        { label: 'Employee Passes', value: employeePasses.length, hint: 'Personnel gate', icon: IdCard, tone: 'violet' },
        { label: 'Today Passes', value: employeePasses.filter(item => item.date?.slice(0, 10) === today).length, hint: 'Current day', icon: DoorOpen, tone: 'cyan' },
        { label: 'Visitors', value: visitors.length, hint: 'Visitor pass', icon: Shield, tone: 'amber' },
        { label: 'Personal Passes', value: employeePasses.filter(item => item.passType === 'PERSONAL').length, hint: 'Personal exits', icon: PackageMinus, tone: 'rose' }
      ])

      setActivity([...employeePasses, ...visitors].slice(0, 5).map(item => ({
        label: item.employee?.name || item.visitorName || item.name || 'Gate Pass',
        detail: `${item.status || item.passType || 'OPEN'} - ${item.reason || item.purpose || 'Movement'}`,
        tone: item.status === 'APPROVED' ? 'emerald' : item.status === 'DECLINED' ? 'rose' : 'amber'
      })))
    }).finally(() => setLoading(false))
  }, [])

  return (
    <ModuleCommandDashboard
      title="Gate Control Command Center"
      subtitle="Material inward/outward, visitors, employee gate passes, and access movement control."
      eyebrow="Gate Entry"
      icon={Shield}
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
