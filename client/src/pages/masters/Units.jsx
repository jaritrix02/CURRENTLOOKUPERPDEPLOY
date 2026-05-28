import { useEffect, useMemo, useState } from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, PageHeader, Spinner, Empty, ExcelFilter, RecordPagination, SortableHeader, Badge, useRecordPagination, useTableSort } from '../../components/ui'
import { RotateCcw } from 'lucide-react'

const blankForm = {
  unitCode: '',
  unitName: '',
  description: '',
  decimalPlaces: 0,
  isBaseUnit: true,
  conversionFactor: 1
}

const normalizeForm = (form) => ({
  unitCode: String(form.unitCode || '').trim().toUpperCase(),
  unitName: String(form.unitName || '').trim(),
  description: String(form.description || '').trim(),
  decimalPlaces: Math.max(0, Math.trunc(Number(form.decimalPlaces) || 0)),
  isBaseUnit: Boolean(form.isBaseUnit),
  conversionFactor: Boolean(form.isBaseUnit) ? 1 : Math.max(0, Number(form.conversionFactor) || 1)
})

export default function Units() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(blankForm)
  const [editing, setEditing] = useState(null)
  const [filters, setFilters] = useState({ units: null, codes: null, baseTypes: null })

  const load = () => {
    setLoading(true)
    api.get('/units')
      .then(r => setList(r.data.data || []))
      .catch(() => toast.error('Failed to load units'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const openCreate = () => {
    setForm(blankForm)
    setEditing(null)
    setModal(true)
  }

  const openEdit = (unit) => {
    setForm({
      unitCode: unit.unitCode || '',
      unitName: unit.unitName || '',
      description: unit.description || '',
      decimalPlaces: unit.decimalPlaces ?? 0,
      isBaseUnit: unit.isBaseUnit ?? true,
      conversionFactor: unit.conversionFactor ?? 1
    })
    setEditing(unit.id)
    setModal(true)
  }

  const save = async () => {
    const payload = normalizeForm(form)
    if (!payload.unitCode) return toast.error('Unit code required')
    if (!payload.unitName) return toast.error('Unit name required')

    try {
      if (editing) await api.put(`/units/${editing}`, payload)
      else await api.post('/units', payload)
      toast.success(editing ? 'Unit updated' : 'Unit added')
      setModal(false)
      load()
    } catch(e) {
      toast.error(e.response?.data?.message || 'Error saving unit')
    }
  }

  const unitOptions = useMemo(() => list.map(unit => ({
    id: unit.id,
    label: `${unit.unitCode || 'CODE'} - ${unit.unitName || 'Unit'}`
  })), [list])

  const codeOptions = useMemo(() => [...new Set(list.map(unit => unit.unitCode).filter(Boolean))]
    .map(code => ({ label: code, value: code })), [list])

  const baseTypeOptions = [
    { label: 'Base Unit', value: 'BASE' },
    { label: 'Conversion Unit', value: 'DERIVED' }
  ]

  const filteredUnits = useMemo(() => list.filter(unit => {
    const matchUnit = !filters.units || filters.units.includes(unit.id)
    const matchCode = !filters.codes || filters.codes.includes(unit.unitCode)
    const type = unit.isBaseUnit === false ? 'DERIVED' : 'BASE'
    const matchBase = !filters.baseTypes || filters.baseTypes.includes(type)
    return matchUnit && matchCode && matchBase
  }), [list, filters])

  const { sortedRecords, sortConfig, requestSort } = useTableSort(filteredUnits, { key: 'unitCode', direction: 'asc' })
  const pagination = useRecordPagination(sortedRecords, { resetKey: JSON.stringify({ filters, sortConfig }) })
  const resetFilters = () => setFilters({ units: null, codes: null, baseTypes: null })

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        title="Units of Measurement"
        subtitle="Define UOM codes, precision, base units, and conversion factors."
        actions={<button className="btn-primary" onClick={openCreate}>+ Add Unit</button>}
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-end">
          <div className="md:col-span-2">
            <ExcelFilter label="Unit Search" options={unitOptions} value={filters.units} labelKey="label" valueKey="id" onChange={values => setFilters(p => ({ ...p, units: values }))} placeholder="All Units" />
          </div>
          <ExcelFilter label="Unit Code" options={codeOptions} value={filters.codes} onChange={values => setFilters(p => ({ ...p, codes: values }))} placeholder="All Codes" />
          <ExcelFilter label="Unit Type" options={baseTypeOptions} value={filters.baseTypes} onChange={values => setFilters(p => ({ ...p, baseTypes: values }))} placeholder="All Types" />
          <button className="btn-secondary h-[42px] px-3 mt-auto" onClick={resetFilters} title="Reset Filters"><RotateCcw size={16}/> Reset</button>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 dark:bg-gray-800">
                <tr>
                  <th className="px-6 py-3"><SortableHeader label="Unit Code" sortKey="unitCode" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-3"><SortableHeader label="Unit Name" sortKey="unitName" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Description</th>
                  <th className="px-6 py-3"><SortableHeader label="Decimal Places" sortKey="decimalPlaces" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-3"><SortableHeader label="Base Unit" sortKey="isBaseUnit" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-3"><SortableHeader label="Conversion Factor" sortKey="conversionFactor" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white dark:divide-gray-700 dark:bg-gray-800">
                {filteredUnits.length === 0 ? <tr><td colSpan={7}><Empty /></td></tr> : pagination.pageRecords.map(unit => (
                  <tr key={unit.id} data-record-id={unit.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-6 py-4">
                      <span className="rounded-lg bg-gray-100 px-3 py-1 font-mono text-xs font-black uppercase text-gray-800 dark:bg-gray-700 dark:text-white">{unit.unitCode}</span>
                    </td>
                    <td className="px-6 py-4 text-sm font-black uppercase tracking-tight text-slate-800 dark:text-white">{unit.unitName}</td>
                    <td className="max-w-[320px] px-6 py-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span className="line-clamp-2">{unit.description || '-'}</span>
                    </td>
                    <td className="px-6 py-4 text-xs font-black text-slate-700 dark:text-slate-300">{unit.decimalPlaces ?? 0}</td>
                    <td className="px-6 py-4">
                      <Badge variant={unit.isBaseUnit === false ? 'purple' : 'emerald'}>{unit.isBaseUnit === false ? 'Conversion' : 'Base'}</Badge>
                    </td>
                    <td className="px-6 py-4 text-xs font-black text-slate-700 dark:text-slate-300">{unit.conversionFactor ?? 1}</td>
                    <td className="px-6 py-4 text-right">
                      <button onClick={() => openEdit(unit)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest">Edit</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="units" />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Edit Unit' : 'Add Unit'} size="lg">
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="label">Unit Code *</label>
              <input className="input-field font-black uppercase" value={form.unitCode} onChange={e => setForm(p => ({ ...p, unitCode: e.target.value.toUpperCase() }))} placeholder="E.G. KG" />
            </div>
            <div>
              <label className="label">Unit Name *</label>
              <input className="input-field" value={form.unitName} onChange={e => setForm(p => ({ ...p, unitName: e.target.value }))} placeholder="E.G. Kilograms" />
            </div>
          </div>
          <div>
            <label className="label">Description</label>
            <input className="input-field" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} placeholder="E.G. Weight in KG" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="label">Decimal Places</label>
              <input type="number" min="0" className="input-field" value={form.decimalPlaces} onChange={e => setForm(p => ({ ...p, decimalPlaces: e.target.value }))} />
            </div>
            <label className="flex h-[46px] items-center gap-3 self-end rounded-xl border border-slate-200 bg-slate-50 px-4 text-xs font-black uppercase tracking-widest text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              <input type="checkbox" checked={Boolean(form.isBaseUnit)} onChange={e => setForm(p => ({ ...p, isBaseUnit: e.target.checked, conversionFactor: e.target.checked ? 1 : p.conversionFactor }))} />
              Is Base Unit
            </label>
            <div>
              <label className="label">Conversion Factor</label>
              <input type="number" min="0" step="0.0001" disabled={Boolean(form.isBaseUnit)} className="input-field disabled:cursor-not-allowed disabled:opacity-60" value={form.isBaseUnit ? 1 : form.conversionFactor} onChange={e => setForm(p => ({ ...p, conversionFactor: e.target.value }))} />
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
            Example: PCS, Pieces, Individual items, 0, True, 1. BOX12 jaise derived unit ke liye Is Base Unit false aur Conversion Factor 12 rakhein.
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-5 dark:border-white/10">
            <button className="btn-secondary" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-primary" onClick={save}>Save Unit</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
