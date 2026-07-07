// src/utils/type.utils.ts
import { ColumnType } from '../types/filter.types'

export function detectColumnType(value: any): ColumnType {
  if (value === null || value === undefined) return 'mixed'

  if (typeof value === 'boolean') return 'boolean'

  if (typeof value === 'number') {
    if (!isNaN(value) && isFinite(value)) return 'number'
  }

  if (value instanceof Date) return 'date'

  if (typeof value === 'string') {
    if (!isNaN(Date.parse(value))) return 'date'

    if (value.toLowerCase() === 'true' || value.toLowerCase() === 'false') return 'boolean'

    const numValue = Number(value)
    if (!isNaN(numValue) && isFinite(numValue)) return 'number'

    return 'text'
  }

  return 'mixed'
}

export function getColumnTypes(data: any[], columns: string[]): Record<string, ColumnType> {
  const columnTypes: Record<string, ColumnType> = {}

  for (const column of columns) {
    const type = detectColumnType(data[0]?.[column])
    columnTypes[column] = type
  }

  return columnTypes
}

export function isEmptyValue(value: any): boolean {
  return value === null || value === undefined || value === ''
}
