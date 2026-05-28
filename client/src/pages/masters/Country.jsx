import { useEffect, useMemo, useState } from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, PageHeader, Spinner, Empty, ExcelFilter, RecordPagination, SortableHeader, useRecordPagination, useTableSort, createOperationProgress, RECORDS_MUTATED_EVENT } from '../../components/ui'
import { Globe, Trash2, Edit, Download, Upload, RotateCcw } from 'lucide-react'
import Papa from 'papaparse'
import { confirmDuplicateSkip, normalizeImportCode, normalizeImportText } from '../../utils/importDuplicateGuard'

export default function Country() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState({ name: '', code: '' })
  const [editing, setEditing] = useState(null)
  const [importing, setImporting] = useState(false)
  const [filters, setFilters] = useState({ countries: null, codes: null })
  const [wiping, setWiping] = useState(false)

  const load = (options = {}) => {
    if (!options.silent) setLoading(true)
    api.get('/locations/countries')
      .then(r => setList(r.data.data))
      .catch(() => toast.error('Failed to load countries'))
      .finally(() => {
        if (!options.silent) setLoading(false)
      })
  }

  useEffect(() => { load() }, [])

  useEffect(() => {
    const handleRecordsMutated = (event) => {
      const detail = event.detail || {}
      const matchesCountry = detail.endpoint === '/locations/countries' || detail.readEndpoint === '/locations/countries' || detail.path === '/masters/countries'
      if (!matchesCountry) return
      event.preventDefault()
      if (detail.action === 'delete-all') {
        setWiping(true)
        window.setTimeout(() => {
          setList([])
          setWiping(false)
          load({ silent: true })
        }, 260)
        return
      }
      window.setTimeout(() => load({ silent: true }), 260)
    }
    window.addEventListener(RECORDS_MUTATED_EVENT, handleRecordsMutated)
    return () => window.removeEventListener(RECORDS_MUTATED_EVENT, handleRecordsMutated)
  }, [])

  const countryOptions = useMemo(() => (
    list.map(c => ({
      id: c.id,
      label: `${c.name}${c.code ? ` (${c.code})` : ''}`
    }))
  ), [list])

  const codeOptions = useMemo(() => {
    const codes = [...new Set(list.map(c => c.code).filter(Boolean))]
    return codes.map(code => ({ label: code, value: code }))
  }, [list])

  const filteredCountries = useMemo(() => {
    return list.filter(country => {
      const matchCountry = !filters.countries || filters.countries.includes(country.id)
      const matchCode = !filters.codes || filters.codes.includes(country.code)
      return matchCountry && matchCode
    })
  }, [list, filters])

  const { sortedRecords, sortConfig, requestSort } = useTableSort(filteredCountries, { key: 'name', direction: 'asc' })
  const pagination = useRecordPagination(sortedRecords, {
    resetKey: JSON.stringify({ filters, sortConfig })
  })

  const resetFilters = () => setFilters({ countries: null, codes: null })

  const exportCSV = () => {
    const progress = createOperationProgress('Exporting Country Master')
    progress.update(35, `${sortedRecords.length} countries ready`)
    if (!sortedRecords.length) {
      progress.error('No country records found')
      toast.error('Country export failed: no records found')
      return
    }
    const csv = Papa.unparse(sortedRecords.map(c => ({
      'Country Name': c.name,
      'Country Code': c.code
    })))
    progress.update(82, 'Preparing CSV file')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.setAttribute('download', `Country_Master_${new Date().toLocaleDateString()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    progress.success(`${sortedRecords.length} countries exported`)
  }

  const downloadTemplate = () => {
    const link = document.createElement('a')
    link.href = '/templates/Location_Master_Template.csv'
    link.download = 'Location_Master_Template.csv'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleImport = (e) => {
    const file = e.target.files[0]
    if (!file) return
    setImporting(true)
    const progress = createOperationProgress('Importing Country Master')
    progress.update(8, 'Reading CSV file')
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          progress.update(28, `${results.data.length} rows scanned`)
          const formatted = results.data.map(row => ({
            name: row.countryName || row.Country || row['Country Name'] || row.name,
            code: row.countryCode || row['Country Code'] || row['ISO Code'] || row.code || row.Code
          })).filter(i => i.name)

          if (!formatted.length) {
            progress.error('No valid country rows found')
            toast.error('Import Failed')
            return
          }
          progress.update(58, `${formatted.length} country rows validated`)

          const knownNames = new Set(list.map(country => normalizeImportText(country.name)).filter(Boolean))
          const knownCodes = new Set(list.map(country => normalizeImportCode(country.code)).filter(Boolean))
          let imported = 0
          let skipped = 0
          let skipConfirmed = false

          for (let index = 0; index < formatted.length; index += 1) {
            const item = formatted[index]
            const nameKey = normalizeImportText(item.name)
            const countryCode = normalizeImportCode(item.code)
            const duplicateLabel = knownNames.has(nameKey) || (countryCode && knownCodes.has(countryCode))
              ? `${item.name}${item.code ? ` (${item.code})` : ''}`
              : ''

            if (duplicateLabel) {
              skipped += 1
              if (!skipConfirmed) {
                progress.update(58 + Math.round((index / formatted.length) * 28), 'Duplicate record found')
                skipConfirmed = confirmDuplicateSkip({
                  title: 'Country import',
                  duplicate: duplicateLabel,
                  imported,
                  scanned: index + 1
                })
                if (!skipConfirmed) {
                  progress.success(`${imported} countries imported. Import row ${index + 1} par stop hua. ${skipped} existing row skipped.`)
                  toast.success(`${imported} countries imported; import stopped before duplicate upload`)
                  load({ silent: true })
                  return
                }
              }
              continue
            }

            const res = await api.post('/locations/countries/bulk', { data: [item] })
            const created = Number(res.data?.count || 0)
            if (created > 0) {
              imported += created
              if (nameKey) knownNames.add(nameKey)
              if (countryCode) knownCodes.add(countryCode)
            } else {
              skipped += 1
              if (!skipConfirmed) {
                skipConfirmed = confirmDuplicateSkip({
                  title: 'Country import',
                  duplicate: `${item.name}${item.code ? ` (${item.code})` : ''}`,
                  imported,
                  scanned: index + 1
                })
                if (!skipConfirmed) {
                  progress.success(`${imported} countries imported. Import row ${index + 1} par stop hua. ${skipped} existing row skipped.`)
                  toast.success(`${imported} countries imported; import stopped`)
                  load({ silent: true })
                  return
                }
              }
            }
            progress.update(58 + Math.round(((index + 1) / formatted.length) * 28), `Imported ${imported}, skipped ${skipped}`)
          }

          progress.update(88, 'Refreshing country list')
          toast.success(`Import finished: ${imported} new, ${skipped} skipped`)
          load({ silent: true })
          progress.success(`${imported} countries imported, ${skipped} already existing skipped`)
        } catch (err) {
          progress.error(err.response?.data?.message || 'Country import failed')
          toast.error(err.response?.data?.message || 'Import Failed')
        } finally {
          setImporting(false)
          e.target.value = ''
        }
      },
      error: () => {
        progress.error('CSV read failed')
        toast.error('Import Failed')
        setImporting(false)
        e.target.value = ''
      }
    })
  }

  const save = async () => {
    try {
      if (editing) await api.put(`/locations/countries/${editing}`, form)
      else await api.post('/locations/countries', form)
      toast.success('Country saved successfully')
      setModal(false)
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error saving country')
    }
  }

  const remove = async (id) => {
    if (!window.confirm('Are you sure you want to delete this country?')) return
    try {
      await api.delete(`/locations/countries/${id}`)
      toast.success('Country deleted')
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error deleting country')
    }
  }

  return (
    <div className="record-page-shell p-6">
      <PageHeader 
        title="Country Master"
        subtitle="Manage global countries for location and shipping registry."
        icon={<Globe size={24} className="text-blue-600" />}
        actions={
          <div className="flex items-center gap-3">
            <div className="flex items-center bg-slate-100 dark:bg-white/5 p-1 rounded-xl border border-slate-200 dark:border-white/10">
              <button onClick={downloadTemplate} className="flex items-center gap-2 px-4 py-2 text-[11px] font-black uppercase text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors" title="Download location import template">
                <Download size={14} /> Template
              </button>
              <div className="w-px h-4 bg-slate-200 dark:bg-white/10" />
              <button onClick={exportCSV} className="flex items-center gap-2 px-4 py-2 text-[11px] font-black uppercase text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors" title="Export to CSV">
                <Download size={14} /> Export
              </button>
              <div className="w-px h-4 bg-slate-200 dark:bg-white/10" />
              <label className="flex items-center gap-2 px-4 py-2 text-[11px] font-black uppercase text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer transition-colors" title="Import from CSV">
                <Upload size={14} /> {importing ? '...' : 'Import'}
                <input type="file" accept=".csv" className="hidden" onChange={handleImport} disabled={importing} />
              </label>
            </div>
            <button className="btn-primary" onClick={() => { setForm({ name: '', code: '' }); setEditing(null); setModal(true) }}>
              + Add Country
            </button>
          </div>
        } 
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-end">
          <div className="md:col-span-2">
            <ExcelFilter
              label="Country Search"
              options={countryOptions}
              value={filters.countries}
              labelKey="label"
              valueKey="id"
              onChange={values => setFilters(p => ({ ...p, countries: values }))}
              placeholder="All Countries"
            />
          </div>
          <ExcelFilter
            label="Country Code"
            options={codeOptions}
            value={filters.codes}
            onChange={values => setFilters(p => ({ ...p, codes: values }))}
            placeholder="All Country Codes"
          />
          <button className="btn-secondary h-[42px] px-3 mt-auto" onClick={resetFilters} title="Reset Filters">
            <RotateCcw size={16} />
          </button>
        </div>
      </div>

      {loading ? <div className="flex h-64 items-center justify-center"><Spinner /></div> : (
        <div className={`record-table-card card overflow-hidden transition-all duration-300 ease-out ${wiping ? 'translate-y-2 opacity-25 blur-[1px]' : 'translate-y-0 opacity-100 blur-0'}`}>
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[760px] text-left">
              <thead className="table-head">
                <tr>
                  <th className="table-th"><SortableHeader label="Country Name" sortKey="name" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th"><SortableHeader label="Country Code" sortKey="code" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th sticky right-0 z-30 min-w-[120px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filteredCountries.length === 0 ? (
                  <tr><td colSpan={3}><Empty message="No countries found" /></td></tr>
                ) : pagination.pageRecords.map(c => (
                      <tr key={c.id} data-record-id={c.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    <td className="px-6 py-4 text-sm font-black text-slate-800 dark:text-white uppercase tracking-tight">{c.name}</td>
                    <td className="px-6 py-4">
                      <span className="font-mono text-xs bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400 px-3 py-1 rounded-lg border border-blue-100 dark:border-blue-500/20 font-bold uppercase">
                        {c.code || 'N/A'}
                      </span>
                    </td>
                    <td className="sticky right-0 z-10 bg-white/95 px-6 py-4 text-right shadow-[-18px_0_30px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95">
                      <div className="flex justify-end gap-2 opacity-100 visible">
                        <button onClick={() => { setForm({ name: c.name, code: c.code }); setEditing(c.id); setModal(true) }} className="btn-secondary !h-9 !w-9 !p-0" title="Edit Country">
                          <Edit size={14} />
                        </button>
                        <button onClick={() => remove(c.id)} className="btn-danger-icon" title="Delete Country" aria-label="Delete Country">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={pagination.page}
            totalRecords={pagination.totalRecords}
            pageSize={pagination.pageSize}
            onPageChange={pagination.setPage}
            label="countries"
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Revise Country Profile' : 'Onboard New Country'} size="2xl">
        <div className="px-1 py-4">
          <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center gap-3 rounded-lg border border-blue-500 bg-blue-500/10 px-4 py-3 text-left text-blue-700 dark:text-blue-300">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white">
                <Globe size={15} />
              </span>
              <span className="min-w-0">
                <span className="block text-[9px] font-black uppercase tracking-widest">Page 1</span>
                <span className="block truncate text-[11px] font-black uppercase tracking-wide">Country Identity</span>
              </span>
            </div>
          </div>

          <section className="space-y-5">
            <h3 className="flex items-center gap-2 border-b border-slate-200 pb-3 text-[10px] font-black uppercase tracking-[0.2em] text-blue-600 dark:border-white/10">
              <Globe size={14} /> 1. Country Details
            </h3>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Country Name <span className="text-red-500">*</span></label>
                <input
                  className="input-field font-black uppercase tracking-tight"
                  value={form.name}
                  onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. INDIA"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Country Code</label>
                <input
                  className="input-field font-mono font-bold uppercase"
                  value={form.code}
                  onChange={e => setForm(p => ({ ...p, code: e.target.value.toUpperCase() }))}
                  placeholder="e.g. IN"
                />
              </div>
            </div>
          </section>

          <div className="mt-8 flex justify-end gap-3 border-t border-slate-100 pt-5 dark:border-white/5">
            <button className="btn-secondary px-6 font-bold" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-primary px-10 font-bold shadow-lg shadow-blue-500/20" onClick={save}>Save Profile</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
