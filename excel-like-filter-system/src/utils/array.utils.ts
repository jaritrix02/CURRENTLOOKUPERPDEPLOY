// src/utils/array.utils.ts
export function getUniqueValues<T>(array: T[]): T[] {
  return [...new Set(array)]
}

export function groupBy<T, K extends keyof T>(array: T[], key: K): Record<string, T[]> {
  return array.reduce((groups, item) => {
    const group = String(item[key])
    groups[group] = groups[group] || []
    groups[group].push(item)
    return groups
  }, {} as Record<string, T[]>)
}

export function flatten<T>(arrays: T[][]): T[] {
  return arrays.reduce((acc, val) => acc.concat(val), [])
}
