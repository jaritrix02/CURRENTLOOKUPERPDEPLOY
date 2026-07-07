import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Search, ChevronDown, ChevronUp, X, Check, Filter, RotateCcw, ArrowUpDown } from 'lucide-react'

// ===== UTILITY FUNCTIONS =====
const getFieldValue = (obj, field) => {
  if (!field || !field.includes('.')) return obj?.[field]
  return field.split('.').reduce((o, key) => o?.[key], obj)
}

const formatFilterValue = (v) => {
  if (v === true) return 'Yes'
  if (v === false) return 'No'
  if (v === null || v === undefined) return '(Blank)'
  return v
}

const getColumnType = (data, field) => {
  const nonEmpty = data.map(r => getFieldValue(r, field)).filter(v => v !== null && v !== undefined && v !== '')
  if (nonEmpty.length === 0) return 'text'
  const types = new Set()
  nonEmpty.forEach(v => {
    if (typeof v === 'boolean') types.add('boolean')
    else if (typeof v === 'number') types.add('number')
    else if (!isNaN(Number(v))) types.add('number')
    else if (!isNaN(Date.parse(v))) types.add('date')
    else types.add('text')
  })
  return types.size === 1 ? [...types][0] : 'text'
}

const getUniqueValues = (data, field) => {
  const seen = new Set()
  return data
    .map(r => getFieldValue(r, field))
    .filter(v => {
      if (v === null || v === undefined) return false
      if (seen.has(v)) return false
      seen.add(v)
      return true
    })
}

const countValues = (data, field, value) => {
  const rawField = (v) => getFieldValue(v, field)
  if (value === '__blank__') return data.filter(r => !rawField(r) && rawField(r) !== false).length
  return data.filter(r => rawField(r) === value).length
}

const hasBlank = (data, field) => data.some(r => {
  const v = getFieldValue(r, field)
  return v === null || v === undefined || v === ''
})

// ===== SORT OPTIONS =====
function SortOptions({ columnType, currentSort, onSort }) {
  const getSortOptions = () => {
    if (columnType === 'number') return [
      { key: 'asc', label: 'Smallest → Largest' },
      { key: 'desc', label: 'Largest → Smallest' }
    ]
    if (columnType === 'date') return [
      { key: 'asc', label: 'Oldest → Newest' },
      { key: 'desc', label: 'Newest → Oldest' }
    ]
    return [
      { key: 'asc', label: 'Sort A → Z' },
      { key: 'desc', label: 'Sort Z → A' }
    ]
  }

  return (
    <div className="border-b border-slate-200 dark:border-slate-700 pb-2 mb-2">
      <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 px-3">Sort</div>
      {getSortOptions().map(opt => (
        <button
          key={opt.key}
          onClick={() => onSort(opt.key)}
          className={`w-full text-left px-3 py-1.5 text-sm rounded-md flex items-center gap-2 transition-colors ${
            currentSort === opt.key
              ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300'
              : 'hover:bg-slate-100 dark:hover:bg-slate-700/50 text-slate-700 dark:text-slate-300'
          }`}
        >
          {opt.key === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {opt.label}
        </button>
      ))}
    </div>
  )
}

// ===== ADVANCED FILTER =====
function AdvancedFilter({ columnType, operator, value, value2, onOperatorChange, onValueChange, onValue2Change }) {
  const getOperators = () => {
    if (columnType === 'number') return [
      { key: 'equals', label: 'Equals' },
      { key: 'notEquals', label: 'Not Equals' },
      { key: 'greaterThan', label: 'Greater Than' },
      { key: 'greaterThanEqual', label: 'Greater Than Equal' },
      { key: 'lessThan', label: 'Less Than' },
      { key: 'lessThanEqual', label: 'Less Than Equal' },
      { key: 'between', label: 'Between' }
    ]
    if (columnType === 'date') return [
      { key: 'equals', label: 'Equals' },
      { key: 'before', label: 'Before' },
      { key: 'after', label: 'After' },
      { key: 'today', label: 'Today' },
      { key: 'yesterday', label: 'Yesterday' },
      { key: 'thisWeek', label: 'This Week' },
      { key: 'lastWeek', label: 'Last Week' },
      { key: 'thisMonth', label: 'This Month' },
      { key: 'lastMonth', label: 'Last Month' },
      { key: 'thisYear', label: 'This Year' },
      { key: 'customRange', label: 'Custom Range' }
    ]
    if (columnType === 'boolean') return [
      { key: 'equals', label: 'Equals' },
      { key: 'notEquals', label: 'Not Equals' }
    ]
    return [
      { key: 'contains', label: 'Contains' },
      { key: 'notContains', label: 'Does Not Contain' },
      { key: 'startsWith', label: 'Starts With' },
      { key: 'endsWith', label: 'Ends With' },
      { key: 'equals', label: 'Equals' },
      { key: 'notEquals', label: 'Not Equals' }
    ]
  }

  const renderInput = () => {
    if (columnType === 'date') {
      const today = new Date().toISOString().split('T')[0]
      if (['today','yesterday','tomorrow','thisWeek','lastWeek','thisMonth','lastMonth','thisYear'].includes(operator)) {
        return <div className="px-3 py-2 text-xs text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/10 rounded-md">Filter applied: {operator}</div>
      }
      return (
        <div className="space-y-2 px-3">
          <input type="date" value={value || today} onChange={e => onValueChange(e.target.value)} className="w-full px-3 py-1.5 text-sm border rounded-lg bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600" />
          {operator === 'customRange' && (
            <input type="date" value={value2 || today} onChange={e => onValue2Change(e.target.value)} className="w-full px-3 py-1.5 text-sm border rounded-lg bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600" placeholder="End date" />
          )}
        </div>
      )
    }
    if (columnType === 'boolean') {
      return (
        <div className="flex gap-2 px-3">
          <button onClick={() => onValueChange('true')} className={`flex-1 px-3 py-2 text-sm rounded-lg border transition-colors ${value === 'true' ? 'bg-green-50 border-green-300 text-green-700' : 'border-slate-200 hover:bg-slate-50'}`}>True</button>
          <button onClick={() => onValueChange('false')} className={`flex-1 px-3 py-2 text-sm rounded-lg border transition-colors ${value === 'false' ? 'bg-red-50 border-red-300 text-red-700' : 'border-slate-200 hover:bg-slate-50'}`}>False</button>
        </div>
      )
    }
    if (operator === 'between') {
      return (
        <div className="flex gap-2 px-3">
          <input type="number" value={value || ''} onChange={e => onValueChange(e.target.value)} placeholder="Min" className="w-1/2 px-3 py-1.5 text-sm border rounded-lg" />
          <input type="number" value={value2 || ''} onChange={e => onValue2Change(e.target.value)} placeholder="Max" className="w-1/2 px-3 py-1.5 text-sm border rounded-lg" />
        </div>
      )
    }
    if (columnType === 'number') {
      return (
        <div className="px-3">
          <input type="number" value={value || ''} onChange={e => onValueChange(e.target.value)} placeholder="Enter value" className="w-full px-3 py-1.5 text-sm border rounded-lg" />
        </div>
      )
    }
    return (
      <div className="px-3">
        <input type="text" value={value || ''} onChange={e => onValueChange(e.target.value)} placeholder="Enter text..." className="w-full px-3 py-1.5 text-sm border rounded-lg" />
      </div>
    )
  }

  return (
    <div className="border-t border-slate-200 dark:border-slate-700 pt-3 pb-1 space-y-2">
      <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-3 mb-1">Advanced Filter</div>
      <div className="px-3">
        <select value={operator} onChange={e => onOperatorChange(e.target.value)} className="w-full px-3 py-1.5 text-sm border rounded-lg bg-white dark:bg-slate-700">
          {getOperators().map(op => (
            <option key={op.key} value={op.key}>{op.label}</option>
          ))}
        </select>
      </div>
      {operator !== 'today' && operator !== 'yesterday' && operator !== 'tomorrow' && operator !== 'thisWeek' && operator !== 'lastWeek' && operator !== 'thisMonth' && operator !== 'lastMonth' && operator !== 'thisYear' && renderInput()}
    </div>
  )
}

// ===== MAIN FILTER COMPONENT =====
export default function ExcelColumnFilter({
  field,
  label,
  data = [],
  value,
  onChange,
  onSort,
  currentSort
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedValues, setSelectedValues] = useState(new Set())
  const [advancedOp, setAdvancedOp] = useState('contains')
  const [advancedVal, setAdvancedVal] = useState('')
  const [advancedVal2, setAdvancedVal2] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [popupStyle, setPopupStyle] = useState({})
  const [hasBeenFiltered, setHasBeenFiltered] = useState(false)

  const btnRef = useRef(null)
  const popupRef = useRef(null)
  const searchRef = useRef(null)

  const columnType = getColumnType(data, field)
  const allValues = useMemo(() => getUniqueValues(data, field), [data, field])
  const blanksExist = useMemo(() => hasBlank(data, field), [data, field])
  const isFiltered = hasBeenFiltered || (value && (Array.isArray(value) ? value.length > 0 : value !== null && value !== undefined && value !== ''))

  // Search filter
  const filteredValues = useMemo(() => {
    if (!search) return allValues
    const s = search.toLowerCase()
    return allValues.filter(v => String(v).toLowerCase().includes(s))
  }, [allValues, search])

  // Auto focus
  useEffect(() => {
    if (isOpen) setTimeout(() => searchRef.current?.focus(), 50)
  }, [isOpen])

  // Close on outside click / escape
  useEffect(() => {
    if (!isOpen) return
    const handleClick = (e) => {
      if (popupRef.current && !popupRef.current.contains(e.target) &&
          btnRef.current && !btnRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    const handleEscape = (e) => { if (e.key === 'Escape') setIsOpen(false) }
    document.addEventListener('mousedown', handleClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen])

  // Position popup
  useEffect(() => {
    if (!isOpen || !btnRef.current) return
    const rect = btnRef.current.getBoundingClientRect()
    const popupW = 320
    let left = rect.left
    if (left + popupW > window.innerWidth - 20) left = window.innerWidth - popupW - 20
    if (left < 10) left = 10
    setPopupStyle({
      top: rect.bottom + 4,
      left,
      width: Math.min(popupW, window.innerWidth - 40)
    })
  }, [isOpen])

  // Init selected values from prop
  useEffect(() => {
    if (value && Array.isArray(value)) {
      setSelectedValues(new Set(value))
      setHasBeenFiltered(value.length > 0)
    } else if (value && !Array.isArray(value)) {
      setSelectedValues(new Set([value]))
      setHasBeenFiltered(true)
    } else {
      setSelectedValues(new Set())
      setHasBeenFiltered(false)
    }
  }, [value])

  const isAllSelected = filteredValues.length > 0 && filteredValues.every(v => selectedValues.has(v))

  const toggleValue = (v) => {
    setSelectedValues(prev => {
      const next = new Set(prev)
      if (next.has(v)) next.delete(v)
      else next.add(v)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (isAllSelected) {
      filteredValues.forEach(v => selectedValues.delete(v))
      setSelectedValues(new Set(selectedValues))
    } else {
      filteredValues.forEach(v => selectedValues.add(v))
      setSelectedValues(new Set(selectedValues))
    }
  }

  const handleApply = () => {
    setHasBeenFiltered(selectedValues.size > 0 || (showAdvanced && advancedVal))
    onChange({
      column: field,
      values: Array.from(selectedValues),
      hasAdvanced: showAdvanced,
      advancedOp,
      advancedVal,
      advancedVal2,
      hasBlanks: selectedValues.has('__blank__')
    })
    setIsOpen(false)
  }

  const handleClear = () => {
    setSelectedValues(new Set())
    setSearch('')
    setAdvancedOp('contains')
    setAdvancedVal('')
    setAdvancedVal2('')
    setShowAdvanced(false)
    setHasBeenFiltered(false)
    onChange({ column: field, values: [], operator: 'clear' })
    setIsOpen(false)
  }

  const handleSort = (dir) => {
    if (onSort) {
      onSort(field, dir)
    }
    setIsOpen(false)
  }

  return (
    <div className="relative inline-flex items-center">
      <button
        ref={btnRef}
        onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen) }}
        className={`inline-flex items-center justify-center rounded transition-colors ${
          isFiltered
            ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20'
            : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
        } print:hidden`}
        title={`Filter ${label}`}
      >
        {isFiltered ? <Filter size={14} className="fill-blue-600" /> : <Filter size={14} />}
      </button>

      {isOpen && createPortal(
        <div
          ref={popupRef}
          className="fixed z-[9999] bg-white dark:bg-slate-800 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          style={popupStyle}
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-3 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{label}</span>
            <button onClick={() => setIsOpen(false)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"><X size={14} /></button>
          </div>

          <div className="max-h-[440px] overflow-y-auto" style={{ overscrollBehavior: 'contain' }}>
            {/* Sort */}
            <SortOptions columnType={columnType} currentSort={currentSort} onSort={handleSort} />

            {/* Search */}
            <div className="px-3 pb-2">
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input ref={searchRef} type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search..." className="w-full pl-8 pr-3 py-1.5 text-sm border rounded-lg bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all" />
              </div>
            </div>

            {/* Select All */}
            <div className="flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer border-b border-slate-100 dark:border-slate-700" onClick={toggleSelectAll}>
              <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors shrink-0 ${isAllSelected ? 'bg-blue-600 border-blue-600' : 'border-slate-300 dark:border-slate-500'}`}>
                {isAllSelected && <Check size={12} className="text-white" />}
              </div>
              <span className="text-sm text-slate-600 dark:text-slate-400">(Select All)</span>
            </div>

            {/* Values */}
            <div className="max-h-[200px] overflow-y-auto py-1">
              {filteredValues.map(v => {
                const isSelected = selectedValues.has(v)
                return (
                  <div key={String(v)} onClick={() => toggleValue(v)} className={`flex items-center gap-2 px-3 py-1.5 cursor-pointer transition-colors ${isSelected ? 'bg-blue-50 dark:bg-blue-900/10' : 'hover:bg-slate-50 dark:hover:bg-slate-700/50'}`}>
                    <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors shrink-0 ${isSelected ? 'bg-blue-600 border-blue-600' : 'border-slate-300 dark:border-slate-500'}`}>
                      {isSelected && <Check size={12} className="text-white" />}
                    </div>
                    <span className="text-sm text-slate-700 dark:text-slate-300 truncate flex-1">{formatFilterValue(v) ?? String(v)}</span>
                    <span className="text-[11px] text-slate-400 shrink-0">({countValues(data, field, v)})</span>
                  </div>
                )
              })}

              {blanksExist && (
                <div onClick={() => toggleValue('__blank__')} className={`flex items-center gap-2 px-3 py-1.5 cursor-pointer transition-colors ${selectedValues.has('__blank__') ? 'bg-blue-50 dark:bg-blue-900/10' : 'hover:bg-slate-50 dark:hover:bg-slate-700/50'}`}>
                  <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors shrink-0 ${selectedValues.has('__blank__') ? 'bg-blue-600 border-blue-600' : 'border-slate-300 dark:border-slate-500'}`}>
                    {selectedValues.has('__blank__') && <Check size={12} className="text-white" />}
                  </div>
                  <span className="text-sm italic text-slate-400">(Blanks)</span>
                  <span className="text-[11px] text-slate-400 shrink-0">({countValues(data, field, '__blank__')})</span>
                </div>
              )}

              {filteredValues.length === 0 && (
                <div className="text-center py-8 text-sm text-slate-400">No values match</div>
              )}
            </div>

            {/* Advanced Filter Toggle */}
            <button onClick={() => setShowAdvanced(!showAdvanced)} className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/10 border-t border-slate-100 dark:border-slate-700 transition-colors">
              <span>{showAdvanced ? 'Hide' : 'Show'} Advanced Filter</span>
              {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {showAdvanced && (
              <AdvancedFilter
                columnType={columnType}
                operator={advancedOp}
                value={advancedVal}
                value2={advancedVal2}
                onOperatorChange={setAdvancedOp}
                onValueChange={setAdvancedVal}
                onValue2Change={setAdvancedVal2}
              />
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 px-3 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700">
            <button onClick={handleClear} className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors flex items-center gap-1">
              <RotateCcw size={12} /> Clear
            </button>
            <button onClick={handleApply} className="px-4 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors">
              Apply
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
