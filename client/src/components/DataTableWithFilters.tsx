import { useState, useEffect, useMemo, useCallback } from 'react'
import { useFilterState } from '../../../hooks/useFilterState'
import { FilterPanel } from '../../../components/filter-panel/FilterPanel'
import { FilterSummary } from '../../../components/filter-summary/FilterSummary'
import { SearchBox } from '../../../components/search-box/SearchBox'
import { FilterUtils } from '../../../utils/filterUtils'
import { DataTable } from '../../../components/excel-table/ExcelDataTable'
import { ExcelFilterState, AppliedFilter, ColumnType } from '../../../types/filter.types'

interface TableColumn {
  key: string
  header: string
  sortable?: boolean
  filterable?: boolean
  accessor?: (row: any) => any
  type?: ColumnType
  width?: string | number
}

interface DataTableWithFiltersProps {
  data: any[]
  columns: TableColumn[]
  title: string
  subtitle?: string
  enableAdvancedFilters?: boolean
  enableSearch?: boolean
  enablePagination?: boolean
  enableSorting?: boolean
  initialFilters?: Partial<ExcelFilterState>
  onFilterChange?: (filters: Partial<ExcelFilterState>) => void
  className?: string
}

export const DataTableWithFilters: React.FC<DataTableWithFiltersProps> = ({
  data,
  columns,
  title,
  subtitle,
  enableAdvancedFilters = true,
  enableSearch = true,
  enablePagination = true,
  enableSorting = true,
  initialFilters,
  onFilterChange,
  className
}) => {
  const {
    columnFilters,
    globalSearch,
    sorting,
    pagination,
    columnTypes,
    filteredData,
    paginatedData,
    totalRows,
    updateColumnFilter,
    setGlobalSearch,
    setSorting,
    setPagination,
    clearFilters
  } = useFilterState(data, initialFilters)

  useEffect(() => {
    if (onFilterChange) {
      onFilterChange({
        columnFilters,
        globalSearch,
        sorting,
        pagination,
        columnTypes,
        data: filteredData
      })
    }
  }, [columnFilters, globalSearch, sorting, pagination, columnTypes, filteredData])

  // Filter out expanded columns
  const visibleColumns = useMemo(() => columns.filter(col => col.key !== '__expand'), columns)

  return (
    <div className="bg-white dark:bg-slate-900 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700">
      {/* Header with title, subtitle, and search */}
      <div className="p-6 border-b border-slate-200 dark:border-slate-700">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
            {subtitle && (
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{subtitle}</p>
            )}
          </div>
          
          {enableSearch && (
            <div className="w-full lg:w-80">
              <SearchBox
                value={globalSearch}
                onChange={setGlobalSearch}
                placeholder="Search all columns..."
                delay={300}
              />
            </div>
          )}
        </div>
      </div>

      {/* Filter summary */}
      <FilterSummary
        activeFilters={columnFilters}
        onClearFilters={clearFilters}
        totalRows={totalRows}
        filteredRows={filteredData.length}
      />

      {/* Main content area */}
      <div className="p-6">
        {enableAdvancedFilters ? (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Filter panel */}
            <div className="lg:col-span-1">
              <FilterPanel
                columns={visibleColumns.map(col => col.key)}
                columnTypes={columnTypes}
                activeFilters={columnFilters}
                onFilterChange={(column, filters) => updateColumnFilter(column, filters)}
                onClearFilters={clearFilters}
                className="sticky top-6"
              />
            </div>
            
            {/* Data table */}
            <div className="lg:col-span-3">
              <DataTable
                data={paginatedData}
                columns={visibleColumns}
                sorting={sorting}
                onSort={setSorting}
                onFilterChange={(column, filters) => updateColumnFilter(column, filters)}
                columnTypes={columnTypes}
                enableVirtualScrolling={data.length > 1000}
              />
            </div>
          </div>
        ) : (
          /* Simple table without advanced filters */
          <DataTable
            data={data}
            columns={visibleColumns}
            sorting={sorting}
            onSort={setSorting}
            onFilterChange={(column, filters) => updateColumnFilter(column, filters)}
            columnTypes={columnTypes}
            enableVirtualScrolling={data.length > 1000}
          />
        )}
      </div>

      {/* Pagination */}
      {enablePagination && totalRows > 0 && (
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center justify-between">
            <div className="text-sm text-slate-600 dark:text-slate-400">
              Showing {(pagination.page - 1) * pagination.pageSize + 1} to {Math.min(pagination.page * pagination.pageSize, totalRows)} of {totalRows} rows
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setPagination(pagination.page - 1, pagination.pageSize)}
                disabled={pagination.page <= 1}
                className="px-3 py-1 text-sm border rounded-lg disabled:opacity-50 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Previous
              </button>
              <span className="px-3 py-1 text-sm text-slate-600 dark:text-slate-400">
                Page {pagination.page} of {Math.ceil(totalRows / pagination.pageSize)}
              </span>
              <button
                onClick={() => setPagination(pagination.page + 1, pagination.pageSize)}
                disabled={pagination.page >= Math.ceil(totalRows / pagination.pageSize)}
                className="px-3 py-1 text-sm border rounded-lg disabled:opacity-50 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
