// Excel-style Filter Component - FilterPopup.tsx
import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { Search, X, Filter, Check, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react'
import { cn } from '../../utils/cn.utils'

// Column Types
const detectColumnType = (values) => {
  const sample = values.find(v => v !== null && v !== undefined && v !== '')
  if (!sample) return 'text'
  if (!isNaN(Number(sample))) return 'number'
  if (!isNaN(Date.parse(sample))) return 'date'
  if (typeof sample === 'boolean') return 'boolean'
  return 'text'
}

// Get unique values from array
const getUniqueValues = (data, field) => {
  const values = data.map(r => r[field])
  return [...new Set(values.filter(v => v !== null && v !== undefined && v !== ''))]
    .sort((a, b) => {
      if (typeof a === 'number' && typeof b === 'number') return a - b
      return String(a).localeCompare(String(b))
    })
}

// Search filter for values (case-insensitive, partial match)
const searchValues = (values, term) => {
  if (!term) return values
  const t = term.toLowerCase()
  return values.filter(v => String(v).toLowerCase().includes(t))
}

// Check if string is valid date
const isValidDate = (str) => {
  if (!str) return false
  const d = new Date(str)
  return d instanceof Date && !isNaN(d)
}

// Detect column type from data
export function detectColumnTypeFromData(data, field) {
  const values = data.map(r => r[field]).filter(v => v !== null && v !== undefined && v !== '')
  if (values.length === 0) return 'text'
  
  const types = new Set()
  values.forEach(v => {
    if (typeof v === 'number') types.add('number')
    else if (typeof v === 'boolean') types.add('boolean')
    else if (!isNaN(Number(v))) types.add('number')
    else if (isValidDate(v)) types.add('date')
    else types.add('text')
  })
  
  if (types.size === 1) return types.values().next().value
  if (types.has('number') && types.size === 1) return 'number'
  if (types.has('date') && types.size === 1) return 'date'
  if (types.has('boolean') && types.size === 1) return 'boolean'
  return 'mixed'
}

// FilterPopup Component
export default function FilterPopup({
  data,
  field,
  label,
  onFilter,
  onClose,
  isOpen,
  position = 'bottom',
  multiSelect = false,
  currentFilters = []
}) {
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedValues, setSelectedValues] = useState(new Set(currentFilters))
  const [selectAll, setSelectAll] = useState(true)
  const [sortOrder, setSortOrder] = useState(null) // 'asc' | 'desc' | null
  const [filterOperator, setFilterOperator] = useState('equals')
  const [filterValue, setFilterValue] = useState('')
  const [filterValue2, setFilterValue2] = useState('')
  const [showOperators, setShowOperators] = useState(false)
  const popupRef = useRef(null)

  const columnType = useMemo(() => detectColumnTypeFromData(data, field), [data, field])

  // Get all unique values from data for this column
  const allValues = useMemo(() => {
    return [...new Set(data.map(r => r[field]).filter(v => v !== null && v !== undefined && v !== ''))]
  }, [data, field])

  // Check if column has blank values
  const hasBlanks = useMemo(() => {
    return data.some(r => r[field] === null || r[field] === undefined || r[field] === '')
  }, [data, field])

  // Apply search filter to values
  const filteredValues = useMemo(() => {
    return searchValues(allValues, searchTerm)
  }, [allValues, searchTerm])

  // Sort values
  const sortedValues = useMemo(() => {
    let values = [...filteredValues]
    if (sortOrder === 'asc') {
      values.sort((a, b) => String(a).localeCompare(String(b)))
    } else if (sortOrder === 'desc') {
      values.sort((a, b) => String(b).localeCompare(String(a)))
    }
    return values
  }, [filteredValues, sortOrder])

  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedValues(new Set())
      setSelectAll(false)
    } else {
      setSelectedValues(new Set(allValues))
      setSelectAll(true)
    }
  }

  const handleToggleValue = (value) => {
    const newSet = new Set(selectedValues)
    if (newSet.has(value)) {
      newSet.delete(value)
    } else {
      newSet.add(value)
    }
    setSelectedValues(newSet)
    setSelectAll(newSet.size === allValues.length)
  }

  const handleApply = () => {
    const filters = Array.from(selectedValues)
    onFilter({
      column: field,
      field,
      operator: filterOperator,
      values: filters,
      multiSelect,
      columnType,
      hasBlanks
    })
    onClose()
  }

  const handleClear = () => {
    setSelectedValues(new Set())
    setSearchTerm('')
    setFilterOperator('equals')
    setFilterValue('')
    onFilter({ column: field, field, operator: 'clear', values: [] })
    onClose()
  }

  // Sort options based on column type
  const sortOptions = useMemo(() => {
    const options = []
    if (columnType === 'number') {
      options.push(
        { value: 'smallest', label: 'Smallest → Largest' },
        { value: 'largest', label: 'Largest → Smallest' }
      )
    } else if (columnType === 'date') {
      options.push(
        { value: 'oldest', label: 'Oldest → Newest' },
        { value: 'newest', label: 'Newest → Oldest' }
      )
    } else {
      options.push(
        { value: 'asc', label: 'A → Z' },
        { value: 'desc', label: 'Z → A' }
      )
    }
    return options
  }, [columnType])

  // Operators based on column type
  const operators = useMemo(() => {
    if (columnType === 'number') {
      return [
        { value: 'equals', label: 'Equals' },
        { value: 'notEquals', label: 'Not Equals' },
        { value: 'greaterThan', label: 'Greater Than' },
        { value: 'greaterThanEqual', label: 'Greater Than Equal' },
        { value: 'lessThan', label: 'Less Than' },
        { value: 'lessThanEqual', label: 'Less Than Equal' },
        { value: 'between', label: 'Between' }
      ]
    }
    if (columnType === 'date') {
      return [
        { value: 'today', label: 'Today' },
        { value: 'yesterday', label: 'Yesterday' },
        { value: 'tomorrow', label: 'Tomorrow' },
        { value: 'thisWeek', label: 'This Week' },
        { value: 'lastWeek', label: 'Last Week' },
        { value: 'thisMonth', label: 'This Month' },
        { value: 'lastMonth', label: 'Last Month' },
        { value: 'thisYear', label: 'This Year' },
        { value: 'customRange', label: 'Custom Range' }
      ]
    }
    if (columnType === 'boolean') {
      return [
        { value: 'equals', label: 'Equals' },
        { value: 'notEquals', label: 'Not Equals' }
      ]
    }
    // text
    return [
      { value: 'contains', label: 'Contains' },
      { value: 'notContains', label: 'Does Not Contain' },
      { value: 'startsWith', label: 'Starts With' },
      { value: 'endsWith', label: 'Ends With' },
      { value: 'equals', label: 'Equals' },
      { value: 'notEquals', label: 'Not Equals' }
    ]
  }, [columnType])

  // Click outside to close
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (popupRef.current && !popupRef.current.contains(e.target)) {
        onClose()
      }
    }
    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose()
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('keydown', handleEscape)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  const tw = {
    overlay: 'fixed inset-0 z-40 bg-black/20',
    popup: cn(
      'absolute z-50 min-w-[280px] max-w-[360px]',
      'bg-white dark:bg-slate-800 rounded-xl shadow-2xl border',
      'border-slate-200 dark:border-slate-700',
      'overflow-hidden animate-in fade-in zoom-in-95 duration-150'
    ),
    header: 'flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-700',
    searchBox: 'w-full px-3 py-2 text-sm border rounded-lg bg-slate-50 dark:bg-slate-700 border-slate-200 dark:border-slate-600 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none',
    list: 'max-h-[240px] overflow-y-auto px-2 py-1 space-y-1',
    item: 'flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700/50 cursor-pointer text-sm transition-colors',
    checkbox: 'w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500',
    activeItem: 'bg-blue-50 dark:bg-blue-900/20',
    btn: 'px-4 py-2 text-sm font-medium rounded-lg transition-colors',
    btnPrimary: 'bg-blue-600 text-white hover:bg-blue-700',
    btnSecondary: 'border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700',
    sortBtn: 'px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors'
  }

  const renderNumberFilter = () => (
    <div className="px-4 py-3 space-y-2 border-t border-slate-100 dark:border-slate-700">
      <select
        value={filterOperator}
        onChange={(e) => setFilterOperator(e.target.value)}
        className="w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-slate-700"
      >
        {operators.map(op => (
          <option key={op.value} value={op.value}>{op.label}</option>
        ))}
      </select>
      {filterOperator === 'between' ? (
        <div className="flex gap-2">
          <input
            type="number"
            value={filterValue}
            onChange={(e) => setFilterValue(e.target.value)}
            placeholder="Min"
            className="w-1/2 px-3 py-2 text-sm border rounded-lg"
          />
          <input
            type="number"
            value={filterValue2}
            onChange={(e) => setFilterValue2(e.target.value)}
            placeholder="Max"
            className="w-1/2 px-3 py-2 text-sm border rounded-lg"
          />
        </div>
      ) : (
        <input
          type="number"
          value={filterValue}
          onChange={(e) => setFilterValue(e.target.value)}
          placeholder="Value"
          className="w-full px-3 py-2 text-sm border rounded-lg"
        />
      )}
    </div>
  )

  const renderDateFilter = () => (
    <div className="px-4 py-3 space-y-2 border-t border-slate-100 dark:border-slate-700">
      <select
        value={filterOperator}
        onChange={(e) => setFilterOperator(e.target.value)}
        className="w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-slate-700"
      >
        {operators.map(op => (
          <option key={op.value} value={op.value}>{op.label}</option>
        ))}
      </select>
      {filterOperator === 'customRange' && (
        <div className="flex gap-2">
          <input
            type="date"
            value={filterValue}
            onChange={(e) => setFilterValue(e.target.value)}
            className="w-1/2 px-3 py-2 text-sm border rounded-lg"
          />
          <input
            type="date"
            value={filterValue2}
            onChange={(e) => setFilterValue2(e.target.value)}
            className="w-1/2 px-3 py-2 text-sm border rounded-lg"
          />
        </div>
      )}
    </div>
  )

  const renderBooleanFilter = () => (
    <div className="px-4 py-3 space-y-2 border-t border-slate-100 dark:border-slate-700">
      <button
        className={`w-full px-4 py-2 text-sm rounded-lg border transition-colors ${selectedValues.has(true) ? 'bg-blue-50 border-blue-300 text-blue-700' : 'border-slate-200 hover:bg-slate-50'}`}
        onClick={() => handleToggleValue(true)}
      >
        True
      </button>
      <button
        className={`w-full px-4 py-2 text-sm rounded-lg border transition-colors ${selectedValues.has(false) ? 'bg-blue-50 border-blue-300 text-blue-700' : 'border-slate-200 hover:bg-slate-50'}`}
        onClick={() => handleToggleValue(false)}
      >
        False
      </button>
    </div>
  )

  const renderTextFilter = () => (
    <div className="px-4 py-3 space-y-2 border-t border-slate-100 dark:border-slate-700">
      <select
        value={filterOperator}
        onChange={(e) => setFilterOperator(e.target.value)}
        className="w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-slate-700"
      >
        {operators.map(op => (
          <option key={op.value} value={op.value}>{op.label}</option>
        ))}
      </select>
      <input
        type="text"
        value={filterValue}
        onChange={(e) => setFilterValue(e.target.value)}
        placeholder="Value"
        className="w-full px-3 py-2 text-sm border rounded-lg"
      />
    </div>
  )

  const renderFilterInput = () => {
    switch (columnType) {
      case 'number': return renderNumberFilter()
      case 'date': return renderDateFilter()
      case 'boolean': return renderBooleanFilter()
      default: return renderTextFilter()
    }
  }

  return (
    <>
      <div className={tw.overlay} />
      <div ref={popupRef} className={tw.popup} style={{ top: '100%', left: 0, marginTop: 4 }}>
        {/* Header */}
        <div className={tw.header}>
          <span className="text-sm font-semibold">{label}</span>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700">
            <X size={14} />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 py-2">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search..."
              className={tw.searchBox + ' pl-9'}
            />
          </div>
        </div>

        {/* Select All + Sort */}
        <div className="flex items-center justify-between px-4 py-1">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={selectAll}
              onChange={handleSelectAll}
              className={tw.checkbox}
            />
            (Select All)
          </label>
          <div className="flex gap-1">
            {sortOptions.map(opt => (
              <button
                key={opt.value}
                onClick={() => setSortOrder(sortOrder === opt.value ? null : opt.value)}
                className={cn(tw.sortBtn, sortOrder === opt.value && 'bg-blue-50 border-blue-300 text-blue-700')}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Value List */}
        <div className={tw.list}>
          {sortedValues.map((value) => {
            const isSelected = selectedValues.has(value)
            const count = data.filter(r => {
              const v = r[field]
              if (field === 'itemName' || field === 'itemCode') {
                return v === value
              }
              return v === value
            }).length

            return (
              <div
                key={String(value)}
                className={cn(tw.item, isSelected && tw.activeItem)}
                onClick={() => handleToggleValue(value)}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => {}}
                  className={tw.checkbox}
                />
                <span className="flex-1 truncate">{String(value)}</span>
                <span className="text-xs text-slate-400">({count})</span>
              </div>
            )
          })}
          {hasBlanks && (
            <div
              className={cn(tw.item, selectedValues.has('__blank__') && tw.activeItem)}
              onClick={() => handleToggleValue('__blank__')}
            >
              <input
                type="checkbox"
                checked={selectedValues.has('__blank__')}
                onChange={() => {}}
                className={tw.checkbox}
              />
              <span className="flex-1 italic text-slate-400">(Blanks)</span>
              <span className="text-xs text-slate-400">({data.filter(r => !r[field]).length})</span>
            </div>
          )}
          {sortedValues.length === 0 && !hasBlanks && (
            <div className="text-center py-6 text-sm text-slate-400">No values found</div>
          )}
        </div>

        {/* Advanced Filter Input */}
        {renderFilterInput()}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
          <button onClick={handleClear} className={cn(tw.btn, tw.btnSecondary)}>
            <RotateCcw size={14} className="inline mr-1" /> Clear
          </button>
          <button onClick={handleApply} className={cn(tw.btn, tw.btnPrimary)}>
            Apply
          </button>
        </div>
      </div>
    </>
  )
}
