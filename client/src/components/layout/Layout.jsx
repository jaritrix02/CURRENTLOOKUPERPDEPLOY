import { Suspense, useEffect, useRef, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Outlet, useLocation } from 'react-router-dom'
import ModuleRail from './ModuleRail'
import Topbar from './Topbar'
import { fetchMe } from '../../store/slices/authSlice'

const MODULE_PREFIXES = [
  '/admin',
  '/admin/tasks',
  '/tasks',
  '/hr',
  '/purchase',
  '/inventory',
  '/gate',
  '/manufacturing',
  '/costing',
  '/qc',
  '/ci',
  '/maintenance',
  '/masters',
  '/sales',
  '/partners',
  '/reports'
]

const isFullscreenModulePath = (pathname) => (
  pathname === '/' || MODULE_PREFIXES.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))
)

export default function Layout() {
  const location = useLocation()
  const dispatch = useDispatch()
  const isModuleWorkspace = isFullscreenModulePath(location.pathname)
  const showModuleRail = isModuleWorkspace
  const [desktopRailVisible, setDesktopRailVisible] = useState(true)
  const [mobileRailOpen, setMobileRailOpen] = useState(false)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const refreshTimerRef = useRef(null)

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches) {
      setMobileRailOpen(false)
    }
  }, [location.pathname, location.search])

  const toggleRail = () => {
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches) {
      setDesktopRailVisible(open => !open)
      return
    }
    setMobileRailOpen(open => !open)
  }

  useEffect(() => {
    const normalize = (value) => {
      const text = String(value || '').replace(/\s+/g, ' ').trim()
      if (!text) return ''
      const numeric = Number(text.replace(/[\u20b9Rs.,\s]/gi, ''))
      if (!Number.isNaN(numeric) && /[\d]/.test(text)) return numeric
      const time = Date.parse(text)
      if (!Number.isNaN(time) && /\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}\s+[a-z]{3,}/i.test(text)) return time
      return text.toLowerCase()
    }

    const handleHeaderSort = (event) => {
      if (event.target.closest('button,a,input,label,select,textarea')) return
      const header = event.target.closest('.record-table-card th, .table-container th')
      if (!header) return
      if (header.querySelector('button,a,input,label,select,textarea')) return
      const text = header.textContent.trim().toLowerCase()
      if (!text || text === 'actions') return
      const table = header.closest('table')
      const body = table?.querySelector('tbody')
      if (!table || !body) return
      const headers = Array.from(header.parentElement.children)
      const index = headers.indexOf(header)
      if (index < 0) return
      const nextDirection = header.dataset.sortDir === 'asc' ? 'desc' : 'asc'
      headers.forEach(cell => delete cell.dataset.sortDir)
      header.dataset.sortDir = nextDirection
      const direction = nextDirection === 'asc' ? 1 : -1
      const rows = Array.from(body.querySelectorAll(':scope > tr')).filter(row => row.children.length > 1)
      rows
        .sort((left, right) => {
          const a = normalize(left.children[index]?.textContent)
          const b = normalize(right.children[index]?.textContent)
          if (a === b) return 0
          if (a === '') return 1
          if (b === '') return -1
          return a > b ? direction : -direction
        })
        .forEach(row => body.appendChild(row))
    }

    document.addEventListener('click', handleHeaderSort)
    return () => document.removeEventListener('click', handleHeaderSort)
  }, [])

  useEffect(() => {
    const canScrollVertically = (node, deltaY) => {
      if (!node) return false
      if (node.scrollHeight <= node.clientHeight) return false
      if (deltaY > 0) return node.scrollTop + node.clientHeight < node.scrollHeight - 1
      if (deltaY < 0) return node.scrollTop > 0
      return false
    }

    const handleHorizontalWheel = (event) => {
      const scroller = event.target.closest?.('[data-horizontal-scroll="true"], .record-table-card > .overflow-x-auto, .record-table-card > .overflow-auto, .table-container, .overflow-x-auto')
      if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return

      const nestedVertical = event.target.closest?.('[data-dashboard-column-scroll="true"]')
      if (nestedVertical && canScrollVertically(nestedVertical, event.deltaY)) return

      const hasHorizontalIntent = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)
      const atVerticalLimit = !canScrollVertically(scroller, event.deltaY)
      if (!hasHorizontalIntent && !atVerticalLimit) return

      const delta = hasHorizontalIntent && Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
      if (!delta) return
      event.preventDefault()
      scroller.scrollLeft += delta
    }

    document.addEventListener('wheel', handleHorizontalWheel, { passive: false })
    return () => document.removeEventListener('wheel', handleHorizontalWheel)
  }, [])

  useEffect(() => {
    let socketRef = null
    let cancelled = false
    const scheduleRefresh = () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current)
      refreshTimerRef.current = window.setTimeout(() => {
        setRefreshVersion(version => version + 1)
      }, 140)
    }

    const handleLocalMutation = () => scheduleRefresh()
    const handleSocketEvent = (eventName) => {
      if (!eventName || String(eventName).startsWith('notification:')) return
      if (eventName === 'access:updated') dispatch(fetchMe())
      scheduleRefresh()
    }

    window.addEventListener('nexuserp:records-mutated', handleLocalMutation)
    window.addEventListener('nexuserp:mutation', handleLocalMutation)
    window.addEventListener('nexuserp:soft-refresh', handleLocalMutation)
    import('../../services/socket').then(({ socket }) => {
      if (cancelled) return
      socketRef = socket
      socket.onAny(handleSocketEvent)
    })
    return () => {
      cancelled = true
      window.removeEventListener('nexuserp:records-mutated', handleLocalMutation)
      window.removeEventListener('nexuserp:mutation', handleLocalMutation)
      window.removeEventListener('nexuserp:soft-refresh', handleLocalMutation)
      socketRef?.offAny(handleSocketEvent)
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current)
    }
  }, [dispatch])

  return (
    <div className="m-0 flex h-[100dvh] w-screen overflow-hidden bg-background p-0 text-foreground transition-colors duration-200 sm:h-screen">
      <div className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar
          showRailToggle={showModuleRail}
          railOpen={mobileRailOpen}
          onToggleRail={toggleRail}
          onCloseRail={() => setMobileRailOpen(false)}
        />
        
        <main className="custom-scrollbar flex-1 overflow-x-hidden overflow-y-auto sm:overflow-hidden">
          <div className={`mx-auto flex min-h-full w-full flex-col sm:h-full sm:min-h-0 ${isModuleWorkspace ? 'max-w-none p-2 sm:p-4' : 'max-w-[1760px] p-4 sm:p-6 lg:p-8'}`}>
            <div className={`flex min-h-0 flex-1 flex-col sm:flex-row ${showModuleRail && desktopRailVisible ? 'sm:gap-4' : ''}`}>
              {showModuleRail && (
                <ModuleRail
                  desktopVisible={desktopRailVisible}
                  mobileOpen={mobileRailOpen}
                  onMobileClose={() => setMobileRailOpen(false)}
                />
              )}
              <div className="min-w-0 flex-1 sm:min-h-0">
                <Suspense fallback={<RouteContentLoader />}>
                  <Outlet key={`${location.pathname}${location.search}`} />
                </Suspense>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

function RouteContentLoader() {
  return (
    <div className="flex h-full min-h-[420px] items-center justify-center rounded-[28px] border border-slate-200/80 bg-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-[#111722]/70">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="h-12 w-12 animate-spin rounded-full border-2 border-blue-600/10 border-t-blue-600 dark:border-cyan-300/10 dark:border-t-cyan-300" />
        <div>
          <p className="text-xs font-black uppercase tracking-[0.24em] text-slate-900 dark:text-white">Loading Module</p>
          <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-500">Preparing page workspace</p>
        </div>
      </div>
    </div>
  )
}
