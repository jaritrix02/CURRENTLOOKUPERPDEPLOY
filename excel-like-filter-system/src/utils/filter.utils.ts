// src/utils/filter.utils.ts
import { Filter, FilterOption, FilterOperator } from '../types/filter.types'

export function evaluateFilter(row: any, filter: Filter): boolean {
  const { column, operator, value, value2, condition, isBlank } = filter
  const rowValue = row[column]

  if (isBlank) {
    return rowValue === null || rowValue === undefined || rowValue === ''
  }

  if (value === null || value === undefined) return true

  switch (operator) {
    case 'equals':
      return rowValue === value

    case 'notEquals':
      return rowValue !== value

    case 'contains':
      return typeof rowValue === 'string' && rowValue.toLowerCase().includes(String(value).toLowerCase())

    case 'notContains':
      return typeof rowValue === 'string' && !rowValue.toLowerCase().includes(String(value).toLowerCase())

    case 'startsWith':
      return typeof rowValue === 'string' && rowValue.startsWith(String(value))

    case 'endsWith':
      return typeof rowValue === 'string' && rowValue.endsWith(String(value))

    case 'greaterThan':
      return Number(rowValue) > Number(value)

    case 'greaterThanEqual':
      return Number(rowValue) >= Number(value)

    case 'lessThan':
      return Number(rowValue) < Number(value)

    case 'lessThanEqual':
      return Number(rowValue) <= Number(value)

    case 'between':
      return Number(rowValue) >= Number(value) && Number(rowValue) <= Number(value2)

    case 'before':
      return new Date(rowValue) < new Date(value)

    case 'after':
      return new Date(rowValue) > new Date(value)

    case 'equalsOrAfter':
      return new Date(rowValue) >= new Date(value)

    case 'equalsOrBefore':
      return new Date(rowValue) <= new Date(value)

    case 'customRange':
    case 'thisWeek':
    case 'lastWeek':
    case 'thisMonth':
    case 'lastMonth':
    case 'thisYear':
    default:
      return true
  }
}

export function applyFilters(data: any[], filters: Filter[], condition: FilterCondition = 'and'): any[] {
  if (!filters.length) return data

  return data.filter(row => {
    const filterResults = filters.map(filter => evaluateFilter(row, filter))

    if (condition === 'and') {
      return filterResults.every(Boolean)
    } else {
      return filterResults.some(Boolean)
    }
  })
}

export function getFilterOptions(data: any[], column: string): FilterOption[] {
  const values = data.map(row => row[column]).filter((value): value is any => value !== null && value !== undefined)
  const uniqueValues = [...new Set(values)]

  return uniqueValues.map(value => ({
    value,
    label: String(value),
    count: values.filter(v => v === value).length
  }))
}
