import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Filter, Search, X, CheckSquare, Square } from 'lucide-react'

const MAX_RENDERED_OPTIONS = 120

export default function ExcelFilter({
  label,
  options = [],
  value = null,
  onChange,
  labelKey = 'label',
  valueKey = 'value',
  placeholder = 'Select...',
  multiple = true,
  loading = false,
  onOpen,
  compact = false
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [draftMode, setDraftMode] = useState('all')
  const [draft, setDraft] = useState([])
  const [dropdownStyle, setDropdownStyle] = useState({ top: -9999, left: -9999, width: 280, opacity: 0 })
  const rootRef = useRef(null)
  const dropdownRef = useRef(null)
  const deferredQuery = useDeferredValue(query)
  const safeOptions = useMemo(() => {
    const seen = new Set()
    return (options || []).filter(option => {
      const key = option?.[valueKey]
      if (key === undefined || key === null || key === '' || seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [options, valueKey])

  const appliedValues = useMemo(() => {
    if (value === null || value === undefined || value === '') return []
    return Array.isArray(value) ? value : [value]
  }, [value])

  const effectiveDraft = Array.isArray(draft) ? draft : []
  const allApplied = multiple
    ? (value === null || value === undefined || value === '' || (Array.isArray(value) && safeOptions.length > 0 && value.length === safeOptions.length))
    : (appliedValues.length === 0)
  const filteredActive = multiple ? !allApplied : (appliedValues.length > 0 && appliedValues[0] !== '')
  const draftSet = useMemo(() => new Set(effectiveDraft), [effectiveDraft])

  const { visibleOptions, totalMatches } = useMemo(() => {
    const normalizedQuery = deferredQuery.trim().toLowerCase()
    if (!normalizedQuery) {
      return {
        visibleOptions: safeOptions.slice(0, MAX_RENDERED_OPTIONS),
        totalMatches: safeOptions.length
      }
    }

    const matches = []
    let count = 0
    for (const option of safeOptions) {
      if (String(option[labelKey] || '').toLowerCase().includes(normalizedQuery)) {
        count += 1
        if (matches.length < MAX_RENDERED_OPTIONS) matches.push(option)
      }
    }
    return { visibleOptions: matches, totalMatches: count }
  }, [safeOptions, deferredQuery, labelKey])

  const visibleValues = useMemo(() => visibleOptions.map(o => o[valueKey]), [visibleOptions, valueKey])
  
  const isDraftSelected = (nextValue) => {
    if (!multiple) return draftSet.has(nextValue)
    if (draftMode === 'all') return false
    if (draftMode === 'exclude') return !draftSet.has(nextValue)
    return draftSet.has(nextValue)
  }

  const allVisibleSelected = useMemo(() => {
    if (visibleValues.length === 0) return false
    if (!multiple) return false
    if (draftMode === 'all') return false
    if (draftMode === 'exclude') return visibleValues.every(v => !draftSet.has(v))
    return visibleValues.every(v => draftSet.has(v))
  }, [visibleValues, multiple, draftMode, draftSet])

  const getDropdownPosition = () => {
    const trigger = rootRef.current
    if (!trigger) return dropdownStyle

    const rect = trigger.getBoundingClientRect()
    const panelWidth = Math.min(Math.max(rect.width, 280), Math.min(460, window.innerWidth - 24))
    const desiredHeight = 420
    const spaceBelow = window.innerHeight - rect.bottom - 16
    const spaceAbove = rect.top - 16
    const openAbove = spaceBelow < 260 && spaceAbove > spaceBelow
    const availableHeight = Math.max(240, (openAbove ? spaceAbove : spaceBelow) - 8)
    const panelHeight = Math.min(desiredHeight, availableHeight)
    
    let top = openAbove ? rect.top - panelHeight - 8 : rect.bottom + 8
    let left = rect.left

    if (left + panelWidth > window.innerWidth - 12) {
      left = window.innerWidth - panelWidth - 12
    }
    left = Math.max(12, left)
    top = Math.max(12, Math.min(top, window.innerHeight - panelHeight - 12))

    return {
      top,
      left,
      width: panelWidth,
      maxHeight: panelHeight,
      opacity: 1,
      visibility: 'visible',
      transformOrigin: openAbove ? 'bottom left' : 'top left'
    }
  }

  useEffect(() => {
    const handleMouseDown = (event) => {
      if (rootRef.current?.contains(event.target)) return
      if (dropdownRef.current?.contains(event.target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', handleMouseDown)
    return () => document.removeEventListener('mousedown', handleMouseDown)
  }, [])

  useEffect(() => {
    if (!open) return
    const updatePosition = () => setDropdownStyle(getDropdownPosition())
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])

  const openFilter = () => {
    setDraftMode(multiple && allApplied ? 'all' : 'custom')
    setDraft(multiple && allApplied ? [] : appliedValues)
    setQuery('')
    setOpen(true)
    onOpen?.()
  }

  const toggleValue = (nextValue) => {
    if (!multiple) {
      setDraftMode('custom')
      setDraft([nextValue])
      return
    }

    if (draftMode === 'all') {
      setDraftMode('custom')
      setDraft([nextValue])
      return
    }

    setDraft(previous => {
      const base = Array.isArray(previous) ? previous : []
      const exists = base.includes(nextValue)
      return exists
        ? base.filter(item => item !== nextValue)
        : [...base, nextValue]
    })
  }

  const toggleSelectAll = () => {
    if (!multiple || visibleValues.length === 0) return
    const visibleSet = new Set(visibleValues)

    if (draftMode === 'all') {
      setDraftMode('custom')
      setDraft(visibleValues)
      return
    }

    if (draftMode === 'exclude') {
      setDraft(previous => {
        const base = Array.isArray(previous) ? previous : []
        if (allVisibleSelected) {
          return Array.from(new Set([...base, ...visibleValues]))
        }
        return base.filter(v => !visibleSet.has(v))
      })
      return
    }

    setDraft(previous => {
      const base = Array.isArray(previous) ? previous : []
      if (allVisibleSelected) return base.filter(v => !visibleSet.has(v))
      return Array.from(new Set([...base, ...visibleValues]))
    })
  }

  const apply = () => {
    if (multiple) {
      if (draftMode === 'all') {
        onChange?.(null)
      } else if (draftMode === 'exclude') {
        if (effectiveDraft.length === 0) {
          onChange?.(null)
        } else {
          const excluded = new Set(effectiveDraft)
          const nextDraft = safeOptions.map(o => o[valueKey]).filter(v => !excluded.has(v))
          onChange?.(nextDraft.length === safeOptions.length ? null : nextDraft)
        }
      } else {
        onChange?.(safeOptions.length > 0 && effectiveDraft.length === safeOptions.length ? null : effectiveDraft)
      }
    } else {
      onChange?.(effectiveDraft[0] || '')
    }
    setOpen(false)
  }

  const clearFilter = () => {
    setDraftMode(multiple ? 'all' : 'custom')
    setDraft([])
    onChange?.(multiple ? null : '')
    setOpen(false)
  }

  const displayLabel = useMemo(() => {
    if (allApplied) return `All ${label || ''}`.trim() || 'All Selected'
    if (multiple && Array.isArray(value) && value.length === 0) return '0 Selected'
    if (appliedValues.length === 0) return placeholder
    if (!multiple) {
      const opt = safeOptions.find(o => o[valueKey] === appliedValues[0])
      return opt ? opt[labelKey] : placeholder
    }
    return `${appliedValues.length} Selected`
  }, [appliedValues, allApplied, multiple, safeOptions, labelKey, valueKey, placeholder, label, value])

  return (
    <div className="relative w-full" ref={rootRef}>
      {label && <p className={`label uppercase tracking-widest text-[10px] ${compact ? 'mb-1' : 'mb-1.5'}`}>{label}</p>}
      <button
        type="button"
        onClick={() => open ? setOpen(false) : openFilter()}
        className={`flex w-full items-center justify-between gap-3 border text-left shadow-sm backdrop-blur-xl transition-all ${compact ? 'h-9 rounded-xl px-3' : 'h-[42px] rounded-2xl px-3'} ${open ? 'border-blue-500 ring-4 ring-blue-500/10 dark:border-cyan-300/50 dark:ring-cyan-300/10' : 'border-slate-200/80 bg-white/80 dark:border-white/10 dark:bg-[#0d121b]'} hover:border-blue-400 focus:outline-none`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Filter size={14} className="text-gray-400" />
          <span className={`truncate text-xs font-bold uppercase tracking-tight ${filteredActive ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}>
            {displayLabel}
          </span>
        </span>
        <ChevronDown size={14} className={`shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && createPortal(
        <div 
          ref={dropdownRef}
          className="fixed z-[9999] flex flex-col overflow-hidden rounded-[22px] border border-slate-200/80 bg-white/95 shadow-[0_24px_90px_rgba(15,23,42,0.22)] ring-1 ring-black/5 backdrop-blur-2xl focus:outline-none dark:border-white/10 dark:bg-[#141922]/95 dark:shadow-[0_24px_90px_rgba(0,0,0,0.45)]"
          style={dropdownStyle}
        >
          {/* Search Box */}
          <div className="border-b border-slate-200/80 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/5">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                className="h-9 w-full rounded-xl border border-slate-200/80 bg-white pl-9 pr-8 text-xs font-bold outline-none transition-all focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-white/10 dark:bg-[#0d121b] dark:text-white dark:focus:border-cyan-300/50 dark:focus:ring-cyan-300/10"
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder="Search values..."
                autoFocus
              />
              {query && (
                <button onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600">
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          {/* Options List */}
          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-1.5">
            {multiple && !loading && (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-[11px] font-black uppercase tracking-widest text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5"
              >
                <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${allVisibleSelected ? 'border-slate-700 bg-slate-700 text-white dark:border-white dark:bg-white dark:text-slate-950' : 'border-gray-300 dark:border-gray-600'}`}>
                   {allVisibleSelected ? <CheckSquare size={11} /> : <Square size={11} />}
                </span>
                <span>{allVisibleSelected ? 'Clear shown' : 'Select shown'} {visibleOptions.length ? `(${visibleOptions.length})` : ''}</span>
              </button>
            )}

            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2">
                <Filter size={24} className="text-gray-200" />
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Loading values...</span>
              </div>
            ) : visibleOptions.length ? visibleOptions.map(option => {
              const checked = isDraftSelected(option[valueKey])
              return (
                <button
                  type="button"
                  key={String(option[valueKey])}
                  onClick={() => toggleValue(option[valueKey])}
                className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-[11px] font-black uppercase tracking-widest transition-colors ${checked ? 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-white/5'}`}
                >
                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked ? 'border-slate-700 bg-slate-700 text-white dark:border-white dark:bg-white dark:text-slate-950' : 'border-gray-300 dark:border-gray-600'}`}>
                    {checked && <Check size={11} />}
                  </span>
                  <span className="truncate flex-1">{option[labelKey]}</span>
                </button>
              )
            }) : (
              <div className="py-12 flex flex-col items-center justify-center gap-2">
                <Filter size={24} className="text-gray-200" />
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">No matching records</span>
              </div>
            )}
            {totalMatches > visibleOptions.length && (
              <div className="px-3 py-2 text-[10px] font-black uppercase tracking-widest text-slate-400">
                Showing first {visibleOptions.length} of {totalMatches}. Search to narrow.
              </div>
            )}
          </div>

          {/* Actions Footer */}
          <div className="flex items-center justify-between border-t border-slate-200/80 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/5">
            <button 
              type="button" 
              className="text-[10px] font-black uppercase tracking-widest text-gray-400 hover:text-rose-500 transition-colors" 
              onClick={clearFilter}
            >
              Clear Filter
            </button>
            <div className="flex gap-2">
              <button type="button" className="px-3 py-1.5 text-[10px] font-bold text-gray-500 hover:text-gray-700" onClick={() => setOpen(false)}>Cancel</button>
              <button type="button" disabled={!multiple && effectiveDraft.length === 0} className="btn-primary h-8 px-6 text-[10px] shadow-lg shadow-indigo-500/20 disabled:opacity-30 disabled:cursor-not-allowed" onClick={apply}>OK</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
