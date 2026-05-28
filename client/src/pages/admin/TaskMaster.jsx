import { useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Activity,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Clock3,
  Download,
  Edit3,
  Flag,
  FolderKanban,
  Layers3,
  MoreHorizontal,
  Paperclip,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Square,
  Trash2,
  Users,
} from 'lucide-react'
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, addMonths, subMonths, differenceInSeconds } from 'date-fns'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { ExcelFilter, Modal, RecordPagination, SearchableSelect, Spinner, useRecordPagination } from '../../components/ui'
import { usePermissions } from '../../hooks/usePermissions'

const categoryTabs = [
  { value: 'ALL', label: 'All Boards', icon: FolderKanban },
  { value: 'DAILY', label: 'Daily Ops', icon: Briefcase },
  { value: 'MEETING', label: 'Meetings', icon: Users },
  { value: 'LEGAL', label: 'Legal', icon: Flag },
  { value: 'NOTICE', label: 'Notices', icon: Paperclip }
]

const boardColumns = [
  { key: 'READY', label: 'Ready To Design', color: 'cyan', accent: 'from-cyan-400 to-sky-500' },
  { key: 'IN_PROGRESS', label: 'In Progress', color: 'violet', accent: 'from-violet-500 to-fuchsia-500' },
  { key: 'FINAL_REVIEW', label: 'Final Review', color: 'pink', accent: 'from-pink-500 to-rose-500' },
  { key: 'COMPLETED', label: 'Completed', color: 'emerald', accent: 'from-emerald-400 to-teal-500' }
]

const columnDotColors = {
  READY: 'text-cyan-300',
  IN_PROGRESS: 'text-violet-300',
  FINAL_REVIEW: 'text-pink-300',
  COMPLETED: 'text-emerald-300'
}

const priorityStyles = {
  LOW: 'text-cyan-700 bg-cyan-50 border-cyan-200 dark:text-cyan-200 dark:bg-cyan-500/10 dark:border-cyan-400/20',
  NORMAL: 'text-slate-700 bg-slate-100 border-slate-200 dark:text-slate-200 dark:bg-slate-500/10 dark:border-slate-400/20',
  HIGH: 'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-200 dark:bg-amber-500/10 dark:border-amber-400/20',
  URGENT: 'text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-200 dark:bg-rose-500/10 dark:border-rose-400/20'
}

const emptyForm = () => ({
  title: '',
  description: '',
  date: format(new Date(), 'yyyy-MM-dd'),
  category: 'DAILY',
  priority: 'NORMAL',
  completion: 0,
  assignedTo: '',
  deadline: '',
  estimatedHours: 0
})

const toDateInput = (value) => {
  if (!value) return ''
  return String(value).split('T')[0]
}

const initials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'NA'
  return parts.slice(0, 2).map(part => part[0]).join('').toUpperCase()
}

const formatTimer = (seconds = 0) => {
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600).toString().padStart(2, '0')
  const minutes = Math.floor((total % 3600) / 60).toString().padStart(2, '0')
  const secs = (total % 60).toString().padStart(2, '0')
  return `${hours}:${minutes}:${secs}`
}

const cardClass = 'rounded-[22px] border border-slate-200/80 bg-white/90 shadow-[0_20px_70px_rgba(15,23,42,0.10)] backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90 dark:shadow-[0_24px_80px_rgba(0,0,0,0.42)]'
const innerCardClass = 'rounded-2xl border border-slate-200/80 bg-slate-50/90 dark:border-white/10 dark:bg-[#0d121b]'
const softControlClass = 'border border-slate-200/80 bg-white/80 text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200'

export default function TaskMaster() {
  const { canWrite, canExecute, canExport, canDeleteSingle } = usePermissions('admin_tasks')
  const { categoryParam } = useParams()
  const navigate = useNavigate()
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [showModal, setShowModal] = useState(false)
  const [editTask, setEditTask] = useState(null)
  const [employees, setEmployees] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('ALL')
  const [taskFilterIds, setTaskFilterIds] = useState(null)
  const [priorityFilter, setPriorityFilter] = useState(null)
  const [statusFilter, setStatusFilter] = useState(null)
  const [assigneeFilter, setAssigneeFilter] = useState(null)
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    if (categoryParam) {
      const mapped = categoryParam.toUpperCase()
      if (categoryTabs.some(c => c.value === mapped)) {
        setActiveCategory(mapped)
      } else if (mapped === 'ALL') {
        setActiveCategory('ALL')
      }
    }
  }, [categoryParam])

  const loadData = async () => {
    setLoading(true)
    try {
      const [tasksRes, empRes] = await Promise.all([
        api.get('/tasks', {
          params: {
            start: format(startOfMonth(currentMonth), 'yyyy-MM-dd'),
            end: format(endOfMonth(currentMonth), 'yyyy-MM-dd')
          }
        }),
        api.get('/employees?minimal=true')
      ])
      setTasks(tasksRes.data?.data || [])
      setEmployees(empRes.data?.data || [])
    } catch (error) {
      toast.error('Task data load failed')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [currentMonth])

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const getTaskSeconds = (task) => {
    const base = Number(task.totalSeconds || 0)
    if (!task.timerActive || !task.timerStart) return base
    return base + differenceInSeconds(now, new Date(task.timerStart))
  }

  const filteredTasks = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return tasks.filter(task => {
      const matchesCategory = activeCategory === 'ALL' || task.category === activeCategory
      const haystack = [
        task.title,
        task.description,
        task.assignedTo,
        task.category,
        task.priority,
        task.status
      ].filter(Boolean).join(' ').toLowerCase()
      const matchesPriority = priorityFilter === null || priorityFilter.includes(task.priority || 'NORMAL')
      const matchesStatus = statusFilter === null || statusFilter.includes(task.status || 'PENDING')
      const matchesAssignee = assigneeFilter === null || assigneeFilter.includes(task.assignedTo || 'Unassigned')
      const matchesRecord = taskFilterIds === null || taskFilterIds.includes(task.id)
      return matchesCategory && (!needle || haystack.includes(needle)) && matchesPriority && matchesStatus && matchesAssignee && matchesRecord
    })
  }, [tasks, query, activeCategory, priorityFilter, statusFilter, assigneeFilter, taskFilterIds])

  const taskOptions = useMemo(() => tasks.map(task => ({ label: `${task.title || 'Task'} - ${task.assignedTo || 'Unassigned'}`, value: task.id })), [tasks])
  const assigneeOptions = useMemo(() => Array.from(new Set(tasks.map(task => task.assignedTo || 'Unassigned'))).map(name => ({ label: name, value: name })), [tasks])
  const priorityOptions = useMemo(() => Array.from(new Set(tasks.map(task => task.priority || 'NORMAL'))).map(priority => ({ label: priority, value: priority })), [tasks])
  const statusOptions = useMemo(() => Array.from(new Set(tasks.map(task => task.status || 'PENDING'))).map(status => ({ label: status, value: status })), [tasks])
  const taskPagination = useRecordPagination(filteredTasks, {
    resetKey: JSON.stringify({ query, activeCategory, taskFilterIds, priorityFilter, statusFilter, assigneeFilter })
  })

  const resetRegisterFilters = () => {
    setQuery('')
    setTaskFilterIds(null)
    setPriorityFilter(null)
    setStatusFilter(null)
    setAssigneeFilter(null)
  }

  const boardTasks = useMemo(() => {
    return boardColumns.reduce((acc, column) => {
      acc[column.key] = []
      return acc
    }, {})
  }, [])

  const getColumnKey = (task) => {
    if (task.status === 'COMPLETED' || Number(task.completion) >= 100) return 'COMPLETED'
    if (task.status === 'IN_PROGRESS' || task.timerActive) return 'IN_PROGRESS'
    if (Number(task.completion) >= 70) return 'FINAL_REVIEW'
    return 'READY'
  }

  const groupedTasks = useMemo(() => {
    const groups = { ...boardTasks }
    filteredTasks.forEach(task => {
      groups[getColumnKey(task)].push(task)
    })
    return groups
  }, [filteredTasks, boardTasks])

  const monthDays = useMemo(() => {
    return eachDayOfInterval({ start: startOfMonth(currentMonth), end: endOfMonth(currentMonth) })
  }, [currentMonth])

  const stats = useMemo(() => {
    const completed = tasks.filter(task => task.status === 'COMPLETED').length
    const urgent = tasks.filter(task => task.priority === 'URGENT').length
    const active = tasks.filter(task => task.timerActive || task.status === 'IN_PROGRESS').length
    const totalSeconds = tasks.reduce((sum, task) => sum + getTaskSeconds(task), 0)
    const completion = tasks.length ? Math.round((completed / tasks.length) * 100) : 0
    return { completed, urgent, active, totalSeconds, completion }
  }, [tasks, now])

  const assigneeStats = useMemo(() => {
    const map = new Map()
    tasks.forEach(task => {
      const key = task.assignedTo || 'Unassigned'
      const current = map.get(key) || { name: key, seconds: 0, tasks: 0 }
      current.seconds += getTaskSeconds(task)
      current.tasks += 1
      map.set(key, current)
    })
    return Array.from(map.values()).sort((a, b) => b.seconds - a.seconds || b.tasks - a.tasks).slice(0, 5)
  }, [tasks, now])

  const todayTasks = useMemo(() => {
    const todayKey = format(new Date(), 'yyyy-MM-dd')
    return tasks.filter(task => toDateInput(task.date) === todayKey)
  }, [tasks])

  const recentActivity = useMemo(() => {
    return [...tasks]
      .sort((a, b) => new Date(b.updatedAt || b.createdAt || b.date) - new Date(a.updatedAt || a.createdAt || a.date))
      .slice(0, 5)
  }, [tasks])

  const pageCategory = categoryTabs.find(tab => tab.value === activeCategory) || categoryTabs[0]
  const pageTitle = activeCategory === 'ALL' ? 'Task Management Dashboard' : `${pageCategory.label} Tasks`
  const pageSubtitle = activeCategory === 'ALL'
    ? 'Projects, daily work, meetings, notices, timers, and task activity in one command view.'
    : `Assigned task records, status, deadlines, and progress for ${pageCategory.label}.`

  const openCreateModal = () => {
    setEditTask(null)
    setForm(emptyForm())
    setShowModal(true)
  }

  const openEditModal = (task) => {
    setEditTask(task)
    setForm({
      title: task.title || '',
      description: task.description || '',
      date: toDateInput(task.date),
      category: task.category || 'DAILY',
      priority: task.priority || 'NORMAL',
      completion: Number(task.completion || 0),
      assignedTo: task.assignedTo || '',
      deadline: toDateInput(task.deadline),
      estimatedHours: Number(task.estimatedHours || 0)
    })
    setShowModal(true)
  }

  const handleSubmit = async () => {
    const completion = Number(form.completion || 0)
    const payload = {
      ...form,
      title: form.title.trim(),
      description: form.description.trim(),
      completion,
      estimatedHours: Number(form.estimatedHours || 0),
      deadline: form.deadline || null,
      status: completion >= 100 ? 'COMPLETED' : completion > 0 ? 'IN_PROGRESS' : 'PENDING'
    }

    if (!payload.title) {
      toast.error('Task title is required')
      return
    }

    try {
      if (editTask) {
        await api.put(`/tasks/${editTask.id}`, payload)
        toast.success('Task updated')
      } else {
        await api.post('/tasks', payload)
        toast.success('Task added')
      }
      setShowModal(false)
      setEditTask(null)
      await loadData()
    } catch (error) {
      toast.error('Error saving task')
    }
  }

  const toggleTimer = async (id) => {
    try {
      await api.put(`/tasks/${id}`, { toggleTimer: true })
      await loadData()
    } catch (error) {
      toast.error('Timer error')
    }
  }

  const deleteTask = async (id) => {
    if (!confirm('Delete this task?')) return
    try {
      await api.delete(`/tasks/${id}`)
      toast.success('Task deleted')
      setShowModal(false)
      setEditTask(null)
      await loadData()
    } catch (error) {
      toast.error('Error deleting task')
    }
  }

  const exportExcel = () => {
    const headers = ['Date', 'Title', 'Category', 'Priority', 'Status', 'Completion %', 'Assigned To', 'Deadline', 'Estimated Hours']
    const rows = tasks.map(task => [
      toDateInput(task.date),
      task.title,
      task.category,
      task.priority,
      task.status,
      task.completion,
      task.assignedTo || '',
      toDateInput(task.deadline),
      task.estimatedHours || 0
    ])
    const csvContent = [headers, ...rows].map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Tasks_${format(currentMonth, 'MMM_yyyy')}.csv`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  const MiniAvatar = ({ name, index = 0 }) => (
    <div
      className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-slate-900 text-[9px] font-black text-white shadow-lg dark:border-white/15 dark:bg-slate-800"
      style={{ marginLeft: index ? '-8px' : 0 }}
    >
      {initials(name)}
    </div>
  )

  const TaskCard = ({ task }) => {
    const seconds = getTaskSeconds(task)
    return (
      <article className="group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_14px_40px_rgba(15,23,42,0.08)] transition-colors duration-200 hover:border-blue-300/70 hover:bg-slate-50 dark:border-white/10 dark:bg-[#10141d] dark:shadow-[0_16px_40px_rgba(0,0,0,0.35)] dark:hover:border-white/20 dark:hover:bg-[#131925]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="truncate text-sm font-black uppercase text-slate-950 dark:text-white">{task.title}</h4>
            <p className="mt-1 line-clamp-2 text-xs font-semibold leading-5 text-slate-500 dark:text-slate-500">
              {task.description || 'No description'}
            </p>
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={() => openEditModal(task)}
              className="rounded-xl border border-slate-200/80 bg-white/80 p-2 text-slate-500 transition hover:border-violet-400/50 hover:text-slate-950 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-white"
              title="Edit task"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className={`rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${priorityStyles[task.priority] || priorityStyles.NORMAL}`}>
            <Flag className="mr-1 inline h-3 w-3" />
            {task.priority}
          </span>
          <span className="rounded-full border border-slate-200/80 bg-white/80 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            {task.category}
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 text-[11px] font-bold text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5 text-cyan-300" />
            {format(new Date(task.date), 'dd MMM')}
            {task.deadline ? ` - ${format(new Date(task.deadline), 'dd MMM')}` : ''}
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono">
            <Clock3 className="h-3.5 w-3.5 text-violet-300" />
            {formatTimer(seconds)}
          </span>
        </div>

        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-violet-500 to-pink-500"
            style={{ width: `${Math.min(100, Number(task.completion || 0))}%` }}
          />
        </div>

        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center">
            <MiniAvatar name={task.assignedTo || 'Unassigned'} />
            <div className="ml-2 min-w-0">
              <p className="max-w-[130px] truncate text-[11px] font-black uppercase text-slate-800 dark:text-slate-200">{task.assignedTo || 'Unassigned'}</p>
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-600">Est. {task.estimatedHours || 0}h</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canExecute && (
              <button
                type="button"
                onClick={() => toggleTimer(task.id)}
                className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${task.timerActive ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-100' : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-400/20 dark:bg-emerald-500/10 dark:text-emerald-200 dark:hover:bg-emerald-500/20'}`}
                title={task.timerActive ? 'Stop timer' : 'Start timer'}
              >
                {task.timerActive ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              </button>
            )}
            {canWrite && (
              <button
                type="button"
                onClick={() => openEditModal(task)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-500 transition hover:border-cyan-500/40 hover:text-slate-950 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-cyan-300/40 dark:hover:text-white"
                title="Edit task"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </article>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-10 text-slate-950 dark:bg-[#0b1018] dark:text-white">
      <div className="mx-auto max-w-[1720px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-5 border-b border-slate-200/80 pb-6 dark:border-white/10 xl:flex-row xl:items-end xl:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200/80 bg-white/80 text-violet-600 shadow-xl dark:border-white/10 dark:bg-white/5 dark:text-violet-200">
              <Layers3 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.32em] text-violet-600 dark:text-violet-300">Operations Board</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-950 dark:text-white sm:text-3xl">{pageTitle}</h1>
              <p className="mt-1 max-w-2xl text-sm font-medium text-slate-500 dark:text-slate-400">{pageSubtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {canExport && (
              <button
                type="button"
                onClick={exportExcel}
                className="inline-flex h-11 items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/80 px-5 text-sm font-black text-slate-700 transition hover:border-blue-300 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:border-cyan-300/40 dark:hover:bg-white/10"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </button>
            )}
            {canWrite && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex h-11 items-center gap-2 rounded-2xl bg-blue-600 px-6 text-sm font-black text-white shadow-[0_12px_35px_rgba(37,99,235,0.35)] transition hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
                Add Task
              </button>
            )}
          </div>
        </div>

        <div className="grid gap-5 xl:grid-cols-[310px_minmax(520px,1fr)_340px]">
          <aside className={`${cardClass} p-5`}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-950 dark:text-white">Projects</h2>
              {canWrite && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200/80 bg-white/80 text-slate-600 transition hover:bg-violet-600 hover:text-white dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                  title="Add task"
                >
                  <Plus className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="mt-5 flex gap-3 overflow-x-auto pb-1 xl:flex-wrap">
              {categoryTabs.slice(1).map(tab => {
                const TabIcon = tab.icon
                const count = tasks.filter(task => task.category === tab.value).length
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => navigate(`/admin/tasks/${tab.value.toLowerCase()}`)}
                    className={`min-w-[82px] rounded-2xl border p-3 text-left transition ${activeCategory === tab.value ? 'border-violet-500/50 bg-violet-50 dark:border-violet-400/50 dark:bg-violet-500/15' : 'border-slate-200/80 bg-white/80 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10'}`}
                  >
                    <TabIcon className="h-5 w-5 text-violet-300" />
                    <span className="mt-2 block truncate text-[11px] font-black uppercase text-slate-700 dark:text-slate-300">{tab.label}</span>
                    <span className="mt-1 block text-[10px] font-bold text-slate-500 dark:text-slate-600">{count} tasks</span>
                  </button>
                )
              })}
            </div>

            <div className="mt-7">
              <p className="text-[10px] font-black uppercase tracking-[0.28em] text-slate-500">Overview</p>
              <div className={`${innerCardClass} mt-3 p-4`}>
                <button
                  type="button"
                  onClick={() => navigate('/admin/tasks/all')}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200/80 bg-white/80 px-4 py-3 text-left text-sm font-black text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-100"
                >
                  Project Board
                  <ChevronRight className="h-4 w-4 rotate-90 text-slate-500" />
                </button>
                <div className="mt-4 space-y-3">
                  {boardColumns.map(column => (
                    <div key={column.key} className="flex items-center justify-between text-sm">
                      <span className="inline-flex items-center gap-2 font-bold text-slate-600 dark:text-slate-400">
                        <CircleDot className={`h-3.5 w-3.5 ${columnDotColors[column.key]}`} />
                        {column.label}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-600 dark:bg-white/5 dark:text-slate-300">
                        {groupedTasks[column.key]?.length || 0}
                      </span>
                    </div>
                  ))}
                </div>
                {canWrite && (
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="mt-4 text-sm font-black text-violet-600 transition hover:text-violet-700 dark:text-violet-300 dark:hover:text-violet-100"
                  >
                    + Create New Board
                  </button>
                )}
              </div>
            </div>

            <div className={`${innerCardClass} mt-5 p-4 text-center`}>
              <div className={`mx-auto flex h-20 w-24 items-center justify-center rounded-2xl ${softControlClass}`}>
                <Share2 className="h-7 w-7 text-slate-500" />
              </div>
              <p className="mt-4 text-sm font-bold text-slate-600 dark:text-slate-300">Direct sharing of task status for quicker reviews.</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {canWrite && <button type="button" onClick={openCreateModal} className="rounded-xl bg-violet-600 px-3 py-2 text-xs font-black text-white">Share Now</button>}
                <button type="button" className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs font-black text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">Learn More</button>
              </div>
            </div>
          </aside>

          <main className="min-w-0 space-y-5">
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                { label: 'Monthly Target', value: `${stats.completion}%`, sub: `${stats.completed}/${tasks.length || 0} done`, icon: CheckCircle2, color: 'text-emerald-300' },
                { label: 'Active Focus', value: stats.active, sub: 'Live work', icon: Activity, color: 'text-cyan-300' },
                { label: 'Critical Notices', value: stats.urgent, sub: 'Urgent tasks', icon: Flag, color: 'text-amber-300' },
                { label: 'Tracked Time', value: formatTimer(stats.totalSeconds), sub: 'This month', icon: Clock3, color: 'text-violet-300' }
              ].map(item => {
                const ItemIcon = item.icon
                return (
                  <div key={item.label} className={`${cardClass} p-5`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[10px] font-black uppercase tracking-[0.24em] text-slate-500">{item.label}</p>
                        <p className="mt-2 truncate text-2xl font-black text-slate-950 dark:text-white">{item.value}</p>
                        <p className="mt-1 truncate text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-600">{item.sub}</p>
                      </div>
                      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${softControlClass}`}>
                        <ItemIcon className={`h-5 w-5 ${item.color}`} />
                      </div>
                    </div>
                  </div>
                )
              })}
            </section>

            <section className={`${cardClass} record-table-card overflow-hidden`}>
              <div className="flex flex-col gap-3 border-b border-slate-200/80 p-4 dark:border-white/10 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.28em] text-cyan-600 dark:text-cyan-300">Assigned Records</p>
                  <h2 className="mt-1 text-xl font-black text-slate-950 dark:text-white">{pageCategory.label} Assignment Register</h2>
                </div>
                <div className="relative w-full max-w-sm">
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    className="h-11 w-full rounded-2xl border border-slate-200/80 bg-white/90 pl-11 pr-4 text-sm font-bold text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-blue-500/70 dark:border-white/10 dark:bg-[#0d121b] dark:text-white dark:placeholder:text-slate-600 dark:focus:border-violet-400/50"
                    placeholder="Search assigned records..."
                  />
                </div>
              </div>

              <div className="record-filter-card grid grid-cols-1 gap-4 border-b border-slate-200/80 p-4 dark:border-white/10 md:grid-cols-2 xl:grid-cols-5">
                <ExcelFilter
                  label="Task Records"
                  options={taskOptions}
                  value={taskFilterIds}
                  onChange={setTaskFilterIds}
                  placeholder="All Tasks"
                />
                <ExcelFilter
                  label="Assigned To"
                  options={assigneeOptions}
                  value={assigneeFilter}
                  onChange={setAssigneeFilter}
                  placeholder="All Assignees"
                />
                <ExcelFilter
                  label="Priority"
                  options={priorityOptions}
                  value={priorityFilter}
                  onChange={setPriorityFilter}
                  placeholder="All Priority"
                />
                <ExcelFilter
                  label="Status"
                  options={statusOptions}
                  value={statusFilter}
                  onChange={setStatusFilter}
                  placeholder="All Status"
                />
                <div className="flex items-end">
                  <button type="button" onClick={resetRegisterFilters} className="btn-secondary h-[42px] w-full">
                    <RotateCcw className="h-4 w-4" /> Reset
                  </button>
                </div>
              </div>

              <div className="custom-scrollbar max-h-[340px] overflow-auto" data-horizontal-scroll="true">
                <table className="min-w-[980px] w-full text-left">
                  <thead className="sticky top-0 z-10 bg-slate-100/95 text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:bg-[#111722]/95 dark:text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-black">Task</th>
                      <th className="px-4 py-3 font-black">Assigned To</th>
                      <th className="px-4 py-3 font-black">Date</th>
                      <th className="px-4 py-3 font-black">Deadline</th>
                      <th className="px-4 py-3 font-black">Priority</th>
                      <th className="px-4 py-3 font-black">Status</th>
                      <th className="px-4 py-3 font-black">Progress</th>
                      <th className="px-4 py-3 text-right font-black">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
                    {taskPagination.pageRecords.map(task => (
                      <tr key={task.id} data-record-id={task.id} className="bg-white/70 text-sm font-bold text-slate-700 dark:bg-[#10141d]/70 dark:text-slate-200">
                        <td className="px-4 py-3">
                          <div className="max-w-[260px]">
                            <p className="truncate font-black uppercase text-slate-950 dark:text-white">{task.title}</p>
                            <p className="mt-1 line-clamp-1 text-[11px] font-semibold text-slate-500 dark:text-slate-500">{task.description || 'No description'}</p>
                          </div>
                        </td>
                        <td className="px-4 py-3">{task.assignedTo || 'Unassigned'}</td>
                        <td className="px-4 py-3">{toDateInput(task.date) || '-'}</td>
                        <td className="px-4 py-3">{toDateInput(task.deadline) || '-'}</td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full border px-2.5 py-1 text-[10px] font-black uppercase ${priorityStyles[task.priority] || priorityStyles.NORMAL}`}>{task.priority || 'NORMAL'}</span>
                        </td>
                        <td className="px-4 py-3">{task.status || 'PENDING'}</td>
                        <td className="px-4 py-3">
                          <div className="flex min-w-[120px] items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                              <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500" style={{ width: `${Math.min(100, Number(task.completion || 0))}%` }} />
                            </div>
                            <span className="text-xs font-black">{task.completion || 0}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditModal(task)}
                            className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3 text-xs font-black text-slate-700 transition hover:border-cyan-500/40 hover:text-slate-950 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-cyan-300/40"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!filteredTasks.length && (
                      <tr>
                        <td colSpan={8} className="px-4 py-12 text-center text-xs font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-600">
                          No assigned task records found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <RecordPagination
                page={taskPagination.page}
                totalRecords={taskPagination.totalRecords}
                pageSize={taskPagination.pageSize}
                onPageChange={taskPagination.setPage}
                label="tasks"
              />
            </section>

            <section className={`${cardClass} overflow-hidden`}>
              <div className="flex flex-col gap-4 border-b border-slate-200/80 p-4 dark:border-white/10 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.28em] text-violet-600 dark:text-violet-300">Project Board</p>
                  <h2 className="mt-1 text-xl font-black text-slate-950 dark:text-white">{format(currentMonth, 'MMMM yyyy')}</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-500 hover:text-slate-950 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-white"
                    title="Previous month"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-500 hover:text-slate-950 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-white"
                    title="Next month"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-black text-white shadow-[0_10px_25px_rgba(124,58,237,0.35)] hover:bg-violet-500"
                    >
                      Add Task
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto p-4">
                {loading ? (
                  <div className="flex min-h-[420px] items-center justify-center">
                    <Spinner />
                  </div>
                ) : (
                  <div className="grid min-w-[980px] grid-cols-4 gap-4">
                    {boardColumns.map(column => (
                      <div key={column.key} className={`${innerCardClass} p-3`}>
                        <div className="mb-3 flex items-center justify-between">
                          <div className={`inline-flex items-center gap-2 rounded-xl bg-gradient-to-r ${column.accent} px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-white shadow-lg`}>
                            <CircleDot className="h-3 w-3" />
                            {column.label}
                            <span className="ml-1 rounded-full bg-black/20 px-2">{groupedTasks[column.key]?.length || 0}</span>
                          </div>
                          <MoreHorizontal className="h-4 w-4 text-slate-500" />
                        </div>
                        <div className="max-h-[660px] space-y-3 overflow-y-auto pr-1">
                          {(groupedTasks[column.key] || []).map(task => (
                            <TaskCard key={task.id} task={task} />
                          ))}
                          {!groupedTasks[column.key]?.length && (
                            <div className="rounded-2xl border border-dashed border-slate-200/80 p-8 text-center text-xs font-black uppercase tracking-wider text-slate-500 dark:border-white/10 dark:text-slate-700">
                              No tasks
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </main>

          <aside className="space-y-5">
            <div className={`${cardClass} p-4`}>
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="h-12 w-full rounded-2xl border border-slate-200/80 bg-white/90 pl-11 pr-4 text-sm font-bold text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-blue-500/70 dark:border-white/10 dark:bg-[#0d121b] dark:text-white dark:placeholder:text-slate-600 dark:focus:border-violet-400/50"
                  placeholder="Search tasks..."
                />
              </div>
            </div>

            <section className={`${cardClass} p-4`}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-950 dark:text-white">All Tasks</h3>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600 dark:bg-white/5 dark:text-slate-400">{filteredTasks.length}</span>
              </div>
              <div className="mt-4 max-h-[280px] space-y-3 overflow-y-auto pr-1">
                {filteredTasks.slice(0, 5).map(task => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => openEditModal(task)}
                    className="w-full rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3 text-left transition hover:border-violet-400/40 dark:border-white/10 dark:bg-[#0d121b]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black uppercase text-slate-950 dark:text-white">{task.title}</p>
                        <p className="mt-1 truncate text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-600">{task.assignedTo || 'Unassigned'}</p>
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${task.priority === 'URGENT' ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-200' : 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-200'}`}>
                        {task.priority}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-500">
                      <span>{format(new Date(task.date), 'dd MMM')}</span>
                      <span>{task.completion || 0}%</span>
                    </div>
                  </button>
                ))}
                {!filteredTasks.length && (
                  <p className="py-10 text-center text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-700">No tasks found</p>
                )}
              </div>
            </section>

            <section className={`${cardClass} p-4`}>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-950 dark:text-white">Time Sheet</h3>
                <Clock3 className="h-4 w-4 text-slate-500" />
              </div>
              <div className="space-y-2">
                {assigneeStats.map((item, index) => (
                  <div key={item.name} className={`flex items-center gap-3 rounded-2xl border p-3 ${index === 0 ? 'border-transparent bg-gradient-to-r from-violet-600 to-blue-600 text-white' : 'border-slate-200/80 bg-slate-50/90 text-slate-700 dark:border-white/10 dark:bg-[#0d121b] dark:text-slate-300'}`}>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-[10px] font-black">{index + 1}</span>
                    <MiniAvatar name={item.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-black uppercase">{item.name}</p>
                      <p className="text-[10px] font-bold opacity-70">{formatTimer(item.seconds)} tracked</p>
                    </div>
                    <span className="text-xs font-black">{item.tasks}</span>
                  </div>
                ))}
                {!assigneeStats.length && <p className="py-8 text-center text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-700">No time logged</p>}
              </div>
            </section>

            <section className={`${cardClass} p-4`}>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-black text-slate-950 dark:text-white">Sprint Velocity</p>
                  <p className="mt-1 text-2xl font-black text-slate-950 dark:text-white">87.29</p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-600">Work index</p>
                </div>
                <div className="flex items-center justify-center">
                  <div
                    className="flex h-24 w-24 items-center justify-center rounded-full"
                    style={{ background: `conic-gradient(#8b5cf6 0 ${stats.completion}%, #22d3ee ${stats.completion}% ${Math.min(100, stats.completion + 18)}%, #f59e0b ${Math.min(100, stats.completion + 18)}% 76%, #fb7185 76% 100%)` }}
                  >
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-lg font-black text-slate-950 shadow-inner dark:bg-[#10141d] dark:text-white">
                      {stats.completion}%
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className={`${cardClass} p-4`}>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-950 dark:text-white">Activity</h3>
                <Activity className="h-4 w-4 text-slate-500" />
              </div>
              <div className="space-y-3">
                {recentActivity.map(task => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => openEditModal(task)}
                    className="flex w-full gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3 text-left transition hover:border-cyan-500/40 dark:border-white/10 dark:bg-[#0d121b] dark:hover:border-cyan-300/40"
                  >
                    <MiniAvatar name={task.assignedTo || task.category} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-black uppercase text-slate-900 dark:text-slate-100">{task.title}</p>
                      <p className="mt-1 truncate text-[10px] font-bold text-slate-500 dark:text-slate-600">
                        {task.status} - {format(new Date(task.updatedAt || task.date), 'dd MMM, HH:mm')}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section className={`${cardClass} p-4`}>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-950 dark:text-white">Calendar</h3>
                <CalendarDays className="h-4 w-4 text-slate-500" />
              </div>
              <div className="grid grid-cols-7 gap-1">
                {monthDays.slice(0, 35).map(day => {
                  const count = tasks.filter(task => toDateInput(task.date) === format(day, 'yyyy-MM-dd')).length
                  return (
                    <button
                      key={day.toISOString()}
                      type="button"
                      className={`rounded-xl border px-1 py-2 text-center text-[10px] font-black transition ${isSameDay(day, new Date()) ? 'border-blue-600 bg-blue-600 text-white dark:border-white dark:bg-white dark:text-slate-950' : count ? 'border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-400/30 dark:bg-violet-500/10 dark:text-violet-100' : 'border-slate-200 bg-white/80 text-slate-500 dark:border-white/5 dark:bg-white/5 dark:text-slate-500'}`}
                    >
                      {format(day, 'd')}
                    </button>
                  )
                })}
              </div>
              <div className="mt-4 space-y-2">
                <p className="text-[10px] font-black uppercase tracking-[0.24em] text-slate-500 dark:text-slate-600">Schedule Today</p>
                {todayTasks.slice(0, 3).map(task => (
                  <button key={task.id} type="button" onClick={() => openEditModal(task)} className="w-full truncate rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-left text-xs font-black uppercase text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200">
                    {task.title}
                  </button>
                ))}
                {!todayTasks.length && <p className="text-xs font-bold text-slate-500 dark:text-slate-600">No task today</p>}
              </div>
            </section>
          </aside>
        </div>
      </div>

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editTask ? 'Edit Activity / Notice' : 'Record New Activity'} size="md">
        <div className="space-y-6 text-black dark:text-white">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SearchableSelect
              label="Assign To Employee"
              options={employees.map(employee => ({ label: employee.name, subLabel: `CODE: ${employee.employeeCode || 'N/A'}`, value: employee.name }))}
              value={form.assignedTo}
              onChange={value => setForm(previous => ({ ...previous, assignedTo: value }))}
              placeholder="Search Employee..."
            />
            <div>
              <label className="label mb-1.5 text-[10px] font-bold uppercase">Category *</label>
              <SearchableSelect
                options={[
                  { label: 'Daily Task', value: 'DAILY' },
                  { label: 'Company Meeting', value: 'MEETING' },
                  { label: 'Legal Notice', value: 'LEGAL' },
                  { label: 'General Notice', value: 'NOTICE' },
                  { label: 'Other Activity', value: 'OTHER' }
                ]}
                value={form.category}
                onChange={category => setForm(previous => ({ ...previous, category }))}
                placeholder="Select category..."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label mb-1.5 text-[10px] font-bold uppercase">Start Date *</label>
              <input type="date" className="input-field font-bold" value={form.date} onChange={event => setForm(previous => ({ ...previous, date: event.target.value }))} />
            </div>
            <div>
              <label className="label mb-1.5 text-[10px] font-bold uppercase">Deadline</label>
              <input type="date" className="input-field font-bold" value={form.deadline || ''} onChange={event => setForm(previous => ({ ...previous, deadline: event.target.value }))} />
            </div>
            <div>
              <label className="label mb-1.5 text-[10px] font-bold uppercase">Est. Hours</label>
              <input type="number" min="0" className="input-field font-bold" value={form.estimatedHours} onChange={event => setForm(previous => ({ ...previous, estimatedHours: Number(event.target.value || 0) }))} />
            </div>
          </div>

          <div>
            <label className="label mb-1.5 text-[10px] font-bold uppercase">Activity Title *</label>
            <input className="input-field font-black uppercase" value={form.title} onChange={event => setForm(previous => ({ ...previous, title: event.target.value }))} placeholder="E.G. BOARD MEETING ON ANNUAL GROWTH" />
          </div>

          <div>
            <label className="label mb-1.5 text-[10px] font-bold uppercase">Description / Agenda</label>
            <textarea className="input-field font-bold" rows={3} value={form.description} onChange={event => setForm(previous => ({ ...previous, description: event.target.value }))} placeholder="Brief summary of the activity..." />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label mb-1.5 text-[10px] font-bold uppercase">Priority Level</label>
              <SearchableSelect
                options={[
                  { label: 'Low', value: 'LOW' },
                  { label: 'Normal', value: 'NORMAL' },
                  { label: 'High', value: 'HIGH' },
                  { label: 'Urgent', value: 'URGENT' }
                ]}
                value={form.priority}
                onChange={priority => setForm(previous => ({ ...previous, priority }))}
                placeholder="Select priority..."
              />
            </div>
            <div>
              <label className="label mb-1.5 text-[10px] font-bold uppercase">Current Progress ({form.completion}%)</label>
              <input
                type="range"
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-violet-600 dark:bg-slate-700"
                min="0"
                max="100"
                value={form.completion}
                onChange={event => setForm(previous => ({ ...previous, completion: Number(event.target.value) }))}
              />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-6 dark:border-slate-800">
            {editTask && canDeleteSingle && (
              <button type="button" className="inline-flex items-center gap-2 text-xs font-black uppercase text-red-500 hover:underline" onClick={() => deleteTask(editTask.id)}>
                <Trash2 className="h-4 w-4" />
                Delete Activity
              </button>
            )}
            <div className="ml-auto flex gap-3">
              <button type="button" className="btn-secondary px-8" onClick={() => setShowModal(false)}>Discard</button>
              <button type="button" className="btn-primary px-12" onClick={handleSubmit}>Save Entry</button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}
