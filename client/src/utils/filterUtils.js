// Excel-style Filter Utilities
// Column type detection
export function detectColumnType(values) {
  const nonEmpty = values.filter(v => v !== null && v !== undefined && v !== '')
  if (nonEmpty.length === 0) return 'text'
  
  const types = new Set()
  nonEmpty.forEach(v => {
    if (typeof v === 'boolean') types.add('boolean')
    else if (typeof v === 'number') types.add('number')
    else if (!isNaN(Number(v))) types.add('number')
    else if (!isNaN(Date.parse(v))) types.add('date')
    else types.add('text')
  })
  
  if (types.size === 1) return types.values().next().value
  return 'mixed'
}

// Get unique values
export function getUniqueValues(data, field) {
  const seen = new Set()
  return (data || [])
    .map(r => r[field])
    .filter(v => {
      const key = v ?? '__null__'
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .filter(v => v !== null && v !== undefined && v !== '')
}

// Count blank values
export function countBlanks(data, field) {
  return data.filter(r => r[field] === null || r[field] === undefined || r[field] === '').length
}

// Apply filter to data
export function applyFilters(data, filters) {
  if (!filters || filters.length === 0) return data
  
  return data.filter(row => {
    // For each filter condition
    return filters.every(filter => {
      const { field, operator, values } = filter
      
      // Clear filter - no filter
      if (operator === 'clear') return true
      
      // Handle blank values
      if (values && values.includes('__blank__')) {
        if (!row[field]) return true
      }
      
      // Value selection filter
      if (values && values.length > 0) {
        const rowVal = row[field]
        if (values.includes(rowVal)) return true
        return false
      }
      
      // Text/Number operator filters
      const rowValue = row[field]
      
      switch (operator) {
        case 'contains':
          return String(rowValue).toLowerCase().includes(String(filter.value).toLowerCase())
        case 'notContains':
          return !String(rowValue).toLowerCase().includes(String(filter.value).toLowerCase())
        case 'startsWith':
          return String(rowValue).toLowerCase().startsWith(String(filter.value).toLowerCase())
        case 'endsWith':
          return String(rowValue).toLowerCase().endsWith(String(filter.value).toLowerCase())
        case 'equals':
          return rowValue == filter.value
        case 'notEquals':
          return rowValue != filter.value
        case 'greaterThan':
          return Number(rowValue) > Number(filter.value)
        case 'greaterThanEqual':
          return Number(rowValue) >= Number(filter.value)
        case 'lessThan':
          return Number(rowValue) < Number(filter.value)
        case 'lessThanEqual':
          return Number(rowValue) <= Number(filter.value)
        case 'between':
          return Number(rowValue) >= Number(filter.value) && Number(rowValue) <= Number(filter.value2)
        default:
          return true
      }
    })
  })
}

// Apply sort
export function sortData(data, field, direction) {
  if (!direction) return data
  return [...data].sort((a, b) => {
    const valA = a[field]
    const valB = b[field]
    let cmp = 0
    
    if (typeof valA === 'number' && typeof valB === 'number') {
      cmp = valA - valB
    } else {
      cmp = String(valA).localeCompare(String(valB))
    }
    
    return direction === 'desc' ? -cmp : cmp
  })
}

// Group data by field values
export function groupBy(data, field) {
  const groups = {}
  data.forEach(row => {
    const key = row[field] ?? '__null__'
    if (!groups[key]) groups[key] = []
    groups[key].push(row)
  })
  return groups
}

// Count occurrences of each value
export function valueCounts(data, field) {
  const counts = {}
  data.forEach(row => {
    const val = row[field]
    const key = val ?? '__null__'
    counts[key] = (counts[key] || 0) + 1
  })
  return counts
}
