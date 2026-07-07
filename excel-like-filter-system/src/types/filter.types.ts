// src/types/filter.types.ts
export type ColumnType = 'text' | 'number' | 'date' | 'boolean' | 'mixed'

export type FilterOperator = 'equals' | 'contains' | 'greaterThan' | 'lessThan' | 'between' | 'before' | 'after' | 'customRange'

export type FilterCondition = 'and' | 'or'

export interface FilterOption {
  value: any
  label: string
  count?: number
}

export interface Filter {
  id: string
  column: string
  operator: FilterOperator
  value: any
  value2?: any
  condition?: FilterCondition
  isBlank?: boolean
}

export interface ColumnFilter {
  column: string
  filters: Filter[]
  isActive: boolean
  searchQuery: string
  selectedValues: Set<string | number>
  sortDirection?: 'asc' | 'desc'
}

export interface ExcelFilterState {
  columnFilters: Record<string, ColumnFilter>
  globalSearch: string
  pagination: { page: number; pageSize: number }
  sorting: { column: string | null; direction: 'asc' | 'desc' | null }
  columnTypes: Record<string, ColumnType>
  data: any[]
}
