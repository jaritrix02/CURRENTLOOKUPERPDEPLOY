import { useEffect, useMemo, useState } from 'react'
import { Edit3, Plus, RotateCcw, Ruler, Settings2, Trash2, Zap } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'
import {
  Empty,
  FormRow,
  Modal,
  PageHeader,
  RecordPagination,
  SearchableSelect,
  Spinner,
  useRecordPagination
} from '../../components/ui'

const DEFAULT_FORM = {
  name: '',
  unit: '',
  minValue: '',
  maxValue: '',
  type: 'RANGE',
  instrument: '',
  method: '',
  description: ''
}

const MODALITY_OPTIONS = [
  { label: 'RANGE (MIN - MAX)', value: 'RANGE' },
  { label: 'MINIMUM REQUIRED (>=)', value: 'MIN_ONLY' },
  { label: 'MAXIMUM ALLOWED (<=)', value: 'MAX_ONLY' },
  { label: 'FIXED VALUE (=)', value: 'FIXED' },
  { label: 'YES / NO', value: 'YES_NO' },
  { label: 'OBSERVATION / TEXT VALUE', value: 'OBSERVATION' }
]

const ITEM_TYPE_OPTIONS = [
  { label: 'Raw Material', value: 'RAW_MATERIAL' },
  { label: 'Semi Finished', value: 'SEMI_FINISHED' },
  { label: 'Finished Goods', value: 'FINISHED' },
  { label: 'Consumable Items', value: 'CONSUMABLE' },
  { label: 'Fixed Assets', value: 'FIXED_ASSET' },
  { label: 'Tools & Fixtures', value: 'TOOLS_FIXTURES' },
  { label: 'Measurement Instrument', value: 'MEASUREMENT_INSTRUMENT' },
  { label: 'Service Item', value: 'SERVICE_ITEM' },
  { label: 'Packing Material', value: 'PACKING_MATERIAL' },
  { label: 'Repair & Maintenance', value: 'REPAIR_MAINTENANCE' },
  { label: 'CNC Tooling', value: 'CNC_TOOLING' },
  { label: 'VMC Tooling', value: 'VMC_TOOLING' },
  { label: 'Tooling', value: 'TOOLING' },
  { label: 'Wastage & Scrap', value: 'WASTAGE_SCRAP' }
]

const getRangeDisplay = (parameter) => {
  if (parameter.type === 'YES_NO') return 'YES / NO'
  if (parameter.type === 'OBSERVATION' || parameter.type === 'TEXT') return 'OBSERVATION'
  if (parameter.type === 'MIN_ONLY') return `>= ${parameter.minValue ?? '-'}`
  if (parameter.type === 'MAX_ONLY') return `<= ${parameter.maxValue ?? '-'}`
  if (parameter.type === 'FIXED') return `${parameter.minValue ?? '-'}`
  return `${parameter.minValue ?? '-'} - ${parameter.maxValue ?? '-'}`
}

const unwrapList = (response) => {
  const payload = response?.data
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  return []
}

export default function QCParameters() {
  const [list, setList] = useState([])
  const [units, setUnits] = useState([])
  const [items, setItems] = useState([])
  const [itemStandards, setItemStandards] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editData, setEditData] = useState(null)
  const [form, setForm] = useState(DEFAULT_FORM)
  const [categoryFilter, setCategoryFilter] = useState('')
  const [itemFilter, setItemFilter] = useState('')
  const [parameterSearch, setParameterSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [methodFilter, setMethodFilter] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const [paramRes, unitRes, itemRes, standardRes] = await Promise.allSettled([
        api.get('/qc-parameters'),
        api.get('/units'),
        api.get('/items'),
        api.get('/item-qc-standards', { params: { activeOnly: false } })
      ])
      if (paramRes.status === 'fulfilled') setList(unwrapList(paramRes.value))
      else toast.error(paramRes.reason?.message || 'QC parameters load nahi huye')
      if (unitRes.status === 'fulfilled') setUnits(unwrapList(unitRes.value))
      else toast.error(unitRes.reason?.message || 'Units load nahi huye')
      if (itemRes.status === 'fulfilled') setItems(unwrapList(itemRes.value))
      else toast.error(itemRes.reason?.message || 'Items load nahi huye')
      if (standardRes.status === 'fulfilled') setItemStandards(unwrapList(standardRes.value))
      else toast.error(standardRes.reason?.message || 'Item standards load nahi huye')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const filtered = useMemo(() => (
    list.filter(parameter => {
      const search = parameterSearch.trim().toLowerCase()
      const searchText = [
        parameter.name,
        parameter.type,
        parameter.unit,
        parameter.instrument,
        parameter.method,
        parameter.description,
        getRangeDisplay(parameter)
      ].filter(Boolean).join(' ').toLowerCase()
      const matchesSearch = !search || searchText.includes(search)
      const matchesCategory = !categoryFilter || itemStandards.some(standard => standard.parameterId === parameter.id && standard.item?.itemType === categoryFilter)
      const matchesItem = !itemFilter || itemStandards.some(standard => standard.parameterId === parameter.id && standard.itemId === itemFilter)
      const matchesType = !typeFilter || parameter.type === typeFilter
      const matchesMethod = !methodFilter || parameter.method === methodFilter
      return matchesSearch && matchesCategory && matchesItem && matchesType && matchesMethod
    })
  ), [list, parameterSearch, categoryFilter, itemFilter, itemStandards, typeFilter, methodFilter])

  const pagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ parameterSearch, categoryFilter, itemFilter, typeFilter, methodFilter })
  })

  const unitOptions = units.map(unit => ({
    value: unit.unitCode || unit.UnitCode || unit.code || unit.unitName || unit.name || unit.id,
    label: `${unit.unitCode || unit.UnitCode || unit.code || 'UNIT'} - ${unit.unitName || unit.UnitName || unit.name || 'Unit'}`,
    subLabel: unit.isBaseUnit === false ? 'Conversion Unit' : 'Base Unit'
  }))

  const methodOptions = useMemo(() => {
    const methodMap = new Map()
    list.forEach(parameter => {
      if (parameter.method) methodMap.set(parameter.method, { value: parameter.method, label: parameter.method })
    })
    return Array.from(methodMap.values()).sort((left, right) => left.label.localeCompare(right.label))
  }, [list])

  const itemFilterOptions = useMemo(() => {
    const linkedItemIds = new Set(itemStandards.map(standard => standard.itemId).filter(Boolean))
    return items
      .filter(item => linkedItemIds.has(item.id))
      .filter(item => !categoryFilter || item.itemType === categoryFilter)
      .map(item => ({
        value: item.id,
        label: `${item.itemCode || ''} - ${item.itemName || '-'}`,
        subLabel: item.itemType || '-'
      }))
      .sort((left, right) => left.label.localeCompare(right.label))
  }, [categoryFilter, itemStandards, items])

  const openModal = (parameter = null) => {
    setEditData(parameter)
    setForm(parameter ? {
      ...DEFAULT_FORM,
      ...parameter,
      minValue: parameter.minValue ?? '',
      maxValue: parameter.maxValue ?? ''
    } : DEFAULT_FORM)
    setShowModal(true)
  }

  const handleSubmit = async () => {
    const tid = toast.loading('Saving QC Parameter...')
    try {
      const payload = { ...form }
      if (payload.type === 'MIN_ONLY') payload.maxValue = null
      if (payload.type === 'MAX_ONLY') payload.minValue = null
      if (payload.type === 'FIXED') payload.maxValue = null
      if (['YES_NO', 'OBSERVATION', 'TEXT'].includes(payload.type)) {
        payload.minValue = null
        payload.maxValue = null
      }

      if (editData) await api.put(`/qc-parameters/${editData.id}`, payload)
      else await api.post('/qc-parameters', payload)

      toast.success('QC Parameter saved', { id: tid })
      setShowModal(false)
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'QC Parameter save nahi hua', { id: tid })
    }
  }

  const deleteParam = async (id) => {
    if (!confirm('Delete this QC parameter?')) return
    const tid = toast.loading('Deleting QC Parameter...')
    try {
      await api.delete(`/qc-parameters/${id}`)
      toast.success('QC Parameter deleted', { id: tid })
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Parameter linked hai, delete nahi hua', { id: tid })
    }
  }

  return (
    <div className="animate-fade-in space-y-8 pb-12">
      <PageHeader
        title="QC Parameter Master"
        subtitle="Yahan sirf reusable parameter create honge. Item-wise standard setup ke liye Item QC Standard page use karein."
        icon={<Settings2 size={28} className="text-blue-600" />}
        actions={<button className="btn-primary" onClick={() => openModal()}><Plus size={16} /> Add Parameter</button>}
      />

      <div className="card grid grid-cols-1 items-end gap-4 border-slate-200 bg-white/70 p-5 shadow-xl backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_1fr_auto]">
        <div className="min-w-0">
          <SearchableSelect
            label="Category Filter"
            placeholder="All Categories"
            options={ITEM_TYPE_OPTIONS}
            value={categoryFilter}
            onChange={value => {
              setCategoryFilter(value)
              setItemFilter('')
            }}
          />
        </div>
        <div className="min-w-0">
          <SearchableSelect label="Item Filter" placeholder="All Items" options={itemFilterOptions} value={itemFilter} onChange={setItemFilter} />
        </div>
        <div className="min-w-0">
          <label className="label">Parameter Search</label>
          <input
            className="input-field h-[42px] font-bold uppercase"
            value={parameterSearch}
            onChange={event => setParameterSearch(event.target.value)}
            placeholder="SEARCH PARAMETER, UOM, METHOD..."
          />
        </div>
        <div className="min-w-0">
          <SearchableSelect label="Modality Filter" placeholder="All Modalities" options={MODALITY_OPTIONS} value={typeFilter} onChange={setTypeFilter} />
        </div>
        <div className="min-w-0">
          <SearchableSelect label="Method Filter" placeholder="All Methods" options={methodOptions} value={methodFilter} onChange={setMethodFilter} />
        </div>
        <button onClick={() => { setCategoryFilter(''); setItemFilter(''); setParameterSearch(''); setTypeFilter(''); setMethodFilter('') }} className="btn-secondary h-[42px] w-full px-7 xl:w-auto"><RotateCcw size={16} /> Reset</button>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="border-b border-slate-100 p-5 dark:border-white/5">
            <p className="text-[10px] font-black uppercase tracking-widest text-blue-600">Parameter Library</p>
            <p className="mt-1 text-xs font-bold text-slate-500">50 records per page. Ye parameters item-wise setup me select honge.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left">
              <thead className="table-head">
                <tr>
                  {['Parameter Name', 'Modality / Range', 'UOM', 'Instrument', 'Method', 'Actions'].map(header => (
                    <th key={header} className="table-th uppercase">{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filtered.length === 0 ? (
                  <tr><td colSpan={6}><Empty message="QC parameters add karein" /></td></tr>
                ) : pagination.pageRecords.map(parameter => (
                  <tr key={parameter.id} data-record-id={parameter.id} className="transition-colors hover:bg-slate-50/60 dark:hover:bg-white/5">
                    <td className="px-6 py-4 text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white">{parameter.name}</td>
                    <td className="px-6 py-4 font-mono text-xs font-black text-blue-600">{getRangeDisplay(parameter)}</td>
                    <td className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-500">{parameter.unit || '-'}</td>
                    <td className="px-6 py-4 text-xs font-bold uppercase text-slate-600 dark:text-slate-300">{parameter.instrument || 'Manual Verification'}</td>
                    <td className="px-6 py-4 text-xs font-bold uppercase text-slate-500">{parameter.method || 'Standard Procedure'}</td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => openModal(parameter)} className="rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-blue-600 hover:text-white dark:bg-white/5" title="Edit"><Edit3 size={14} /></button>
                        <button onClick={() => deleteParam(parameter.id)} className="rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-rose-600 hover:text-white dark:bg-white/5" title="Delete"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="qc parameters" />
        </div>
      )}

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editData ? 'Edit QC Parameter' : 'Add QC Parameter'} size="lg">
        <div className="flex h-[70vh] flex-col">
          <div className="custom-scrollbar flex-1 space-y-8 overflow-y-auto pr-4">
            <div className="rounded-3xl border border-blue-500/10 bg-blue-600/5 p-6">
              <p className="mb-4 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-blue-600"><Zap size={14} /> Parameter Detail</p>
              <FormRow cols={2}>
                <div>
                  <label className="label">Parameter Name *</label>
                  <input className="input-field font-black uppercase" value={form.name} onChange={event => setForm(current => ({ ...current, name: event.target.value.toUpperCase() }))} placeholder="E.G. VISUAL COLOR" />
                </div>
                <SearchableSelect label="UOM (Unit of Measure)" placeholder="Select unit..." options={unitOptions} value={form.unit} onChange={value => setForm(current => ({ ...current, unit: value }))} />
              </FormRow>
            </div>

            <div className="space-y-6">
              <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400"><Ruler size={14} /> Standardization Modality</p>
              <FormRow cols={2}>
                <SearchableSelect label="Standardization Modality" options={MODALITY_OPTIONS} value={form.type} onChange={value => setForm(current => ({ ...current, type: value }))} />
                <div className="grid grid-cols-2 gap-4">
                  {(form.type === 'RANGE' || form.type === 'MIN_ONLY' || form.type === 'FIXED') && (
                    <div>
                      <label className="label">{form.type === 'FIXED' ? 'Absolute' : 'Minimum'}</label>
                      <input type="number" className="input-field font-black" value={form.minValue} onChange={event => setForm(current => ({ ...current, minValue: event.target.value }))} />
                    </div>
                  )}
                  {(form.type === 'RANGE' || form.type === 'MAX_ONLY') && (
                    <div>
                      <label className="label">Maximum</label>
                      <input type="number" className="input-field font-black" value={form.maxValue} onChange={event => setForm(current => ({ ...current, maxValue: event.target.value }))} />
                    </div>
                  )}
                </div>
              </FormRow>
            </div>

            <FormRow cols={2}>
              <div>
                <label className="label">Measuring Apparatus</label>
                <input className="input-field font-bold uppercase" value={form.instrument} onChange={event => setForm(current => ({ ...current, instrument: event.target.value.toUpperCase() }))} placeholder="VERNIER, MICROMETER..." />
              </div>
              <div>
                <label className="label">Methodology / Standard</label>
                <input className="input-field font-bold uppercase" value={form.method} onChange={event => setForm(current => ({ ...current, method: event.target.value.toUpperCase() }))} placeholder="ISO-9001, ASTM..." />
              </div>
            </FormRow>

            <div>
              <label className="label">Technical Procedure Notes</label>
              <textarea className="input-field" rows={4} value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} placeholder="Define verification procedure..." />
            </div>
          </div>

          <div className="mt-auto flex shrink-0 justify-end gap-3 border-t pt-8 dark:border-white/5">
            <button className="px-8 text-xs font-black uppercase tracking-widest text-slate-500" onClick={() => setShowModal(false)}>Cancel</button>
            <button className="btn-primary min-w-[180px]" onClick={handleSubmit}>Save Parameter</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
