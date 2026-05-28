export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'HALF_DAY', 'LATE', 'LEAVE', 'WEEKOFF', 'HOLIDAY']

export const toLocalDateInputValue = (date = new Date()) => {
  const offsetMs = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 10)
}

export const toTimeInputValue = (date = new Date()) => {
  return date.toTimeString().slice(0, 5)
}

export const combineDateTime = (date, time) => {
  if (!date || !time) return null
  return `${date}T${time}:00`
}

const dateKey = (value) => {
  const text = String(value || '').trim()
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/)
  if (match) return match[1]
  const parsed = new Date(text)
  return Number.isNaN(parsed.getTime()) ? '' : toLocalDateInputValue(parsed)
}

const parseAttendanceDateTime = (value, date) => {
  const text = String(value || '').trim()
  if (!text) return null
  const timeOnly = text.match(/^(\d{1,2}):(\d{2})$/)
  const source = timeOnly ? combineDateTime(date, `${timeOnly[1].padStart(2, '0')}:${timeOnly[2]}`) : text
  const parsed = new Date(source)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export const validateAttendanceTimeEntry = ({ date, checkIn, checkOut, now = new Date(), allowFuture = false }) => {
  const attendanceDate = dateKey(date)
  const inText = String(checkIn || '').trim()
  const outText = String(checkOut || '').trim()

  if (!attendanceDate) return 'Attendance date is invalid'
  if (outText && !inText) return 'Exit time add karne se pehle entry time add karein'

  const checkInDate = parseAttendanceDateTime(inText, attendanceDate)
  const checkOutDate = parseAttendanceDateTime(outText, attendanceDate)

  if (inText && !checkInDate) return 'Entry time format invalid hai'
  if (outText && !checkOutDate) return 'Exit time format invalid hai'
  if (inText && dateKey(inText) !== attendanceDate && inText.includes('T')) return 'Entry time attendance date ke same day ka hona chahiye'
  if (outText && dateKey(outText) !== attendanceDate && outText.includes('T')) return 'Exit time attendance date ke same day ka hona chahiye'
  if (!allowFuture && checkInDate && checkInDate > now) return 'Entry time current time se future nahi ho sakta'
  if (!allowFuture && checkOutDate && checkOutDate > now) return 'Exit time current time se future nahi ho sakta'
  if (checkInDate && checkOutDate && checkOutDate <= checkInDate) return 'Exit time entry time ke baad hona chahiye'

  return ''
}

export const formatDisplayDate = (value) => {
  if (!value) return '--'
  return new Date(value).toLocaleDateString('en-IN')
}

export const formatDisplayTime = (value) => {
  if (!value) return '--:--'
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export const attendanceExportHeaders = [
  { label: 'DATE', key: 'date' },
  { label: 'NAME', key: 'employee.name' },
  { label: 'CODE', key: 'employee.employeeCode' },
  { label: 'DEPARTMENT', key: 'employee.department' },
  { label: 'STATUS', key: 'status' },
  { label: 'CHECK IN', key: 'checkIn' },
  { label: 'CHECK OUT', key: 'checkOut' },
  { label: 'HOURS', key: 'hoursWorked' }
]

const normalizeKey = (key) => String(key || '').toLowerCase().replace(/[^a-z0-9]/g, '')

const pickValue = (row, aliases) => {
  const match = Object.entries(row).find(([key]) => aliases.includes(normalizeKey(key)))
  return match ? String(match[1] || '').trim() : ''
}

const normalizeDate = (value) => {
  const raw = String(value || '').trim()
  if (!raw) return ''
  const slashMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (slashMatch) {
    const [, dd, mm, yyyy] = slashMatch
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
  }
  const dashMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (dashMatch) {
    const [, yyyy, mm, dd] = dashMatch
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
  }
  return raw
}

const normalizeTime = (value) => {
  const raw = String(value || '').trim()
  if (!raw) return ''
  const match = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if (!match) return raw
  const [, hh, mm] = match
  return `${hh.padStart(2, '0')}:${mm}`
}

export const buildAttendanceImportPayload = (rows, employees) => {
  const employeesByCode = new Map(
    employees.map(employee => [String(employee.employeeCode || '').trim().toUpperCase(), employee])
  )
  const seen = new Set()

  return rows
    .map((row, index) => {
      const employeeCode = pickValue(row, ['employeecode', 'empcode', 'code'])
      const date = normalizeDate(pickValue(row, ['date', 'attendancedate', 'logdate']))
      const status = pickValue(row, ['status', 'attendancestatus']).toUpperCase()
      const checkIn = normalizeTime(pickValue(row, ['checkin', 'intime', 'entrytime']))
      const checkOut = normalizeTime(pickValue(row, ['checkout', 'outtime', 'exittime']))
      const employee = employeesByCode.get(employeeCode.toUpperCase())

      return {
        __rowNumber: index + 2,
        employeeCode,
        employeeId: employee?.id || '',
        date,
        status,
        checkIn: combineDateTime(date, checkIn),
        checkOut: combineDateTime(date, checkOut)
      }
    })
    .filter(record => record.employeeCode || record.date || record.status)
    .map(record => {
      if (!record.employeeCode) throw new Error(`Row ${record.__rowNumber}: Employee Code is required`)
      if (!record.employeeId) throw new Error(`Row ${record.__rowNumber}: Employee Code ${record.employeeCode} not found in Employee Master`)
      const employee = employeesByCode.get(record.employeeCode.toUpperCase())
      if (employee && employee.isActive === false) throw new Error(`Row ${record.__rowNumber}: Employee Code ${record.employeeCode} is inactive after exit`)
      if (!record.date) throw new Error(`Row ${record.__rowNumber}: Date is required`)
      if (!record.status) throw new Error(`Row ${record.__rowNumber}: Status is required`)
      if (!ATTENDANCE_STATUSES.includes(record.status)) {
        throw new Error(`Row ${record.__rowNumber}: Status must be ${ATTENDANCE_STATUSES.join(', ')}`)
      }
      const timeError = validateAttendanceTimeEntry({
        date: record.date,
        checkIn: record.checkIn,
        checkOut: record.checkOut
      })
      if (timeError) throw new Error(`Row ${record.__rowNumber}: ${timeError}`)
      const key = `${record.employeeId}|${record.date}`
      if (seen.has(key)) throw new Error(`Row ${record.__rowNumber}: Duplicate attendance for ${record.employeeCode} on ${record.date}`)
      seen.add(key)
      const { __rowNumber, employeeCode, ...payload } = record
      return payload
    })
}
