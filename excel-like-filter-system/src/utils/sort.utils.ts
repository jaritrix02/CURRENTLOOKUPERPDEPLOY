// src/utils/sort.utils.ts
import { SortDirection } from '../types/filter.types'

export function sortRows<T>(data: T[], column: string, direction: SortDirection): T[] {
  if (!column || !direction) return data

  return [...data].sort((a: any, b: any) => {
    const valueA = a[column]
    const valueB = b[column]

    // Handle null/undefined values
    if (valueA === null || valueA === undefined) return 1
    if (valueB === null || valueB === undefined) return -1

    // Handle different data types
    if (typeof valueA === 'number' && typeof valueB === 'number') {
      return direction === 'asc' ? valueA - valueB : valueB - valueA
    }

    // String comparison
    const stringA = String(valueA).toLowerCase()
    const stringB = String(valueB).toLowerCase()

    if (stringA < stringB) {
      return direction === 'asc' ? -1 : 1
    }
    if (stringA > stringB) {
      return direction === 'asc' ? 1 : -1
    }
    return 0
  })
}

export function getSortableColumns<T>(data: T[]): string[] {
  return Object.keys(data[0] || {})
}

export function detectAndApplySort<T>(
  data: T[],
  column: string,
  direction: SortDirection,
  customSortFn?: (a: any, b: any) => number
): T[] {
  if (customSortFn) {
    return data.sort((a, b) => customSortFn(a[column], b[column]) * (direction === 'asc' ? 1 : -1))
  }

  return sortRows(data, column, direction)
}
