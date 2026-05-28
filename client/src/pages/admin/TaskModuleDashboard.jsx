import { useEffect, useState } from 'react'
import {
  Activity,
  Briefcase,
  CheckSquare,
  Flag,
  Users,
  Paperclip,
  TrendingUp,
  AlertTriangle
} from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'

const links = [
  { to: '/admin/tasks/all', label: 'All Tasks Board', description: 'Central kanban board for all productivity tracking', group: 'Overview', icon: Activity, tone: 'blue', progress: 100 },
  { to: '/admin/tasks/daily', label: 'Daily Ops', description: 'Daily routine checklist and shift tasks', group: 'Operations', icon: Briefcase, tone: 'emerald', progress: 85 },
  { to: '/admin/tasks/meeting', label: 'Meetings', description: 'Meeting agendas, schedules, and MOM tasks', group: 'Operations', icon: Users, tone: 'violet', progress: 90 },
  { to: '/admin/tasks/legal', label: 'Legal Tasks', description: 'Compliance tracking, legal notices, and deadlines', group: 'Administration', icon: Flag, tone: 'rose', progress: 65 },
  { to: '/admin/tasks/notice', label: 'Notices', description: 'Public notices, memos, and urgent broadcasts', group: 'Administration', icon: Paperclip, tone: 'amber', progress: 75 }
]

export default function TaskModuleDashboard({ hideHeader = false }) {
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [highlights, setHighlights] = useState([])
  const [loading, setLoading] = useState(true)

  const loadStats = () => {
    api.get('/tasks').catch(() => ({ data: { data: [] } })).then((res) => {
      const tasks = res.data.data || []
      const completed = tasks.filter(t => t.status === 'COMPLETED').length
      const active = tasks.filter(t => t.status !== 'COMPLETED').length
      const urgent = tasks.filter(t => t.priority === 'URGENT').length
      const dailyTasks = tasks.filter(t => t.category === 'DAILY')
      const meetingTasks = tasks.filter(t => t.category === 'MEETING')
      const legalTasks = tasks.filter(t => t.category === 'LEGAL')
      const noticeTasks = tasks.filter(t => t.category === 'NOTICE')
      
      setStats([
        { label: 'Total Tasks', value: tasks.length, hint: 'System-wide records', icon: CheckSquare, tone: 'blue' },
        { label: 'Active Work', value: active, hint: 'Currently in progress', icon: Activity, tone: 'emerald' },
        { label: 'Completed', value: completed, hint: 'Successfully closed', icon: TrendingUp, tone: 'cyan' },
        { label: 'Urgent', value: urgent, hint: 'High priority alerts', icon: AlertTriangle, tone: 'rose' },
        { label: 'Daily Ops', value: dailyTasks.length, hint: 'Routine operations', icon: Briefcase, tone: 'amber' },
        { label: 'Legal Records', value: legalTasks.length, hint: 'Compliance items', icon: Flag, tone: 'violet' }
      ])

      setHighlights([
        {
          label: 'Critical Tasks',
          value: urgent > 0 ? `${urgent} Urgent` : 'None',
          detail: urgent > 0 ? 'Urgent tasks require immediate action' : 'All critical queues are clear',
          tone: urgent > 0 ? 'rose' : 'emerald'
        },
        { label: 'Completion Rate', value: tasks.length ? `${Math.round((completed/tasks.length)*100)}%` : '0%', detail: 'Overall task closure metric', tone: 'blue' },
        { label: 'Active Pipeline', value: active, detail: 'Tasks actively being worked on', tone: 'amber' },
        { label: 'Notices', value: noticeTasks.length, detail: 'Public notices and memos', tone: 'violet' }
      ])

      const recentTasks = [...tasks].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5)
      setActivity(recentTasks.map(task => ({
        label: task.title,
        detail: `${task.assignedTo || 'Unassigned'} - ${task.category?.replace('_', ' ') || 'General'}`,
        tone: task.status === 'COMPLETED' ? 'emerald' : task.priority === 'URGENT' ? 'rose' : 'amber'
      })))
    }).finally(() => setLoading(false))
  }

  useEffect(() => {
    loadStats()
  }, [])

  return (
    <ModuleCommandDashboard
      title="Task Management Dashboard"
      subtitle="Daily operations, meetings, legal records, notices, timers, and task activity in one command view."
      eyebrow="Productivity & Tracking"
      icon={CheckSquare}
      accent="blue"
      stats={stats}
      links={links}
      activity={activity}
      highlights={highlights}
      loading={loading}
      hideHeader={hideHeader}
      showRail={false}
      showCalendar={false}
    />
  )
}
