// src/utils/search.utils.ts
export function filterBySearch(items: any[], searchQuery: string, searchableColumns: string[]): any[] {
  if (!searchQuery.trim()) return items

  const query = searchQuery.toLowerCase().trim()

  return items.filter(item => {
    return searchableColumns.some(column => {
      const value = item[column]
      if (value === null || value === undefined) return false

      const stringValue = String(value).toLowerCase()

      return stringValue.includes(query)
    })
  })
}

export function getSearchResults(items: any[], searchQuery: string, searchableColumns: string[]): any[] {
  return filterBySearch(items, searchQuery, searchableColumns)
}
