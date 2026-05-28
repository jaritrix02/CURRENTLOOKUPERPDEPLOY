import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  format, addMonths, subMonths, startOfMonth, endOfMonth,
  startOfWeek, endOfWeek, isSameMonth, isSameDay,
  eachDayOfInterval, isToday
} from 'date-fns'

const CALENDAR_WIDTH = 292
const VIEWPORT_GAP = 12

const toDate = (value) => {
  if (!value) return null
  const parsed = parseTypedDate(value, 'date') || new Date(value)
  return Number.isNaN(parsed?.getTime?.()) ? null : parsed
}

const formatInputValue = (date, mode) => {
  if (!date) return ''
  return mode === 'month' ? format(date, 'yyyy-MM') : format(date, 'dd/MM/yyyy')
}

const formatOutputValue = (date, mode) => {
  if (!date) return ''
  return mode === 'month' ? format(date, 'yyyy-MM') : format(date, 'yyyy-MM-dd')
}

const maskDateInput = (value) => {
  const clean = String(value || '').replace(/[^\d/]/g, '')
  const digits = clean.replace(/\D/g, '').slice(0, 8)
  const slashCount = (clean.match(/\//g) || []).length

  if (!digits) return ''
  let output = digits.slice(0, 2)
  if (digits.length > 2 || (digits.length === 2 && slashCount >= 1)) output += '/'
  if (digits.length > 2) output += digits.slice(2, 4)
  if (digits.length > 4 || (digits.length === 4 && slashCount >= 2)) output += '/'
  if (digits.length > 4) output += digits.slice(4, 8)
  return output
}

const parseTypedDate = (value, mode) => {
  const text = String(value || '').trim()
  if (!text) return null

  if (mode === 'month') {
    const match = text.match(/^(\d{4})-(\d{1,2})$/)
    if (!match) return null
    const year = Number(match[1])
    const month = Number(match[2]) - 1
    const date = new Date(year, month, 1)
    return date.getFullYear() === year && date.getMonth() === month ? date : null
  }

  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  const indian = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  const parts = iso
    ? { year: Number(iso[1]), month: Number(iso[2]) - 1, day: Number(iso[3]) }
    : indian
    ? { year: Number(indian[3]), month: Number(indian[2]) - 1, day: Number(indian[1]) }
    : null

  if (!parts) return null
  const date = new Date(parts.year, parts.month, parts.day)
  return date.getFullYear() === parts.year && date.getMonth() === parts.month && date.getDate() === parts.day ? date : null
}

export function CalendarPicker({ value, onChange, label, placeholder = "Select Date", mode = "date", placement = "top" }) {
  const [isOpen, setIsOpen]           = useState(false)
  const initialDate = mode === 'month' ? (value ? new Date(value) : null) : toDate(value)
  const [currentMonth, setCurrentMonth] = useState(initialDate || new Date())
  const [selectedDate, setSelectedDate] = useState(initialDate)
  const [inputValue, setInputValue]   = useState(
    initialDate ? formatInputValue(initialDate, mode) : ''
  )
  const [view, setView] = useState(mode)
  const [dropdownStyle, setDropdownStyle] = useState({ top: 0, left: 0, width: CALENDAR_WIDTH })
  const containerRef = useRef(null)
  const dropdownRef = useRef(null)

  useEffect(() => {
    if (value) {
      const nextDate = mode === 'month' ? new Date(value) : toDate(value)
      setInputValue(formatInputValue(nextDate, mode))
      setSelectedDate(nextDate)
      setCurrentMonth(nextDate || new Date())
    } else {
      setInputValue('')
      setSelectedDate(null)
    }
  }, [value, mode])

  useEffect(() => {
    const handleClickOutside = (e) => {
      const clickedTrigger = containerRef.current && containerRef.current.contains(e.target)
      const clickedDropdown = dropdownRef.current && dropdownRef.current.contains(e.target)
      if (!clickedTrigger && !clickedDropdown) setIsOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    if (!isOpen) return

    const updatePosition = () => {
      const trigger = containerRef.current
      if (!trigger) return

      const rect = trigger.getBoundingClientRect()
      const panelHeight = dropdownRef.current?.offsetHeight || 360
      const spaceAbove = rect.top - VIEWPORT_GAP
      const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_GAP
      const shouldOpenAbove = placement === 'top'
        ? spaceAbove >= panelHeight || spaceBelow < panelHeight
        : spaceBelow < panelHeight && spaceAbove > spaceBelow

      let top = shouldOpenAbove ? rect.top - panelHeight - 8 : rect.bottom + 8
      top = Math.max(VIEWPORT_GAP, Math.min(top, window.innerHeight - panelHeight - VIEWPORT_GAP))

      let left = rect.left
      left = Math.max(VIEWPORT_GAP, Math.min(left, window.innerWidth - CALENDAR_WIDTH - VIEWPORT_GAP))

      setDropdownStyle({ top, left, width: CALENDAR_WIDTH })
    }

    updatePosition()
    const frame = requestAnimationFrame(updatePosition)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [isOpen, placement, view, currentMonth])

  const navigate = (dir) => {
    const step = view === 'year' ? 120 : view === 'month' ? 12 : 1
    setCurrentMonth(dir === 'next' ? addMonths(currentMonth, step) : subMonths(currentMonth, step))
  }

  const handleInputChange = (e) => {
    const val = mode === 'month' ? e.target.value : maskDateInput(e.target.value)
    setInputValue(val)
    if (!val.trim()) {
      setSelectedDate(null)
      onChange('')
      return
    }

    const parsed = parseTypedDate(val, mode)
    if (parsed) {
      setSelectedDate(parsed)
      setCurrentMonth(parsed)
      onChange(formatOutputValue(parsed, mode))
    }
  }

  const handleInputBlur = () => {
    const parsed = parseTypedDate(inputValue, mode)
    if (parsed) {
      setInputValue(formatInputValue(parsed, mode))
      setSelectedDate(parsed)
      setCurrentMonth(parsed)
      onChange(formatOutputValue(parsed, mode))
    } else if (inputValue.trim()) {
      const lastDate = mode === 'month' ? (value ? new Date(value) : null) : toDate(value)
      setInputValue(formatInputValue(lastDate, mode))
    }
  }

  const applySelectedDate = (date) => {
    setSelectedDate(date)
    setCurrentMonth(date)
    onChange(formatOutputValue(date, mode))
    setInputValue(formatInputValue(date, mode))
    setIsOpen(false)
  }

  const handleToday = () => {
    const today = new Date()
    setSelectedDate(today)
    setCurrentMonth(today)
    onChange(formatOutputValue(today, mode))
    setInputValue(formatInputValue(today, mode))
    setIsOpen(false)
  }

  const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
  const MONTHS     = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

  const calendarDays = eachDayOfInterval({
    start: startOfWeek(startOfMonth(currentMonth)),
    end:   endOfWeek(endOfMonth(startOfMonth(currentMonth)))
  })

  const startYear = currentMonth.getFullYear() - 6
  const years = Array.from({ length: 18 }, (_, i) => startYear + i)

  return (
    <div className="relative w-full" ref={containerRef}>

      {/* Label */}
      {label && (
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
            {label}
          </label>
        </div>
      )}

      {/* Input Trigger */}
      <div
        className={`
          relative flex h-[40px] items-center gap-3
          bg-white dark:bg-slate-900/80
          border rounded px-4
          group
          ${isOpen
            ? 'border-indigo-500 ring-2 ring-indigo-500/10'
            : 'border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
          }
        `}
      >

        <input
          type="text"
          value={inputValue}
          placeholder={mode === 'month' ? placeholder : 'dd/mm/yyyy'}
          inputMode={mode === 'month' ? 'text' : 'numeric'}
          maxLength={mode === 'month' ? undefined : 10}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          className="
            flex-1 min-w-0 bg-transparent border-none outline-none
            text-sm font-bold uppercase tracking-wide
            text-black dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600
            cursor-text
          "
        />

        {/* Calendar icon */}
        <button
          type="button"
          onMouseDown={e => e.preventDefault()}
          onClick={() => setIsOpen(o => !o)}
          className={`shrink-0 ${isOpen ? 'text-black dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <rect x="3" y="4" width="18" height="18" rx="3" strokeWidth={2} />
            <path d="M8 2v4M16 2v4M3 10h18" strokeWidth={2} strokeLinecap="round" />
          </svg>
        </button>

      </div>

      {/* Dropdown Panel */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={dropdownRef}
          className={`
            fixed z-[9999]
            bg-white dark:bg-[#0d1117]
            border border-slate-200 dark:border-slate-800
            rounded-2xl overflow-hidden
            shadow-[0_20px_60px_-10px_rgba(0,0,0,0.25)]
            dark:shadow-[0_20px_60px_-10px_rgba(0,0,0,0.6)]
          `}
          style={dropdownStyle}
        >
          {/* ── HEADER ── */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
            <button
              onClick={() => navigate('prev')}
              className="
                w-7 h-7 flex items-center justify-center
                rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800
                text-slate-500 dark:text-slate-400
                hover:text-black dark:hover:text-white
              "
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
              </svg>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setView(v => v === 'month' ? 'date' : 'month')}
                className="
                  px-3 py-1 rounded-lg
                  text-[11px] font-black uppercase tracking-widest
                  text-black dark:text-white
                  hover:bg-slate-100 dark:hover:bg-slate-800
                "
              >
                {format(currentMonth, 'MMMM')}
              </button>
              <button
                onClick={() => setView(v => v === 'year' ? 'date' : 'year')}
                className="
                  px-3 py-1 rounded-lg
                  text-[11px] font-black uppercase tracking-widest
                  text-slate-500 dark:text-slate-400
                  hover:bg-slate-100 dark:hover:bg-slate-800
                  hover:text-black dark:hover:text-white
                "
              >
                {format(currentMonth, 'yyyy')}
              </button>
            </div>

            <button
              onClick={() => navigate('next')}
              className="
                w-7 h-7 flex items-center justify-center
                rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800
                text-slate-500 dark:text-slate-400
                hover:text-black dark:hover:text-white
              "
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          {/* ── BODY ── */}
          <div className="p-3">

            {/* YEAR GRID */}
            {view === 'year' && (
              <div className="grid grid-cols-3 gap-1.5">
                {years.map(y => {
                  const isSel = selectedDate && selectedDate.getFullYear() === y
                  const isCur = new Date().getFullYear() === y
                  return (
                    <button
                      key={y}
                      onClick={() => { setCurrentMonth(new Date(y, currentMonth.getMonth(), 1)); setView('month') }}
                      className={`
                        py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wide
                        ${isSel
                          ? 'bg-black dark:bg-white text-white dark:text-black shadow-md'
                          : isCur
                          ? 'border-2 border-black dark:border-white text-black dark:text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-black dark:hover:text-white'
                        }
                      `}
                    >
                      {y}
                    </button>
                  )
                })}
              </div>
            )}

            {/* MONTH GRID */}
            {view === 'month' && (
              <div className="grid grid-cols-3 gap-1.5">
                {MONTHS.map((m, i) => {
                  const isSel = selectedDate &&
                    selectedDate.getMonth() === i &&
                    selectedDate.getFullYear() === currentMonth.getFullYear()
                  const isCur = new Date().getMonth() === i &&
                    new Date().getFullYear() === currentMonth.getFullYear()
                  return (
                    <button
                      key={m}
                      onClick={() => {
                        const nd = new Date(currentMonth.getFullYear(), i, 1)
                          if (mode === 'month') {
                          applySelectedDate(nd)
                        } else {
                          setCurrentMonth(nd); setView('date')
                        }
                      }}
                      className={`
                        py-3 rounded-xl text-[11px] font-black uppercase tracking-wide
                        ${isSel
                          ? 'bg-black dark:bg-white text-white dark:text-black shadow-md'
                          : isCur
                          ? 'border-2 border-black dark:border-white text-black dark:text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-black dark:hover:text-white'
                        }
                      `}
                    >
                      {m}
                    </button>
                  )
                })}
              </div>
            )}

            {/* DATE GRID */}
            {view === 'date' && (
              <>
                {/* Day Headers */}
                <div className="grid grid-cols-7 mb-1">
                  {DAY_LABELS.map(d => (
                    <div key={d} className="py-1.5 text-center text-[9px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-600">
                      {d}
                    </div>
                  ))}
                </div>

                {/* Day Cells */}
                <div className="grid grid-cols-7 gap-0.5">
                  {calendarDays.map((day, i) => {
                    const inMonth  = isSameMonth(day, currentMonth)
                    const isSel    = selectedDate && isSameDay(day, selectedDate)
                    const isT      = isToday(day)
                    return (
                      <button
                        key={i}
                        onClick={() => applySelectedDate(day)}
                        className={`
                          aspect-square flex items-center justify-center
                          text-[11px] font-bold rounded-xl
                          ${!inMonth ? 'text-slate-300 dark:text-slate-700 hover:text-slate-400' : ''}
                          ${isSel
                            ? 'bg-black dark:bg-white text-white dark:text-black shadow-md font-black'
                            : inMonth
                              ? 'text-black dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                              : ''
                          }
                          ${isT && !isSel ? 'border-2 border-black dark:border-white font-black' : ''}
                        `}
                      >
                        {format(day, 'd')}
                      </button>
                    )
                  })}
                </div>
              </>
            )}
          </div>

          {/* ── FOOTER ── */}
          <div className="
            flex items-center justify-between
            px-4 py-3
            border-t border-slate-100 dark:border-slate-800
            bg-slate-50 dark:bg-slate-900/50
          ">
            <div className="flex items-center gap-2 ml-auto">
              <button
                onClick={handleToday}
                className="
                  px-3 py-1.5 rounded-lg
                  text-[10px] font-black uppercase tracking-widest
                  text-black dark:text-white
                  bg-slate-100 dark:bg-slate-800
                  hover:bg-slate-200 dark:hover:bg-slate-700
                "
              >
                Today
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
