// ExcelFilter Component - Wraps popup with header icon
import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import { Filter, X } from 'lucide-react'
import { cn } from '../../utils/cn.utils'
import FilterPopup from './FilterPopup'

export default function ExcelFilter({
  label,
  placeholder = 'All',
  data = [],
  field,
  value,
  onChange,
  multiSelect = false,
  className,
  currentFilters = [],
  filterKey
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [isFiltered, setIsFiltered] = useState(false)
  const wrapperRef = useRef(null)

  useEffect(() => {
    const hasActiveFilter = currentFilters && currentFilters.length > 0
    const hasValue = value !== null && value !== undefined && value !== '' && 
      !(Array.isArray(value) && value.length === 0)
    setIsFiltered(hasActiveFilter || hasValue)
  }, [value, currentFilters])

  // Close on escape key
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') setIsOpen(false)
    }
    if (isOpen) {
      document.addEventListener('keydown', handleEscape)
    }
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isOpen])

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen])

  const handleFilter = useCallback((filterData) => {
    onChange(filterData.values || filterData.value, filterData)
    setIsFiltered(true)
    setIsOpen(false)
  }, [onChange])

  const handleClear = useCallback(() => {
    onChange(multiSelect ? [] : null, { values: [], operator: 'clear' })
    setIsFiltered(false)
    setIsOpen(false)
  }, [onChange, multiSelect])

  const currentValue = value || (multiSelect ? [] : null)

  return (
    <div ref={wrapperRef} className={cn('relative inline-flex items-center', className)}>
      {/* Filter Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border transition-all duration-200',
          isFiltered
            ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 shadow-sm'
            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700',
          isOpen && 'ring-2 ring-blue-500/30'
        )}
        aria-label={`Filter ${label}`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        <Filter size={14} className={isFiltered ? 'text-blue-600' : ''} />
        <span className="truncate max-w-[120px]">
          {isFiltered 
            ? (Array.isArray(currentValue) && currentValue.length > 0 
              ? `${currentValue.length} selected` 
              : currentValue || placeholder)
            : placeholder}
        </span>
        {isFiltered && (
          <X
            size={12}
            className="ml-1 cursor-pointer hover:text-red-500 transition-colors"
            onClick={(e) => {
              e.stopPropagation()
              handleClear()
            }}
          />
        )}
      </button>

      {/* Filter Popup */}
      {isOpen && (
        <FilterPopup
          data={data}
          field={field}
          label={label}
          onFilter={handleFilter}
          onClose={() => setIsOpen(false)}
          isOpen={isOpen}
          multiSelect={multiSelect}
          currentFilters={currentFilters}
        />
      )}
    </div>
  )
}
