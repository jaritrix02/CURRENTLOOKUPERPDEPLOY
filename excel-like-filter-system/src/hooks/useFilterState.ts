// src/hooks/useFilterState.ts
import { useState, useEffect, useMemo, useCallback } from 'react'
import { ExcelFilterState, Filter, ColumnFilter, ColumnType, FilterCondition } from '../types/filter.types'
import { applyFilters } from '../utils/filter.utils'
import { filterBySearch } from '../utils/search.utils'
import { sortRows } from '../utils/sort.utils'
import { getColumnTypes } from '../utils/type.utils'

const defaultState: ExcelFilterState = {
  columnFilters: {},
  globalSearch: '',
  pagination: { page: 1, pageSize: 50 },
  sorting: { column: null, direction: null },
  columnTypes: {},
  data: []
}

export const useFilterState = (initialData: any[], initialState?: Partial<ExcelFilterState>) => {
  const [state, setState] = useState<ExcelFilterState>(() => ({
    ...defaultState,
    data: initialData,
    columnTypes: getColumnTypes(initialData, Object.keys(initialData[0] || {})),
    ...initialState
  }))

  const { data, columnFilters, globalSearch, sorting, pagination, columnTypes } = state

  const sortedData = useMemo(() => {
    if (!sorting.column || !sorting.direction) return data
    return sortRows(data, sorting.column, sorting.direction)
  }, [data, sorting])

  const filteredBySearch = useMemo(() => {
    const searchableColumns = Object.keys(columnTypes).filter(col => columnTypes[col] === 'text')
    return filterBySearch(sortedData, globalSearch, searchableColumns)
  }, [sortedData, globalSearch, columnTypes])

  const filteredByColumn = useMemo(() => {
    const columnFilterEntries = Object.entries(columnFilters).filter(([_, filter]) => filter.isActive)
    if (!columnFilterEntries.length) return filteredBySearch

    const activeFilters = columnFilterEntries.flatMap(([column, { filters, condition = 'and' }]) =>
      filters.map(filter => ({ ...filter, column }))
    )

    return applyFilters(filteredBySearch, activeFilters, 'and')
  }, [filteredBySearch, columnFilters])

  const paginatedData = useMemo(() => {
    const start = (pagination.page - 1) * pagination.pageSize
    return filteredByColumn.slice(start, start + pagination.pageSize)
  }, [filteredByColumn, pagination])

  const updateColumnFilter = useCallback((column: string, filters: Filter[], isActive: boolean = true) => {
    setState(prev => ({
      ...prev,
      columnFilters: {
        ...prev.columnFilters,
        [column]: {
          ...prev.columnFilters[column],
          column,
          filters,
          isActive,
          searchQuery: ''
        }
      }
    }))
  }, [])

  const setGlobalSearch = useCallback((query: string) => {
    setState(prev => ({ ...prev, globalSearch: query }))
  }, [])

  const setSorting = useCallback((column: string, direction: 'asc' | 'desc') => {
    setState(prev => ({
      ...prev,
      sorting: { column, direction }
    }))
  }, [])

  const setPagination = useCallback((page: number, pageSize: number) => {
    setState(prev => ({
      ...prev,
      pagination: { page, pageSize }
    }))
  }, [])

  const clearFilters = useCallback(() => {
    setState(prev => ({
      ...prev,
      columnFilters: {},
      globalSearch: '',
      sorting: { column: null, direction: null }
    }))
  }, [])

  return {
    columnFilters,
    globalSearch,
    sorting,
    pagination,
    columnTypes,
    filteredData: filteredByColumn,
    paginatedData,
    totalRows: filteredByColumn.length,
    isLoading: false,
    updateColumnFilter,
    setGlobalSearch,
    setSorting,
    setPagination,
    clearFilters
  }
}
