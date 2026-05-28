export const normalizeImportText = (value) => String(value || '')
  .trim()
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const normalizeImportCode = (value) => String(value || '').trim().toUpperCase()

export const confirmDuplicateSkip = ({ title, duplicate, imported = 0, scanned = 0 }) => {
  const label = duplicate ? `\n\nAlready added:\n${duplicate}` : ''
  return window.confirm(
    `${title || 'CSV import'} me existing record mila hai.${label}\n\n` +
    `OK dabane par duplicate records Skip honge aur upload aage chalega.\n` +
    `Cancel dabane par import yahi ruk jayega.\n\n` +
    `Imported so far: ${imported}\nScanned rows: ${scanned}`
  )
}
