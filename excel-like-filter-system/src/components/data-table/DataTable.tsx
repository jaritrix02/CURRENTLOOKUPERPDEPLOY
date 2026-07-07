import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { Filter as FilterIcon, X, Search, ChevronDown, Check } from 'lucide-react'
import { cn } from '../utils/cn.utils'
import { useFilterState } from '../hooks/useFilterState'
import { FilterPopup } from './FilterPopup'
import { FilterSummary } from './FilterSummary'
import { ExcelFilterState, Filter, ColumnType } from '../types/filter.types'

interface DataTableProps {
  data: any[]
  columns: TableColumn[]
  loading?: boolean
  className?: string
  filterState?: Partial<ExcelFilterState>
  onFilterChange?: (state: ExcelFilterState) => void
  virtualization?: {
    enabled?: boolean
    overscan?: number
    itemHeight?: number
  }
}

interface TableColumn {
  key: string
  header: string
  accessor?: (row: any) => any
  sortable?: boolean
  filterable?: boolean
  type?: ColumnType
  width?: string | number
}

const DataTable: React.FC<DataTableProps> = ({
  data,
  columns,
  loading = false,
  className,
  filterState,
  onFilterChange,
  virtualization = { enabled: false }
}) => {
  const {
    columnFilters,
    setColumnFilters,
    globalSearch,
    setGlobalSearch,
    sorting,
    setSorting,
    pagination,
    setPagination,
    columnTypes,
    filteredData,
    isLoading
  } = useFilterState(data, filterState)

  useEffect(() => {
    if (onFilterChange) {
      onFilterChange({
        columnFilters,
        globalSearch,
        pagination,
        sorting,
        columnTypes,
        data: filteredData
      })
    }
  }, [columnFilters, globalSearch, pagination, sorting, columnTypes, filteredData])

  const visibleColumns = useMemo(() => columns.filter(col => col.key !== '__expand'), columns)

  const renderCell = (row: any, column: TableColumn) => {
    const value = column.accessor ? column.accessor(row) : row[column.key]
    return <div className="px-4 py-3 text-sm text-slate-900 dark:text-slate-100">{value}</div>
  }

  if (loading || isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className={cn("bg-white dark:bg-slate-900 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700", className)}>
      <FilterSummary
        columnFilters={columnFilters}
        onClearFilters={() => setColumnFilters({})}
        totalRows={data.length}
        filteredRows={filteredData.length}
      />

      <div className="overflow-x-auto">
        <table className="w-full min-w-full">
          <thead className="bg-slate-50 dark:bg-slate-800 sticky top-0 z-10">
            <tr>
              {visibleColumns.map((column) => (
                <th
                  key={column.key}
                  className="px-4 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider border-b border-slate-200 dark:border-slate-700"
                  style={{ width: column.width }}
                >
                  <div className="flex items-center gap-2">
                    <span>{column.header}</span>
                    {column.filterable && (
                      <FilterPopup
                        column={column.key}
                        columnType={column.type}
                        onFilterChange={(filters) => {
                          setColumnFilters(prev => ({
                            ...prev,
                            [column.key]: {
                              ...prev[column.key],
                              filters
                            }
                          }))
                        }}
                      />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
            {filteredData.map((row, index) => (
              <tr
                key={index}
                className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                {visibleColumns.map((column) => (
                  <td key={`${index}-${column.key}`}>{
                    renderCell(row, column)
                  }</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filteredData.length === 0 && (
        <div className="text-center py-12">
          <div className="text-slate-500 dark:text-slate-400 mb-2">No records found</div>
          <div className="text-sm text-slate-400 dark:text-slate-500">
            Try adjusting your filters or search query
          </div>
        </div>
      )}
    </div>
  )
}

export default DataTable
