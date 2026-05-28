import { useEffect, useMemo, useState } from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, PageHeader, Spinner, Empty, ExcelFilter, RecordPagination, SortableHeader, SearchableSelect, createOperationProgress, RECORDS_MUTATED_EVENT } from '../../components/ui'
import { Building, Trash2, Edit, Download, Upload, RotateCcw } from 'lucide-react'
import Papa from 'papaparse'
import { confirmDuplicateSkip } from '../../utils/importDuplicateGuard'

const PAGE_SIZE = 50
const CITY_IMPORT_CHUNK_SIZE = 5000
const CITY_ID_QUERY_LIMIT = 120

export default function City() {
  const [list, setList] = useState([])
  const [states, setStates] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState({ name: '', pinCode: '', stateId: '' })
  const [editing, setEditing] = useState(null)
  const [importing, setImporting] = useState(false)
  const [cityOptions, setCityOptions] = useState([])
  const [cityOptionsLoading, setCityOptionsLoading] = useState(false)
  const [cityOptionsLoaded, setCityOptionsLoaded] = useState(false)
  const [filters, setFilters] = useState({ cities: null, states: null, countries: null })
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' })
  const [pagination, setPagination] = useState({ page: 1, pageSize: PAGE_SIZE, totalRecords: 0, totalPages: 1 })
  const [wiping, setWiping] = useState(false)

  const selectedIds = (value) => (Array.isArray(value) ? value.filter(Boolean) : [])
  const formatIds = (ids, asBody) => {
    if (!ids?.length) return undefined
    return asBody ? ids : ids.join(',')
  }

  const getScopedCityOptions = () => {
    const selectedCountries = new Set(selectedIds(filters.countries))
    const selectedStates = new Set(selectedIds(filters.states))
    return cityOptions.filter(city => {
      const matchesCountry = !selectedCountries.size || selectedCountries.has(city.countryId)
      const matchesState = !selectedStates.size || selectedStates.has(city.stateId)
      return matchesCountry && matchesState
    })
  }

  const getCityIdFilter = () => {
    const selected = selectedIds(filters.cities)
    if (!selected.length) return { cityIds: [], excludeCityIds: [], useBody: false }

    const selectedSet = new Set(selected)
    const scopedOptions = getScopedCityOptions()
    const referenceIds = (scopedOptions.length ? scopedOptions : cityOptions).map(city => city.id).filter(Boolean)

    if (referenceIds.length && referenceIds.every(id => selectedSet.has(id))) {
      return { cityIds: [], excludeCityIds: [], useBody: false }
    }

    if (selected.length <= CITY_ID_QUERY_LIMIT) {
      return { cityIds: selected, excludeCityIds: [], useBody: false }
    }

    const excluded = referenceIds.filter(id => !selectedSet.has(id))
    if (excluded.length <= CITY_ID_QUERY_LIMIT) {
      return { cityIds: [], excludeCityIds: excluded, useBody: false }
    }

    return { cityIds: selected, excludeCityIds: [], useBody: true }
  }

  const buildCityRequest = (page = 1, extra = {}) => {
    const cityFilter = getCityIdFilter()
    const useBody = cityFilter.useBody
    const stateIds = selectedIds(filters.states)
    const countryIds = selectedIds(filters.countries)
    const payload = {
      page,
      pageSize: PAGE_SIZE,
      cityIds: formatIds(cityFilter.cityIds, useBody),
      excludeCityIds: formatIds(cityFilter.excludeCityIds, useBody),
      stateIds: formatIds(stateIds, useBody),
      countryIds: formatIds(countryIds, useBody),
      sortKey: sortConfig.key,
      sortDirection: sortConfig.direction,
      ...extra
    }
    Object.keys(payload).forEach(key => payload[key] === undefined && delete payload[key])
    return { payload, useBody }
  }

  const loadCities = async (page = 1, options = {}) => {
    if (!options.silent) setLoading(true)
    try {
      const request = buildCityRequest(page)
      const res = request.useBody
        ? await api.post('/locations/cities/search', request.payload, { skipMutationBroadcast: true })
        : await api.get('/locations/cities', { params: request.payload })
      setList(res.data.data || [])
      setPagination(res.data.meta || { page, pageSize: PAGE_SIZE, totalRecords: res.data.data?.length || 0, totalPages: 1 })
    } catch (e) {
      toast.error('Failed to load cities')
    } finally {
      if (!options.silent) setLoading(false)
    }
  }

  const invalidateCityOptions = () => {
    setCityOptionsLoaded(false)
  }

  const loadCityOptions = async () => {
    if (cityOptionsLoaded || cityOptionsLoading) return
    setCityOptionsLoading(true)
    try {
      const res = await api.get('/locations/cities', {
        params: {
          all: 'true',
          minimal: 'true',
          sortKey: 'name',
          sortDirection: 'asc'
        }
      })
        setCityOptions((res.data.data || []).map(city => ({
        id: city.id,
        stateId: city.stateId,
        countryId: city.state?.country?.id,
        label: [
          city.name,
          city.pinCode ? `PIN ${city.pinCode}` : '',
          city.state?.name,
          city.state?.country?.name
        ].filter(Boolean).join(' - ')
      })))
      setCityOptionsLoaded(true)
    } catch (e) {
      toast.error('Failed to load city filter')
    } finally {
      setCityOptionsLoading(false)
    }
  }

  const loadStates = async () => {
    try {
      const res = await api.get('/locations/states')
      setStates(res.data.data || [])
    } catch (e) {
      toast.error('Failed to load states')
    }
  }

  useEffect(() => { loadStates() }, [])

  useEffect(() => {
    loadCities(1)
  }, [filters.cities, filters.states, filters.countries, sortConfig])

  useEffect(() => {
    const handleRecordsMutated = (event) => {
      const detail = event.detail || {}
      const matchesCity = detail.endpoint === '/locations/cities' || detail.readEndpoint === '/locations/cities' || detail.path === '/masters/cities'
      if (!matchesCity) return
      event.preventDefault()
      invalidateCityOptions()
      if (detail.action === 'delete-all') {
        setWiping(true)
        window.setTimeout(() => {
          setList([])
          setPagination({ page: 1, pageSize: PAGE_SIZE, totalRecords: 0, totalPages: 1 })
          setWiping(false)
          loadCities(1, { silent: true })
        }, 260)
        return
      }
      window.setTimeout(() => loadCities(1, { silent: true }), 260)
    }
    window.addEventListener(RECORDS_MUTATED_EVENT, handleRecordsMutated)
    return () => window.removeEventListener(RECORDS_MUTATED_EVENT, handleRecordsMutated)
  }, [filters.cities, filters.states, filters.countries, sortConfig])

  const stateOptions = useMemo(() => (
    states.map(s => ({
      id: s.id,
      countryId: s.country?.id,
      label: `${s.name}${s.country?.name ? ` (${s.country.name})` : ''}`
    }))
  ), [states])

  const filteredStateOptions = useMemo(() => {
    if (!filters.countries?.length) return stateOptions
    const selectedCountries = new Set(filters.countries)
    return stateOptions.filter(state => selectedCountries.has(state.countryId))
  }, [filters.countries, stateOptions])

  const filteredCityOptions = useMemo(() => {
    const selectedCountries = new Set(filters.countries || [])
    const selectedStates = new Set(filters.states || [])
    return cityOptions.filter(city => {
      const matchesCountry = !selectedCountries.size || selectedCountries.has(city.countryId)
      const matchesState = !selectedStates.size || selectedStates.has(city.stateId)
      return matchesCountry && matchesState
    })
  }, [cityOptions, filters.countries, filters.states])

  const countryOptions = useMemo(() => {
    const countryMap = new Map()
    states.forEach(state => {
      if (state.country?.id && !countryMap.has(state.country.id)) {
        countryMap.set(state.country.id, state.country.name)
      }
    })
    return [...countryMap.entries()].map(([id, label]) => ({ id, label }))
  }, [states])

  const requestSort = (key) => {
    setSortConfig(previous => {
      if (previous?.key === key) {
        return { key, direction: previous.direction === 'asc' ? 'desc' : 'asc' }
      }
      return { key, direction: 'asc' }
    })
  }

  const setCountryFilter = (values) => {
    setFilters(previous => {
      const selectedCountries = new Set(values || [])
      const nextStates = selectedCountries.size
        ? (previous.states || []).filter(stateId => {
            const state = stateOptions.find(item => item.id === stateId)
            return state && selectedCountries.has(state.countryId)
          })
        : previous.states
      const nextStateSet = new Set(nextStates || [])
      const nextCities = selectedCountries.size || nextStateSet.size
        ? (previous.cities || []).filter(cityId => {
            const city = cityOptions.find(item => item.id === cityId)
            const countryOk = !selectedCountries.size || selectedCountries.has(city?.countryId)
            const stateOk = !nextStateSet.size || nextStateSet.has(city?.stateId)
            return city && countryOk && stateOk
          })
        : previous.cities
      return { countries: values, states: nextStates, cities: nextCities }
    })
  }

  const setStateFilter = (values) => {
    setFilters(previous => {
      const selectedStates = new Set(values || [])
      const nextCities = selectedStates.size
        ? (previous.cities || []).filter(cityId => {
            const city = cityOptions.find(item => item.id === cityId)
            return city && selectedStates.has(city.stateId)
          })
        : previous.cities
      return { ...previous, states: values, cities: nextCities }
    })
  }

  const resetFilters = () => setFilters({ cities: null, states: null, countries: null })

  const exportCSV = () => {
    const progress = createOperationProgress('Exporting City Master')
    const run = async () => {
      try {
        progress.update(12, 'Fetching city records')
        const request = buildCityRequest(1, { all: 'true' })
        const res = request.useBody
          ? await api.post('/locations/cities/search', request.payload, { skipMutationBroadcast: true })
          : await api.get('/locations/cities', { params: request.payload })
        const rows = res.data.data || []
        if (!rows.length) {
          progress.error('No city records found')
          toast.error('City export failed: no records found')
          return
        }
        progress.update(55, `${rows.length} cities ready`)
        const csv = Papa.unparse(rows.map(c => ({
          'City Name': c.name,
          'City Pin Code': c.pinCode,
          'State Name': c.state?.name,
          'State Code': c.state?.code,
          'Country Name': c.state?.country?.name,
          'Country Code': c.state?.country?.code
        })))
        progress.update(82, 'Preparing CSV file')
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.setAttribute('download', `City_Master_${new Date().toLocaleDateString()}.csv`)
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        progress.success(`${rows.length} cities exported`)
      } catch (e) {
        progress.error('City export failed')
        toast.error('City export failed')
      }
    }
    run()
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
    const progress = createOperationProgress('Importing City Master')
    const pendingRows = []
    let scannedRows = 0
    let uploadedRows = 0
    let insertedRows = 0
    let missingStateRows = 0
    let duplicateRows = 0
    let existingRows = 0
    let autoCreatedStates = 0
    let autoCreatedCountries = 0
    const missingStates = new Map()
    let failed = false
    let stopped = false
    let duplicatePromptResolved = false

    const flushRows = async () => {
      if (!pendingRows.length) return true
      const batch = pendingRows.splice(0, CITY_IMPORT_CHUNK_SIZE)
      const res = await api.post('/locations/cities/bulk', { data: batch })
      const data = res.data || {}
      const chunkDuplicateRows = Number(data.duplicateRows || 0) + Number(data.existingRows || 0)
      uploadedRows += Number(data.received || batch.length)
      insertedRows += Number(data.count || 0)
      missingStateRows += Number(data.missingStateRows || 0)
      duplicateRows += Number(data.duplicateRows || 0)
      existingRows += Number(data.existingRows || 0)
      autoCreatedStates += Number(data.autoCreatedStates || 0)
      autoCreatedCountries += Number(data.autoCreatedCountries || 0)
      ;(data.missingStates || []).forEach(item => {
        const key = item.name || '(blank)'
        missingStates.set(key, (missingStates.get(key) || 0) + Number(item.count || 0))
      })
      if (chunkDuplicateRows > 0 && !duplicatePromptResolved) {
        duplicatePromptResolved = true
        const shouldContinue = confirmDuplicateSkip({
          title: 'City import',
          duplicate: `${chunkDuplicateRows} city rows already exist ya same CSV me duplicate hain`,
          imported: insertedRows,
          scanned: scannedRows
        })
        if (!shouldContinue) {
          stopped = true
          return false
        }
      }
      return true
    }

    const finishStoppedImport = async () => {
      progress.update(88, 'Refreshing city list')
      invalidateCityOptions()
      await loadCities(1, { silent: true })
      const duplicateTotal = duplicateRows + existingRows
      progress.success(`${insertedRows} new cities imported. Import stopped after ${uploadedRows} uploaded rows. ${duplicateTotal} duplicate/existing skipped.`)
      toast.success(`${insertedRows} cities imported; upload stopped by user`)
      setImporting(false)
      e.target.value = ''
    }

    progress.update(8, 'Reading CSV file')
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      chunkSize: 1024 * 1024,
      chunk: async (results, parser) => {
        parser.pause()
        try {
          scannedRows += results.data.length
          results.data.forEach(row => {
            const item = {
              name: row.cityName || row.City || row['City Name'] || row.name,
              pinCode: row.pinCode || row.cityPinCode || row['City Pin Code'] || row['Pin Code'] || row.pincode,
              stateName: row.stateName || row.State || row['State Name'],
              stateCode: row.stateCode || row['State Code'],
              countryName: row.countryName || row.Country || row['Country Name'],
              countryCode: row.countryCode || row['Country Code'] || row['ISO Code']
            }
            if (item.name && (item.stateName || item.stateCode)) pendingRows.push(item)
          })

          while (pendingRows.length >= CITY_IMPORT_CHUNK_SIZE) {
            const shouldContinue = await flushRows()
            if (!shouldContinue) {
              parser.abort()
              await finishStoppedImport()
              return
            }
          }

          const cursor = Number(results.meta?.cursor || 0)
          const approx = file.size ? 12 + Math.min(72, Math.round((cursor / file.size) * 72)) : 42
          progress.update(approx, `Scanned ${scannedRows}, uploaded ${uploadedRows}`)
          parser.resume()
        } catch (err) {
          failed = true
          parser.abort()
          progress.error(err.response?.data?.message || 'City import failed')
          toast.error('Import Failed')
          setImporting(false)
          e.target.value = ''
        }
      },
      complete: async () => {
        if (failed || stopped) return
        try {
          while (pendingRows.length) {
            const shouldContinue = await flushRows()
            if (!shouldContinue) {
              await finishStoppedImport()
              return
            }
          }
          if (!uploadedRows) {
            progress.error('No valid city rows found')
            toast.error('Import Failed')
            return
          }
          progress.update(88, 'Refreshing city list')
          toast.success('Import Successful')
          invalidateCityOptions()
          await loadCities(1, { silent: true })
          const skippedRows = Math.max(0, uploadedRows - insertedRows)
          const topMissing = [...missingStates.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([name, count]) => `${name} (${count})`)
            .join(', ')
          const importDetail = missingStateRows
            ? `${insertedRows} imported, ${missingStateRows} skipped: state not found${topMissing ? ` - ${topMissing}` : ''}`
            : `${insertedRows} new cities imported, ${skippedRows} skipped`
          if (missingStateRows) {
            toast.error(`${missingStateRows} rows skipped: State Master me state nahi mili. Pehle State Master import karein ya City CSV me Country column add karein.`)
          }
          if (autoCreatedStates || autoCreatedCountries) {
            toast.success(`${autoCreatedCountries} countries aur ${autoCreatedStates} states auto-created`)
          }
          if (duplicateRows || existingRows) {
            toast(`${duplicateRows + existingRows} duplicate/already existing city rows skipped`)
          }
          progress.success(importDetail)
        } catch (err) {
          progress.error(err.response?.data?.message || 'City import failed')
          toast.error('Import Failed')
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
    if (!form.name || !form.stateId) return toast.error('Name and State are required')
    try {
      if (editing) await api.put(`/locations/cities/${editing}`, form)
      else await api.post('/locations/cities', form)
      toast.success('City saved successfully')
      setModal(false)
      invalidateCityOptions()
      loadCities(editing ? pagination.page : 1)
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error saving city')
    }
  }

  const remove = async (id) => {
    if (!window.confirm('Are you sure you want to delete this city?')) return
    try {
      await api.delete(`/locations/cities/${id}`)
      toast.success('City deleted')
      invalidateCityOptions()
      loadCities(list.length === 1 && pagination.page > 1 ? pagination.page - 1 : pagination.page)
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error deleting city')
    }
  }

  return (
    <div className="record-page-shell p-6">
      <PageHeader 
        title="City Master"
        subtitle="Manage cities mapped to states and countries."
        icon={<Building size={24} className="text-emerald-600" />}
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
            <button className="btn-primary" onClick={() => { setForm({ name: '', pinCode: '', stateId: '' }); setEditing(null); setModal(true) }}>
              + Add City
            </button>
          </div>
        } 
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-2 xl:grid-cols-4 [&>*]:w-full">
          <ExcelFilter
            label="Country"
            options={countryOptions}
            value={filters.countries}
            labelKey="label"
            valueKey="id"
            onChange={setCountryFilter}
            placeholder="All Countries"
          />
          <ExcelFilter
            label="State"
            options={filteredStateOptions}
            value={filters.states}
            labelKey="label"
            valueKey="id"
            onChange={setStateFilter}
            placeholder="All States"
          />
          <ExcelFilter
            label="City"
            options={filteredCityOptions}
            value={filters.cities}
            labelKey="label"
            valueKey="id"
            onChange={values => setFilters(p => ({ ...p, cities: values }))}
            onOpen={loadCityOptions}
            loading={cityOptionsLoading}
            placeholder={cityOptionsLoaded ? 'All Cities' : 'Load Cities'}
          />
          <button className="btn-secondary mt-auto h-[42px] w-full px-3" onClick={resetFilters} title="Reset Filters">
            <RotateCcw size={16} /> Reset
          </button>
        </div>
      </div>

      {loading ? <div className="flex h-64 items-center justify-center"><Spinner /></div> : (
        <div className={`record-table-card card overflow-hidden transition-all duration-300 ease-out ${wiping ? 'translate-y-2 opacity-25 blur-[1px]' : 'translate-y-0 opacity-100 blur-0'}`}>
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1040px] text-left">
              <thead className="table-head">
                <tr>
                  <th className="table-th"><SortableHeader label="City Name" sortKey="name" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th"><SortableHeader label="City Pin Code" sortKey="pinCode" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th"><SortableHeader label="State Name" sortKey="state.name" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th"><SortableHeader label="Country Name" sortKey="state.country.name" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th sticky right-0 z-30 min-w-[120px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {list.length === 0 ? (
                  <tr><td colSpan={5}><Empty message="No cities found" /></td></tr>
                ) : list.map(c => (
                      <tr key={c.id} data-record-id={c.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    <td className="px-6 py-4 text-sm font-black text-slate-800 dark:text-white uppercase tracking-tight">{c.name}</td>
                    <td className="px-6 py-4">
                      <span className="font-mono text-xs bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 px-3 py-1 rounded-lg border border-emerald-100 dark:border-emerald-500/20 font-bold uppercase">
                        {c.pinCode || 'N/A'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">
                      {c.state?.name || '-'}
                    </td>
                    <td className="px-6 py-4 text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">
                      {c.state?.country?.name || '-'}
                    </td>
                    <td className="sticky right-0 z-10 bg-white/95 px-6 py-4 text-right shadow-[-18px_0_30px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95">
                      <div className="flex justify-end gap-2 opacity-100 visible">
                        <button onClick={() => { setForm({ name: c.name, pinCode: c.pinCode || '', stateId: c.stateId }); setEditing(c.id); setModal(true) }} className="btn-secondary !h-9 !w-9 !p-0" title="Edit City">
                          <Edit size={14} />
                        </button>
                        <button onClick={() => remove(c.id)} className="btn-danger-icon" title="Delete City" aria-label="Delete City">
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
            onPageChange={loadCities}
            label="cities"
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Revise City Profile' : 'Register New City'} size="2xl">
        <div className="px-1 py-4">
          <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center gap-3 rounded-lg border border-emerald-500 bg-emerald-500/10 px-4 py-3 text-left text-emerald-700 dark:text-emerald-300">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-emerald-500 text-white">
                <Building size={15} />
              </span>
              <span className="min-w-0">
                <span className="block text-[9px] font-black uppercase tracking-widest">Page 1</span>
                <span className="block truncate text-[11px] font-black uppercase tracking-wide">City Mapping</span>
              </span>
            </div>
          </div>

          <section className="space-y-5">
            <h3 className="flex items-center gap-2 border-b border-slate-200 pb-3 text-[10px] font-black uppercase tracking-[0.2em] text-emerald-600 dark:border-white/10">
              <Building size={14} /> 1. City Details
            </h3>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">State <span className="text-red-500">*</span></label>
                <SearchableSelect
                  options={stateOptions}
                  value={form.stateId}
                  onChange={value => setForm(p => ({ ...p, stateId: value }))}
                  labelKey="label"
                  valueKey="id"
                  placeholder="Select State"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">City Name <span className="text-red-500">*</span></label>
                <input
                  className="input-field font-black uppercase tracking-tight"
                  value={form.name}
                  onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. NOIDA"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">City Pin Code</label>
                <input
                  className="input-field font-mono font-bold uppercase tracking-tight"
                  value={form.pinCode}
                  onChange={e => setForm(p => ({ ...p, pinCode: e.target.value }))}
                  placeholder="e.g. 201301"
                />
              </div>
            </div>
          </section>

          <div className="mt-8 flex justify-end gap-3 border-t border-slate-100 pt-5 dark:border-white/5">
            <button className="btn-secondary px-6 font-bold" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-primary px-10 font-bold shadow-lg shadow-emerald-500/20" onClick={save}>Save City</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
