import { useState, useEffect, useRef } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Sun, Moon, Bell, ChevronDown, CheckCircle2, Clock, UserCircle, LogOut, Calculator, CalendarDays, ChevronLeft, ChevronRight, LayoutDashboard, X, History } from 'lucide-react'
import api from '../../services/api'
import { useLocation, useNavigate } from 'react-router-dom'
import { logout } from '../../store/slices/authSlice'

const CALCULATOR_HISTORY_KEY = 'nexuserp_calculator_history'
const OPEN_ACTIVITY_KEY = 'nexuserp_open_activities'
const DASHBOARD_SHORTCUTS = {
  dashboard_user: { label: 'Employee Self Service', route: '/?view=user' },
  dashboard_main: { label: 'Enterprise Command Center', route: '/' },
  dashboard_hr: { label: 'People & Payroll Suite', route: '/hr' },
  dashboard_purchase: { label: 'Procurement Control', route: '/purchase' },
  dashboard_sales: { label: 'Sales Operations', route: '/sales' },
  dashboard_inventory: { label: 'Inventory Control', route: '/inventory' },
  dashboard_manufacturing: { label: 'Manufacturing Control', route: '/manufacturing' },
  dashboard_qc: { label: 'Quality Assurance', route: '/qc' },
  dashboard_gate: { label: 'Gate & Access Control', route: '/gate' },
  dashboard_maintenance: { label: 'Maintenance Control', route: '/maintenance' },
  dashboard_masters: { label: 'Master Data Center', route: '/masters' }
}

const ROUTE_LABELS = [
  ['purchase/orders/create', 'Create Purchase Order'],
  ['purchase/orders', 'Purchase Order Registry'],
  ['purchase/indent/create', 'Raise Material Indent'],
  ['purchase/indent', 'Material Indents'],
  ['purchase', 'Purchase Dashboard'],
  ['inventory/products', 'Current Stock'],
  ['inventory', 'Inventory Control'],
  ['masters/items', 'Item Master'],
  ['masters', 'Master Data Center'],
  ['hr', 'HR Management'],
  ['sales', 'Sales Operations'],
  ['manufacturing', 'Manufacturing Control'],
  ['qc', 'Quality Assurance'],
  ['gate', 'Gate Control'],
  ['maintenance', 'Maintenance Control'],
  ['profile', 'My Profile']
]

const getActivityTitle = (pathname, search = '') => {
  const normalized = `${pathname || '/'}${search || ''}`
  const key = normalized.replace(/^\/+/, '')
  const match = ROUTE_LABELS.find(([prefix]) => key === prefix || key.startsWith(`${prefix}/`))
  if (match) return match[1]
  if (pathname === '/') return search.includes('view=user') ? 'Employee Self Service' : 'Enterprise Dashboard'
  const segment = key.split('?')[0].split('/').filter(Boolean).pop() || 'Dashboard'
  return segment.replace(/[-_]/g, ' ').replace(/\b\w/g, char => char.toUpperCase())
}

const readOpenActivities = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(OPEN_ACTIVITY_KEY) || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const getUserDefaultDashboard = (user) => {
  if (user?.role === 'ADMIN') return DASHBOARD_SHORTCUTS.dashboard_main
  const readableDashboards = user?.permissions?.filter((permission) => DASHBOARD_SHORTCUTS[permission?.moduleName] && permission.canRead) || []
  if (readableDashboards.length > 1) {
    return { label: `${user?.accessLevelLabel || 'Assigned'} Dashboard`, route: '/' }
  }
  const hasMainDashboard = user?.permissions?.some((permission) => permission?.moduleName === 'dashboard_main' && permission.canRead)
  if (hasMainDashboard) return DASHBOARD_SHORTCUTS.dashboard_main
  const assigned = user?.permissions?.find((permission) => DASHBOARD_SHORTCUTS[permission?.moduleName] && permission.canRead)?.moduleName
  return DASHBOARD_SHORTCUTS[assigned] || { label: 'Assigned Workspace', route: '/' }
}

export default function Topbar({ showRailToggle = false, railOpen = false, onToggleRail, onCloseRail }) {
  const { user } = useSelector(s => s.auth)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const [dark, setDark] = useState(() => localStorage.getItem('theme') !== 'light')
  const [notifications, setNotifications] = useState([])
  const [showNotifications, setShowNotifications] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const [showOpenActivity, setShowOpenActivity] = useState(false)
  const [openActivities, setOpenActivities] = useState(() => readOpenActivities().slice(0, 10))
  const [activeUtility, setActiveUtility] = useState(null)
  const [calcExpression, setCalcExpression] = useState('')
  const [calcResult, setCalcResult] = useState('0')
  const [calcHistory, setCalcHistory] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CALCULATOR_HISTORY_KEY) || '[]')
      return Array.isArray(saved) ? saved.slice(0, 8) : []
    } catch {
      return []
    }
  })
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [now, setNow] = useState(() => new Date())
  const utilityPanelRef = useRef(null)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    localStorage.setItem(CALCULATOR_HISTORY_KEY, JSON.stringify(calcHistory.slice(0, 8)))
  }, [calcHistory])

  useEffect(() => {
    if (location.pathname === '/login') return
    const path = `${location.pathname}${location.search || ''}`
    const nextEntry = {
      path,
      title: getActivityTitle(location.pathname, location.search),
      openedAt: new Date().toISOString()
    }
    setOpenActivities(previous => {
      const merged = [nextEntry, ...previous.filter(item => item.path !== path)].slice(0, 10)
      localStorage.setItem(OPEN_ACTIVITY_KEY, JSON.stringify(merged))
      return merged
    })
  }, [location.pathname, location.search])

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/notifications')
      if (res.data.success) {
        setNotifications((res.data.data || []).filter(n => !n.isRead))
      }
    } catch (e) {
      console.error('Failed to fetch notifications')
    }
  }

  useEffect(() => {
    let socketRef = null
    let cancelled = false
    const handleNotification = (newNotif) => {
      setNotifications(prev => [newNotif, ...prev])
    }

    if (user?.id) {
      fetchNotifications()
      import('../../services/socket').then(({ socket }) => {
        if (cancelled) return
        socketRef = socket
        socket.on(`notification:${user.id}`, handleNotification)
      })
    }
    return () => {
      cancelled = true
      socketRef?.off(`notification:${user?.id}`, handleNotification)
    }
  }, [user?.id])

  const handleMarkAsRead = async (id, link) => {
    try {
      if (id) {
        await api.put(`/notifications/${id}/read`)
        setNotifications(prev => prev.filter(n => n.id !== id))
      }
      setShowNotifications(false)
      if (link) navigate(link)
    } catch (e) {
      console.error('Failed to mark as read')
    }
  }

  const handleMarkAllRead = async () => {
    try {
      await api.put('/notifications/read-all')
      setNotifications([])
      setShowNotifications(false)
    } catch (e) {
      console.error('Failed to mark all as read')
    }
  }

  const handleLogout = () => {
    setShowProfile(false)
    setShowOpenActivity(false)
    setActiveUtility(null)
    dispatch(logout())
    navigate('/login', { replace: true })
  }

  const toggleNotifications = () => {
    const nextOpen = !showNotifications
    setShowNotifications(nextOpen)
    if (nextOpen) {
      setShowProfile(false)
      setShowOpenActivity(false)
      setActiveUtility(null)
      onCloseRail?.()
    }
  }

  const toggleProfile = () => {
    const nextOpen = !showProfile
    setShowProfile(nextOpen)
    if (nextOpen) {
      setShowNotifications(false)
      setShowOpenActivity(false)
      setActiveUtility(null)
      onCloseRail?.()
    }
  }

  const toggleOpenActivity = () => {
    const nextOpen = !showOpenActivity
    setShowOpenActivity(nextOpen)
    if (nextOpen) {
      setShowNotifications(false)
      setShowProfile(false)
      setActiveUtility(null)
      onCloseRail?.()
    }
  }

  const openActivity = (path) => {
    setShowOpenActivity(false)
    setShowNotifications(false)
    setShowProfile(false)
    setShowOpenActivity(false)
    setActiveUtility(null)
    onCloseRail?.()
    navigate(path)
  }

  const removeActivity = (path, event) => {
    event?.stopPropagation()
    setOpenActivities(previous => {
      const next = previous.filter(item => item.path !== path)
      localStorage.setItem(OPEN_ACTIVITY_KEY, JSON.stringify(next))
      return next
    })
  }

  const clearActivities = () => {
    localStorage.removeItem(OPEN_ACTIVITY_KEY)
    setOpenActivities([])
  }

  const toggleUtility = (utility) => {
    const nextUtility = activeUtility === utility ? null : utility
    setActiveUtility(nextUtility)
    if (nextUtility) {
      setShowNotifications(false)
      setShowProfile(false)
      setShowOpenActivity(false)
      onCloseRail?.()
    }
  }

  const closeUtility = () => setActiveUtility(null)

  const evaluateCalculatorExpression = (value) => {
    const normalized = value
      .replace(/\u00f7/g, '/')
      .replace(/\u00d7/g, '*')
      .replace(/x/gi, '*')
      .replace(/\s+/g, '')
      .trim()

    if (!normalized || !/^[0-9+\-*\/().%]+$/.test(normalized)) throw new Error('Invalid expression')

    let index = 0
    const peek = () => normalized[index]
    const consume = () => normalized[index++]

    const parseNumber = () => {
      const start = index
      while (/[0-9.]/.test(peek())) consume()
      if (start === index) throw new Error('Expected number')
      const number = Number(normalized.slice(start, index))
      if (!Number.isFinite(number)) throw new Error('Invalid number')
      return number
    }

    const parseFactor = () => {
      if (peek() === '+') {
        consume()
        return parseFactor()
      }
      if (peek() === '-') {
        consume()
        return -parseFactor()
      }

      let value
      if (peek() === '(') {
        consume()
        value = parseExpression()
        if (peek() !== ')') throw new Error('Missing closing bracket')
        consume()
      } else {
        value = parseNumber()
      }

      while (peek() === '%') {
        consume()
        value /= 100
      }
      return value
    }

    const parseTerm = () => {
      let value = parseFactor()
      while (peek() === '*' || peek() === '/') {
        const operator = consume()
        const right = parseFactor()
        value = operator === '*' ? value * right : value / right
      }
      return value
    }

    function parseExpression() {
      let value = parseTerm()
      while (peek() === '+' || peek() === '-') {
        const operator = consume()
        const right = parseTerm()
        value = operator === '+' ? value + right : value - right
      }
      return value
    }

    const number = parseExpression()
    if (index !== normalized.length) throw new Error('Invalid expression')
    if (!Number.isFinite(number)) throw new Error('Invalid result')
    return Number.isInteger(number) ? String(number) : String(Number(number.toFixed(8)))
  }

  const handleCalculatorInput = (key) => {
    const normalizedKey = key === 'Enter' ? '=' : key
    if (key === 'C') {
      setCalcExpression('')
      setCalcResult('0')
      return
    }
    if (key === 'DEL') {
      setCalcExpression(value => value.slice(0, -1))
      if (calcResult === 'Error') setCalcResult('0')
      return
    }
    if (normalizedKey === '=') {
      try {
        const source = calcExpression.trim()
        const formatted = evaluateCalculatorExpression(source)
        setCalcResult(formatted)
        setCalcExpression(formatted)
        setCalcHistory(previous => {
          if (!source || source === formatted) return previous

          const isSameAsLatest = previous[0]?.expression === source && previous[0]?.result === formatted
          if (isSameAsLatest) return previous

          const withoutDuplicate = previous.filter(item => !(item.expression === source && item.result === formatted))
          return [
            { expression: source, result: formatted, time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) },
            ...withoutDuplicate
          ].slice(0, 8)
        })
      } catch {
        setCalcResult('Error')
      }
      return
    }
    setCalcExpression(value => {
      const base = calcResult === 'Error' ? '' : value
      const operators = ['+', '-', '*', '/', '%']
      const inputKey = key === '\u00f7' ? '/' : key === '\u00d7' || key.toLowerCase?.() === 'x' ? '*' : key
      if (operators.includes(inputKey) && operators.includes(base.slice(-1))) {
        if (inputKey === '-' && !base.endsWith('-')) return `${base}${inputKey}`
        return `${base.slice(0, -1)}${inputKey}`
      }
      if (operators.includes(inputKey) && !base && inputKey !== '-') return ''
      return `${base}${inputKey}`
    })
    if (calcResult === 'Error') setCalcResult('0')
  }

  const normalizeCalculatorKey = (eventKey) => {
    if (/^\d$/.test(eventKey)) return eventKey
    const keyMap = {
      Enter: '=',
      '=': '=',
      Backspace: 'DEL',
      Delete: 'C',
      c: 'C',
      C: 'C',
      '+': '+',
      '-': '-',
      '*': '*',
      '/': '/',
      x: '*',
      X: '*',
      '%': '%',
      '.': '.',
      '(': '(',
      ')': ')'
    }
    return keyMap[eventKey]
  }

  useEffect(() => {
    if (activeUtility !== 'calculator') return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeUtility()
        return
      }

      const tagName = event.target?.tagName
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tagName) || event.target?.isContentEditable) return

      const key = normalizeCalculatorKey(event.key)
      if (!key) return

      event.preventDefault()
      handleCalculatorInput(key)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeUtility, calcExpression, calcResult])

  useEffect(() => {
    if (!activeUtility) return undefined
    const timer = window.setTimeout(() => utilityPanelRef.current?.focus({ preventScroll: true }), 0)
    return () => window.clearTimeout(timer)
  }, [activeUtility])

  const getUtilityFocusable = () => {
    if (!utilityPanelRef.current) return []
    const selector = [
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      'a[href]',
      '[tabindex]:not([tabindex="-1"])'
    ].join(',')
    return Array.from(utilityPanelRef.current.querySelectorAll(selector)).filter((element) => {
      const style = window.getComputedStyle(element)
      return style.display !== 'none' && style.visibility !== 'hidden' && element.offsetParent !== null
    })
  }

  const handleUtilityPanelKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeUtility()
      return
    }

    if (event.key !== 'Tab') return

    const focusable = getUtilityFocusable()
    if (!focusable.length) {
      event.preventDefault()
      utilityPanelRef.current?.focus({ preventScroll: true })
      return
    }

    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const active = document.activeElement

    if (!utilityPanelRef.current?.contains(active)) {
      event.preventDefault()
      first.focus()
      return
    }

    if (event.shiftKey && active === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const calendarYear = calendarMonth.getFullYear()
  const calendarMonthIndex = calendarMonth.getMonth()
  const firstDayOffset = new Date(calendarYear, calendarMonthIndex, 1).getDay()
  const calendarCells = Array.from({ length: 42 }, (_, index) => new Date(calendarYear, calendarMonthIndex, index - firstDayOffset + 1))
  const todayKey = new Date().toDateString()
  const calendarTitle = calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })

  const displayName = user?.name || user?.employee?.name || 'User'
  const displayRole = user?.employee?.designation || user?.employee?.employeeCategory || user?.role || 'User'
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('') || 'U'
  const profileImage = user?.employee?.profileImage
  const liveTime = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })
  const liveDate = now.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })
  const defaultDashboard = getUserDefaultDashboard(user)

  const openDashboardControl = () => {
    setShowNotifications(false)
    setShowProfile(false)
    setShowOpenActivity(false)
    setActiveUtility(null)
    if (showRailToggle && typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches) {
      if (!railOpen) navigate(defaultDashboard.route)
      onToggleRail?.()
      return
    }
    onCloseRail?.()
    navigate(defaultDashboard.route)
  }

  const goBack = () => {
    setShowNotifications(false)
    setShowProfile(false)
    setShowOpenActivity(false)
    setActiveUtility(null)
    onCloseRail?.()
    if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate(defaultDashboard.route)
  }

  const goForward = () => {
    setShowNotifications(false)
    setShowProfile(false)
    setActiveUtility(null)
    onCloseRail?.()
    navigate(1)
  }

  return (
    <header className="scrollbar-none sticky top-0 z-[300] flex h-[64px] items-center gap-2 overflow-x-auto border-b border-slate-200/80 bg-white/85 px-2 shadow-[0_14px_45px_rgba(15,23,42,0.06)] backdrop-blur-2xl transition-colors duration-300 dark:border-white/10 dark:bg-[#111722]/95 dark:shadow-[0_14px_45px_rgba(0,0,0,0.22)] sm:h-20 sm:justify-between sm:overflow-visible sm:px-5 lg:px-8">
      <div className="flex shrink-0 items-center gap-2 sm:flex-1 sm:gap-3 lg:gap-6">
        <button
          type="button"
          onClick={goBack}
          className="topbar-action icon-hover-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 bg-white/70 text-slate-700 shadow-sm backdrop-blur-xl hover:border-blue-300 hover:bg-white hover:text-blue-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-cyan-300/40 dark:hover:bg-white/10 dark:hover:text-white sm:h-11 sm:w-11"
          aria-label="Go back"
          title="Back"
        >
          <ChevronLeft size={20} className="icon-hover-svg" />
        </button>
        <button
          type="button"
          onClick={goForward}
          className="topbar-action icon-hover-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 bg-white/70 text-slate-700 shadow-sm backdrop-blur-xl hover:border-blue-300 hover:bg-white hover:text-blue-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-cyan-300/40 dark:hover:bg-white/10 dark:hover:text-white sm:h-11 sm:w-11"
          aria-label="Go forward"
          title="Next"
        >
          <ChevronRight size={20} className="icon-hover-svg" />
        </button>
        <button
          type="button"
          onClick={openDashboardControl}
          className={`topbar-action icon-hover-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border text-xs font-black uppercase tracking-widest shadow-sm backdrop-blur-xl sm:h-11 sm:w-11 ${
            railOpen
              ? 'border-slate-700 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950'
              : 'border-slate-200/80 bg-white/70 text-slate-700 hover:border-blue-300 hover:bg-white hover:text-blue-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-cyan-300/40 dark:hover:bg-white/10 dark:hover:text-white'
          }`}
          aria-label={`Open ${defaultDashboard.label}`}
          title={defaultDashboard.label}
        >
          <LayoutDashboard size={20} className="icon-hover-svg" />
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:ml-3 sm:gap-3 lg:ml-8 lg:gap-6">
        <div className="relative">
          <button
            type="button"
            onClick={toggleOpenActivity}
            className={`topbar-action icon-hover-control inline-flex h-9 shrink-0 items-center gap-2 rounded-2xl border px-3 text-xs font-black uppercase tracking-widest shadow-sm backdrop-blur-xl sm:h-11 ${
              showOpenActivity
                ? 'border-blue-300 bg-blue-50 text-blue-600 dark:border-cyan-300/30 dark:bg-cyan-300/10 dark:text-cyan-100'
                : 'border-slate-200/80 bg-white/70 text-slate-700 hover:border-blue-300 hover:bg-white hover:text-blue-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-cyan-300/40 dark:hover:bg-white/10 dark:hover:text-white'
            }`}
            title="Open Activity"
            aria-label="Open Activity"
          >
            <History size={18} className="icon-hover-svg" />
            <span className="hidden lg:inline">Open Activity</span>
            {openActivities.length > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1.5 text-[10px] font-black text-white">
                {openActivities.length}
              </span>
            )}
          </button>

          {showOpenActivity && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowOpenActivity(false)} />
              <div className="fixed right-2 top-[72px] z-20 w-[calc(100vw-16px)] max-w-[420px] overflow-hidden rounded-[24px] border border-slate-200/80 bg-white/95 shadow-[0_28px_90px_rgba(15,23,42,0.22)] backdrop-blur-2xl animate-in fade-in slide-in-from-top-2 zoom-in-95 duration-150 dark:border-white/10 dark:bg-[#141922]/95 dark:shadow-[0_28px_90px_rgba(0,0,0,0.45)] sm:absolute sm:right-0 sm:top-auto sm:mt-4 sm:w-[420px]">
                <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-white/5">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-widest text-slate-950 dark:text-white">Open Activity</h3>
                    <p className="mt-0.5 text-[10px] font-bold uppercase text-slate-500">Recently opened pages</p>
                  </div>
                  {openActivities.length > 0 && (
                    <button type="button" onClick={clearActivities} className="text-[10px] font-black uppercase tracking-widest text-rose-500 hover:text-rose-600">
                      Clear
                    </button>
                  )}
                </div>
                <div className="custom-scrollbar max-h-[360px] overflow-y-auto p-2">
                  {openActivities.length === 0 ? (
                    <div className="p-8 text-center">
                      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-white/5">
                        <History size={22} />
                      </div>
                      <p className="text-xs font-black uppercase tracking-widest text-slate-500">No open activity</p>
                      <p className="mt-1 text-[10px] text-slate-400">Pages open karte hi yahan list banegi.</p>
                    </div>
                  ) : (
                    openActivities.map(item => {
                      const active = item.path === `${location.pathname}${location.search || ''}`
                      const openedTime = item.openedAt ? new Date(item.openedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''
                      return (
                        <button
                          key={item.path}
                          type="button"
                          onClick={() => openActivity(item.path)}
                          className={`group flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors ${active ? 'bg-blue-50 text-blue-700 dark:bg-cyan-300/10 dark:text-cyan-100' : 'hover:bg-slate-100 dark:hover:bg-white/5'}`}
                        >
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300'}`}>
                            <History size={16} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white">{item.title}</span>
                            <span className="mt-1 block truncate text-[10px] font-bold text-slate-500">{item.path} {openedTime ? `| ${openedTime}` : ''}</span>
                          </span>
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(event) => removeActivity(item.path, event)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') removeActivity(item.path, event)
                            }}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 opacity-100 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/10 sm:opacity-0 sm:group-hover:opacity-100"
                            aria-label={`Remove ${item.title}`}
                            title="Remove"
                          >
                            <X size={14} />
                          </span>
                        </button>
                      )
                    })
                  )}
                </div>
              </div>
            </>
          )}
        </div>
        {[
          { key: 'calculator', icon: Calculator, label: 'Calculator' },
          { key: 'calendar', icon: CalendarDays, label: 'Calendar' }
        ].map(tool => {
          const ToolIcon = tool.icon
          const active = activeUtility === tool.key
          return (
            <button
              key={tool.key}
              type="button"
              onClick={() => toggleUtility(tool.key)}
              className={`topbar-action icon-hover-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border p-2 text-xs font-black uppercase tracking-widest shadow-sm backdrop-blur-xl sm:h-11 sm:w-11 sm:p-2.5 ${
                active
                  ? 'border-slate-700 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950'
                  : 'border-slate-200/80 bg-white/70 text-slate-700 hover:border-blue-300 hover:bg-white hover:text-blue-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-cyan-300/40 dark:hover:bg-white/10 dark:hover:text-white'
              }`}
              aria-label={tool.label}
              title={tool.label}
            >
              <ToolIcon size={20} className="icon-hover-svg" />
            </button>
          )
        })}
        <button 
          onClick={() => setDark(d => !d)}
          className="topbar-action icon-hover-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-transparent p-2 text-muted-foreground hover:border-slate-200 hover:bg-slate-100 hover:text-slate-950 dark:hover:border-white/10 dark:hover:bg-white/10 dark:hover:text-white sm:h-11 sm:w-11 sm:p-2.5"
        >
          {dark ? <Sun size={20} className="icon-hover-svg" /> : <Moon size={20} className="icon-hover-svg" />}
        </button>

        {/* Notifications Dropdown Container */}
        <div className="relative">
          <button 
            onClick={toggleNotifications}
            className={`topbar-action icon-hover-control relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border p-2 sm:h-11 sm:w-11 sm:p-2.5 ${showNotifications ? 'border-blue-300 bg-blue-50 text-blue-600 dark:border-cyan-300/30 dark:bg-cyan-300/10 dark:text-cyan-200' : 'border-transparent text-muted-foreground hover:border-slate-200 hover:bg-slate-100 hover:text-slate-950 dark:hover:border-white/10 dark:hover:bg-white/10 dark:hover:text-white'}`}
          >
            <Bell size={20} className="icon-hover-svg" />
            {notifications.length > 0 && (
              <span className="absolute top-2 right-2 w-5 h-5 bg-rose-500 text-white text-[10px] font-bold rounded-full border-2 border-card flex items-center justify-center animate-pulse">
                {notifications.length}
              </span>
            )}
          </button>

          {showNotifications && (
            <>
                <div className="fixed inset-0 z-10" onClick={() => setShowNotifications(false)} />
                <div
                  className="fixed right-2 top-[72px] z-20 w-[calc(100vw-16px)] max-w-96 overflow-hidden rounded-[24px] border border-slate-200/80 bg-white/95 shadow-[0_28px_90px_rgba(15,23,42,0.22)] backdrop-blur-2xl animate-in fade-in slide-in-from-top-2 zoom-in-95 duration-150 dark:border-white/10 dark:bg-[#141922]/95 dark:shadow-[0_28px_90px_rgba(0,0,0,0.45)] sm:absolute sm:right-0 sm:top-auto sm:mt-4 sm:w-96"
                >
                  <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/80 p-5 dark:border-white/10 dark:bg-white/5">
                    <div>
                      <h3 className="text-sm font-black text-foreground uppercase tracking-widest">Notifications</h3>
                      <p className="text-[10px] text-muted-foreground font-bold uppercase mt-0.5">{notifications.length} Unread Alerts</p>
                    </div>
                    {notifications.length > 0 && (
                      <button onClick={handleMarkAllRead} className="text-[10px] font-black text-blue-600 hover:text-blue-700 uppercase tracking-widest">
                        Clear All
                      </button>
                    )}
                  </div>

                  <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
                    {notifications.length === 0 ? (
                      <div className="p-10 text-center">
                        <div className="w-12 h-12 bg-gray-100 dark:bg-gray-800 rounded-2xl flex items-center justify-center mx-auto mb-4">
                          <CheckCircle2 size={24} className="text-gray-400" />
                        </div>
                        <p className="text-xs font-black uppercase tracking-widest text-slate-500">All caught up!</p>
                        <p className="mt-1 text-[10px] text-slate-400">No new requests pending.</p>
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div 
                          key={n.id}
                          onClick={() => handleMarkAsRead(n.id, n.link)}
                          className="group cursor-pointer border-b border-slate-200/70 p-5 transition-colors last:border-0 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"
                        >
                          <div className="flex items-start gap-4">
                          <div className="icon-hover-control p-2 rounded-xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 mt-1">
                              <Bell size={16} className="icon-hover-svg" />
                            </div>
                            <div className="flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-black text-foreground uppercase tracking-tight">{n.title}</p>
                                <span className="text-[9px] font-bold text-muted-foreground uppercase flex items-center gap-1">
                                  <Clock size={10} className="icon-hover-svg" /> {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <p className="text-[11px] text-muted-foreground font-medium mt-1 leading-relaxed">{n.message}</p>
                              <div className="mt-3 flex items-center justify-between">
                                <span className="text-[9px] font-black text-blue-600 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-md uppercase tracking-widest">
                                  {n.type || 'General'}
                                </span>
                                <span className="text-[9px] font-bold text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity uppercase tracking-widest">
                                  View Request &rarr;
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
            </>
          )}
        </div>

        <div className="hidden items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/70 px-3 py-2 text-slate-900 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-white/5 dark:text-white md:flex">
          <Clock size={16} className="icon-hover-svg text-blue-600 dark:text-cyan-300" />
          <div className="leading-none">
            <p className="text-xs font-black uppercase tracking-wider">{liveTime}</p>
            <p className="mt-1 text-[9px] font-black uppercase tracking-widest text-slate-400">{liveDate}</p>
          </div>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={toggleProfile}
            className={`topbar-action icon-hover-control flex h-9 shrink-0 items-center gap-2 rounded-2xl border p-1 pr-1 text-left shadow-sm backdrop-blur-xl transition-all sm:h-auto sm:p-1.5 sm:pr-2 ${
              showProfile
                ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-cyan-300/30 dark:bg-cyan-300/10 dark:text-cyan-100'
                : 'border-slate-200/80 bg-white/70 text-slate-700 hover:border-blue-300 hover:bg-white hover:text-blue-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:border-cyan-300/40 dark:hover:bg-white/10 dark:hover:text-white'
            }`}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-900 text-[10px] font-black text-white dark:bg-white dark:text-slate-950 sm:h-9 sm:w-9 sm:text-xs">
              {profileImage ? (
                <img src={profileImage} alt={displayName} className="h-full w-full object-cover" />
              ) : (
                initials
              )}
            </span>
            <span className="hidden min-w-0 leading-none sm:block">
              <span className="block max-w-[120px] truncate text-xs font-black uppercase tracking-tight">{displayName}</span>
              <span className="mt-1 block max-w-[120px] truncate text-[9px] font-black uppercase tracking-widest text-slate-400">{displayRole}</span>
            </span>
            <ChevronDown size={14} className={`icon-hover-svg hidden shrink-0 text-slate-400 transition-transform sm:block ${showProfile ? 'rotate-180' : ''}`} />
          </button>

          {showProfile && (
            <>
                <div className="fixed inset-0 z-10" onClick={() => setShowProfile(false)} />
                <div
                  className="fixed right-2 top-[72px] z-20 w-[calc(100vw-16px)] max-w-72 overflow-hidden rounded-[24px] border border-slate-200/80 bg-white/95 shadow-[0_28px_90px_rgba(15,23,42,0.22)] backdrop-blur-2xl animate-in fade-in slide-in-from-top-2 zoom-in-95 duration-150 dark:border-white/10 dark:bg-[#141922]/95 dark:shadow-[0_28px_90px_rgba(0,0,0,0.45)] sm:absolute sm:right-0 sm:top-auto sm:mt-4 sm:w-72"
                >
                  <div className="border-b border-slate-200/80 p-4 dark:border-white/10">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-slate-900 text-sm font-black text-white dark:bg-white dark:text-slate-950">
                        {profileImage ? (
                          <img src={profileImage} alt={displayName} className="h-full w-full object-cover" />
                        ) : (
                          initials
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-black uppercase tracking-tight text-slate-950 dark:text-white">{displayName}</p>
                        <p className="mt-1 truncate text-[10px] font-bold text-slate-500 dark:text-slate-400">{user?.email || user?.role || 'Logged in'}</p>
                      </div>
                    </div>
                  </div>
                  <div className="p-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfile(false)
                        navigate(defaultDashboard.route)
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-xs font-black uppercase tracking-widest text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5"
                    >
                      <LayoutDashboard size={17} className="icon-hover-svg" />
                      Dashboard
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfile(false)
                        navigate('/profile')
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-xs font-black uppercase tracking-widest text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5"
                    >
                      <UserCircle size={17} className="icon-hover-svg" /> My Profile
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-xs font-black uppercase tracking-widest text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10"
                    >
                      <LogOut size={17} className="icon-hover-svg" /> Logout
                    </button>
                  </div>
                </div>
            </>
          )}
        </div>
      </div>
      {activeUtility && (
        <>
            <div className="fixed inset-0 z-10" onClick={closeUtility} />
            <div
              ref={utilityPanelRef}
              role="dialog"
              aria-modal="true"
              tabIndex={-1}
              onKeyDown={handleUtilityPanelKeyDown}
              className="fixed right-3 top-24 z-20 w-[calc(100vw-24px)] max-w-[330px] overflow-hidden rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_28px_90px_rgba(15,23,42,0.22)] backdrop-blur-2xl animate-in fade-in slide-in-from-top-2 zoom-in-95 duration-150 dark:border-white/10 dark:bg-[#141922]/95 dark:shadow-[0_28px_90px_rgba(0,0,0,0.45)] sm:right-5 lg:right-8"
            >
              {activeUtility === 'calculator' ? (
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-[0.24em] text-slate-400">Utility</p>
                      <h3 className="text-base font-black text-slate-950 dark:text-white">Calculator</h3>
                    </div>
                    <button
                      type="button"
                      onClick={closeUtility}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                      aria-label="Close calculator"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="mb-3 rounded-2xl border border-slate-200/80 bg-slate-50 p-3 text-right dark:border-white/10 dark:bg-[#0d121b]">
                    <p className="h-5 truncate text-xs font-bold text-slate-500 dark:text-slate-400">{calcExpression || '0'}</p>
                    <p className="mt-1 truncate font-mono text-2xl font-black text-slate-950 dark:text-white">{calcResult}</p>
                  </div>
                  {calcHistory.length > 0 && (
                    <div className="mb-3 rounded-2xl border border-slate-200/80 bg-white p-2 dark:border-white/10 dark:bg-white/5">
                      <div className="mb-1 flex items-center justify-between px-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">History</p>
                        <button
                          type="button"
                          onClick={() => setCalcHistory([])}
                          className="text-[10px] font-black uppercase tracking-widest text-rose-500 hover:text-rose-600"
                        >
                          Clear
                        </button>
                      </div>
                      <div className="custom-scrollbar max-h-24 overflow-y-auto">
                        {calcHistory.map((item, index) => (
                          <button
                            key={`${item.expression}-${item.time}-${index}`}
                            type="button"
                            onClick={() => {
                              setCalcExpression(item.result)
                              setCalcResult(item.result)
                            }}
                            className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            <span className="min-w-0 truncate text-[11px] font-bold text-slate-500 dark:text-slate-400">{item.expression}</span>
                            <span className="shrink-0 font-mono text-xs font-black text-slate-900 dark:text-white">{item.result}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-4 gap-2">
                    {['C', 'DEL', '%', '/', '7', '8', '9', '*', '4', '5', '6', '-', '1', '2', '3', '+', '0', '.', '(', ')', '='].map(key => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleCalculatorInput(key)}
                        className={`h-10 rounded-2xl border text-xs font-black transition-colors ${
                          key === '='
                            ? 'col-span-4 border-blue-600 bg-blue-600 text-white hover:bg-blue-500'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-[0.24em] text-slate-400">Utility</p>
                      <h3 className="text-base font-black text-slate-950 dark:text-white">{calendarTitle}</h3>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setCalendarMonth(value => new Date(value.getFullYear(), value.getMonth() - 1, 1))}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCalendarMonth(value => new Date(value.getFullYear(), value.getMonth() + 1, 1))}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                      >
                        <ChevronRight size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={closeUtility}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                        aria-label="Close calendar"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
                      <span key={`${day}-${index}`} className="py-1 text-[10px] font-black uppercase text-slate-400">{day}</span>
                    ))}
                    {calendarCells.map(day => {
                      const inMonth = day.getMonth() === calendarMonthIndex
                      const isToday = day.toDateString() === todayKey
                      return (
                        <button
                          key={day.toISOString()}
                          type="button"
                          className={`h-9 rounded-xl border text-xs font-black transition-colors ${
                            isToday
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : inMonth
                                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10'
                                : 'border-transparent text-slate-300 dark:text-slate-700'
                          }`}
                        >
                          {day.getDate()}
                        </button>
                      )
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCalendarMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}
                    className="mt-3 h-10 w-full rounded-2xl border border-slate-200 bg-slate-50 text-xs font-black uppercase tracking-widest text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                  >
                    Today
                  </button>
                </div>
              )}
            </div>
        </>
      )}
    </header>
  )
}
