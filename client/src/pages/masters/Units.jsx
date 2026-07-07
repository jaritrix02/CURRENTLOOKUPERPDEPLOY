import { useEffect, useMemo, useState } from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, PageHeader, Spinner, Empty, ExcelFilter, RecordPagination, SortableHeader, Badge, StatCard, useRecordPagination, useTableSort } from '../../components/ui'
import { RotateCcw, Boxes, Check, Database } from 'lucide-react'
import ExcelColumnFilter from '../../components/ExcelColumnFilter'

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
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(blankForm)
  const [editing, setEditing] = useState(null)
  const [filters, setFilters] = useState({ codes: null, names: null, baseTypes: null })

  const existingCodes = useMemo(() => {
    if (!editing) return new Set(list.map(u => u.unitCode?.toUpperCase()))
    return new Set(list.filter(u => u.id !== editing).map(u => u.unitCode?.toUpperCase()))
  }, [list, editing])

  const existingNames = useMemo(() => {
    if (!editing) return new Set(list.map(u => u.unitName?.toUpperCase()))
    return new Set(list.filter(u => u.id !== editing).map(u => u.unitName?.toUpperCase()))
  }, [list, editing])

  const load = () => {
    setLoading(true)
    Promise.all([
      api.get('/units'),
      api.get('/items')
    ])
      .then(([unitRes, itemRes]) => {
        setList(unitRes.data.data || [])
        setItems(itemRes.data.data || [])
      })
      .catch(() => toast.error('Failed to load units'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  // Listen for PageHeader Refresh → reload data
  useEffect(() => {
    const handler = () => load()
    window.addEventListener('nexuserp:mutation', handler)
    return () => window.removeEventListener('nexuserp:mutation', handler)
  }, [load])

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

  const filteredUnits = useMemo(() => list.filter(unit => {
    const matchCode = !filters.codes || filters.codes.includes(unit.unitCode)
    const matchName = !filters.names || filters.names.includes(unit.unitName)
    const type = unit.isBaseUnit === false ? 'DERIVED' : 'BASE'
    const matchBase = !filters.baseTypes || filters.baseTypes.includes(type)
    return matchCode && matchName && matchBase
  }), [list, filters])

  const { sortedRecords, sortConfig, requestSort } = useTableSort(filteredUnits, { key: 'unitCode', direction: 'asc' })
  const printUnits = () => window.print()
  const pagination = useRecordPagination(sortedRecords, { resetKey: JSON.stringify({ filters, sortConfig }) })
  const resetFilters = () => setFilters({ codes: null, names: null, baseTypes: null })

  const codeOptions = useMemo(() => [...new Set(filteredUnits.map(u => u.unitCode).filter(Boolean))].map(c => ({ label: c, value: c })), [filteredUnits])
  const nameOptions = useMemo(() => [...new Set(list.map(u => u.unitName).filter(Boolean))].map(n => ({ label: n, value: n })), [list])



  return (
    <div className="record-page-shell pb-20">
      <PageHeader
        title="Unit Master"
        subtitle="Unit master management"
        icon={<RotateCcw size={24} className="text-teal-600 dark:text-teal-300" />}
        hidePrint
        actions={
          <>
            <button className="btn-secondary h-10 px-3 text-[11px]" onClick={printUnits} title="Print"><span className="hidden sm:inline">🖨️ Print</span></button>
            <button className="btn-primary" onClick={openCreate}>+ Add Unit</button>
          </>
        }
      />

      <div className="flex justify-end mb-2">
        <button type="button" className="btn-secondary h-10 px-3 text-[11px]" onClick={() => window.print()} title="Print">
          🖨️ Print
        </button>
      </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard label="Total Units" value={list.length} icon={<Boxes size={20} />} color="blue" />
          <StatCard label="Base Units" value={list.filter(u => u.isBaseUnit).length} icon={<Check size={20} />} color="emerald" />
          <StatCard label="In Use" value={list.filter(u => items.some(item => item.unitId === u.id)).length} icon={<Database size={20} />} color="amber" />
        </div>

      {loading ? <Spinner /> : (
        <section className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1080px] text-left excel-table">
              <thead className="table-head">
                <tr>
                  <th className="table-th">
                    <div className="flex items-center gap-1">
                      <SortableHeader label="Unit Code" sortKey="unitCode" sortConfig={sortConfig} onSort={requestSort} />
                      <ExcelColumnFilter field="unitCode" label="Unit Code" data={list} value={filters.codes} onChange={(f) => setFilters(prev => ({ ...prev, codes: f.values || null }))} />
                    </div>
                  </th>
                  <th className="table-th">
                    <div className="flex items-center gap-1">
                      <SortableHeader label="Unit Name" sortKey="unitName" sortConfig={sortConfig} onSort={requestSort} />
                      <ExcelColumnFilter field="unitName" label="Unit Name" data={list} value={filters.names} onChange={(f) => setFilters(prev => ({ ...prev, names: f.values || null }))} />
                    </div>
                  </th>
                  <th className="table-th"><SortableHeader label="Decimal Places" sortKey="decimalPlaces" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th"><SortableHeader label="Type" sortKey="isBaseUnit" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th"><SortableHeader label="Conversion Factor" sortKey="conversionFactor" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 bg-white dark:divide-white/5 dark:bg-[#141922]">
                {!pagination.pageRecords.length ? (
                  <tr><td colSpan={7}><Empty message="No units found" /></td></tr>
                ) : pagination.pageRecords.map(unit => (
                  <tr key={unit.id} data-record-id={unit.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                    <td className="px-4 py-3 text-xs font-black uppercase tracking-wider text-cyan-600 dark:text-cyan-300">{unit.unitCode || '-'}</td>
                    <td className="px-4 py-3 text-xs font-black uppercase text-slate-950 dark:text-white">{unit.unitName}</td>
                    <td className="px-4 py-3 text-xs font-black text-slate-700 dark:text-slate-200">{unit.decimalPlaces}</td>
                    <td className="px-4 py-3 text-xs font-black text-slate-700 dark:text-slate-200">{unit.isBaseUnit ? 'BASE' : 'DERIVED'}</td>
                    <td className="px-4 py-3 text-xs font-black text-slate-700 dark:text-slate-200">{unit.conversionFactor}</td>
                    <td className="px-4 py-3"><Badge status={unit.isBaseUnit ? 'BASE' : 'DERIVED'} /></td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => openEdit(unit)} className="btn-secondary px-3 py-1.5 text-[10px] font-black uppercase tracking-widest">Edit</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="unit master" />
        </section>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Edit Unit' : 'Add Unit'} size="lg">
        <div className="space-y-5">
          <div>
            <label className="label">Unit Code *</label>
            <input className="input-field font-black uppercase" value={form.unitCode} onChange={e => setForm(p => ({ ...p, unitCode: e.target.value.toUpperCase() }))} placeholder="e.g. PCS" />
          </div>
          <div>
            <label className="label">Unit Name *</label>
            <input className="input-field" value={form.unitName} onChange={e => setForm(p => ({ ...p, unitName: e.target.value }))} placeholder="e.g. Pieces" />
          </div>
          <div>
            <label className="label">Description</label>
            <input className="input-field" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} placeholder="Description" />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="label">Decimal Places</label>
              <input type="number" className="input-field" value={form.decimalPlaces} onChange={e => setForm(p => ({ ...p, decimalPlaces: Math.max(0, Number(e.target.value)) }))} />
            </div>
            <div>
              <label className="label">Is Base Unit</label>
              <select className="input-field" value={form.isBaseUnit} onChange={e => setForm(p => ({ ...p, isBaseUnit: e.target.value === 'true' }))}>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </div>
            <div>
              <label className="label">Conversion Factor</label>
              <input type="number" className="input-field" value={form.conversionFactor} onChange={e => setForm(p => ({ ...p, conversionFactor: Math.max(0, Number(e.target.value)) }))} disabled={form.isBaseUnit} />
            </div>
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-6 dark:border-white/10">
            <button className="btn-secondary px-8" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-primary px-10" onClick={save}>Save Unit</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
