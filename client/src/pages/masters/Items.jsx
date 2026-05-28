import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Activity,
  Barcode,
  Boxes,
  Database,
  Edit3,
  Image as ImageIcon,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import {
  Badge,
  Empty,
  ExportButton,
  FormRow,
  ExcelFilter,
  Modal,
  PageHeader,
  RecordPagination,
  SearchableSelect,
  Spinner,
  StatCard,
  useRecordPagination,
  RecordSearchFilter,
} from '../../components/ui'
import { exportToCSV } from '../../utils/exportUtils'
import { printBatchLabel } from '../../utils/batchLabelPrint'

const blankForm = {
  itemCode: '',
  itemName: '',
  itemType: 'RAW_MATERIAL',
  unitId: '',
  gstId: '',
  minStockLevel: 0,
  maxStockLevel: 0,
  batchNumberEnabled: true,
  defaultBatchNo: '',
  imageUrl: '',
  description: '',
}

const typeOptions = [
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
  { label: 'Wastage & Scrap', value: 'WASTAGE_SCRAP' },
]

const gstLabel = (gst) => {
  if (!gst) return 'No GST'
  const code = gst.hsnCode || gst.rateName || 'GST'
  const name = gst.hsnName || gst.rateName || ''
  const igst = gst.igstRate ?? gst.rate ?? 0
  return `${code}${name ? ` - ${name}` : ''} (IGST ${igst}%)`
}

const clean = (value) => String(value || '').trim()
const upper = (value) => clean(value).toUpperCase()
const buildUniqueOptions = (records, key) => {
  const map = new Map()
  records.forEach(record => {
    const label = clean(record[key])
    const value = upper(label)
    if (!value || map.has(value)) return
    map.set(value, { label: label.toUpperCase(), value })
  })
  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label))
}

export default function Items() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [items, setItems] = useState([])
  const [units, setUnits] = useState([])
  const [gstRates, setGstRates] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(blankForm)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [codeFilter, setCodeFilter] = useState(null)
  const [nameFilter, setNameFilter] = useState(null)
  const [recordFilterIds, setRecordFilterIds] = useState(null)

  const load = async () => {
    setLoading(true)
    try {
      const [itemRes, unitRes, gstRes] = await Promise.all([
        api.get('/items'),
        api.get('/units'),
        api.get('/gst'),
      ])
      setItems(itemRes.data.data || [])
      setUnits(unitRes.data.data || [])
      setGstRates(gstRes.data.data || [])
    } catch (e) {
      toast.error('Failed to load item master')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const typeCounts = useMemo(() => {
    return items.reduce((acc, item) => {
      acc[item.itemType] = (acc[item.itemType] || 0) + 1
      return acc
    }, {})
  }, [items])

  const filteredItems = useMemo(() => {
    const s = search.toLowerCase()
    return items.filter(item => {
      const matchesSearch = !s ||
        item.itemCode?.toLowerCase().includes(s) ||
        item.itemName?.toLowerCase().includes(s) ||
        item.itemType?.toLowerCase().includes(s)
      const matchesType = typeFilter === 'ALL' || item.itemType === typeFilter
      const matchesCode = codeFilter === null || codeFilter.includes(upper(item.itemCode))
      const matchesName = nameFilter === null || nameFilter.includes(upper(item.itemName))
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(item.id)
      return matchesSearch && matchesType && matchesCode && matchesName && matchesExcel
    })
  }, [items, search, typeFilter, codeFilter, nameFilter, recordFilterIds])
  const itemPagination = useRecordPagination(filteredItems, {
    resetKey: JSON.stringify({ search, typeFilter, codeFilter, nameFilter, recordFilterIds })
  })

  const unitOptions = useMemo(() => units.map(unit => {
    const code = unit.unitCode || unit.code || unit.UnitCode || ''
    const name = unit.unitName || unit.name || unit.UnitName || code || 'Unit'
    return { label: code ? `${name} (${code})` : name, value: unit.id }
  }), [units])

  const itemCodeOptions = useMemo(() => buildUniqueOptions(items, 'itemCode'), [items])
  const itemNameOptions = useMemo(() => buildUniqueOptions(items, 'itemName'), [items])
  const resetFilters = () => {
    setSearch('')
    setTypeFilter('ALL')
    setCodeFilter(null)
    setNameFilter(null)
    setRecordFilterIds(null)
  }

  const openAdd = () => {
    setEditingId(null)
    setForm({ ...blankForm, unitId: units[0]?.id || '' })
    setModal(true)
  }

  const openEdit = (item) => {
    setEditingId(item.id)
    setForm({
      itemCode: item.itemCode || '',
      itemName: item.itemName || '',
      itemType: item.itemType || 'RAW_MATERIAL',
      unitId: item.unitId || '',
      gstId: item.gstId || '',
      minStockLevel: item.minStockLevel || 0,
      maxStockLevel: item.maxStockLevel || 0,
      batchNumberEnabled: item.batchNumberEnabled ?? true,
      defaultBatchNo: item.defaultBatchNo || '',
      imageUrl: item.imageUrl || '',
      description: item.description || '',
    })
    setModal(true)
  }

  useEffect(() => {
    const editId = searchParams.get('edit')
    if (!editId || !items.length) return
    const item = items.find(record => record.id === editId)
    if (!item) return
    openEdit(item)
    setSearchParams({}, { replace: true })
  }, [items, searchParams, setSearchParams])

  const handleImageSelect = (file) => {
    if (!file) return
    if (!file.type?.startsWith('image/')) {
      toast.error('Please upload only item image files')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Item image must be less than 2MB')
      return
    }
    const reader = new FileReader()
    reader.onload = event => setForm(current => ({ ...current, imageUrl: event.target.result }))
    reader.readAsDataURL(file)
  }

  const save = async () => {
    const tid = toast.loading('Saving item data...')
    try {
      if (!form.itemName || !form.itemType || !form.unitId) {
        toast.error('Item name, type, and unit are required', { id: tid })
        return
      }
      const payload = {
        ...form,
        itemCode: form.itemCode || undefined,
        gstId: form.gstId || null,
        minStockLevel: Number(form.minStockLevel || 0),
        maxStockLevel: Number(form.maxStockLevel || 0),
        batchNumberEnabled: Boolean(form.batchNumberEnabled),
        defaultBatchNo: form.defaultBatchNo || null,
        imageUrl: form.imageUrl || null,
      }
      if (editingId) await api.put(`/items/${editingId}`, payload)
      else await api.post('/items', payload)
      toast.success('Item saved successfully', { id: tid })
      setModal(false)
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to save item', { id: tid })
    }
  }

  const remove = async (item) => {
    if (!confirm(`Delete ${item.itemName}?`)) return
    try {
      await api.delete(`/items/${item.id}`)
      toast.success('Item deleted')
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Unable to delete item')
    }
  }

  const handleExport = () => {
    exportToCSV(filteredItems.map(item => ({
      ...item,
      batchNumberLabel: item.batchNumberEnabled ? 'YES' : 'NO'
    })), 'Item_Master_Registry', [
      { label: 'ITEM CODE', key: 'itemCode' },
      { label: 'ITEM NAME', key: 'itemName' },
      { label: 'TYPE', key: 'itemType' },
      { label: 'UNIT', key: 'unit.unitCode' },
      { label: 'GST RATE', key: 'gst.rate' },
      { label: 'MIN STOCK', key: 'minStockLevel' },
      { label: 'MAX STOCK', key: 'maxStockLevel' },
      { label: 'BATCH NUMBER', key: 'batchNumberLabel' },
      { label: 'DEFAULT BATCH NO', key: 'defaultBatchNo' },
    ])
    toast.success('Items exported successfully')
  }

  const handlePrintBatchLabel = (item) => {
    if (!item.batchNumberEnabled) {
      toast.error('Batch type Yes hone par hi label print hoga')
      return
    }
    if (!printBatchLabel(item)) toast.error('Print window open nahi ho paayi')
  }

  return (
    <div className="record-page-shell pb-20">
      <PageHeader
        title="Item Master"
        subtitle="Repository for item codes, specifications, and stock thresholds."
        icon={<Database size={24} className="text-blue-600" />}
        actions={
          <>
            <ExportButton onClick={handleExport} />
            <button className="btn-primary" onClick={openAdd}>
              <Plus size={16} /> Add Item
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard label="Total Items" value={items.length} icon={<Boxes size={20} />} color="blue" />
        <StatCard label="Active Items" value={items.length} icon={<ShieldCheck size={20} />} color="emerald" />
        <StatCard label="Item Types" value={Object.keys(typeCounts).length} icon={<Tag size={20} />} color="amber" />
        <StatCard label="Stock Alerts" value={items.filter(i => Number(i.minStockLevel) > 0).length} icon={<Activity size={20} />} color="rose" />
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-2 xl:grid-cols-6">
          <div className="xl:col-span-2">
            <RecordSearchFilter
              label="Item Search"
              records={items}
              getLabel={item => `${item.itemCode || ''} - ${item.itemName || 'Item'} - ${item.itemType || ''}`}
              value={recordFilterIds}
              onChange={setRecordFilterIds}
              placeholder="All Items"
            />
          </div>
          <ExcelFilter
            label="Item Type"
            placeholder="All Types"
            options={typeOptions}
            value={typeFilter === 'ALL' ? '' : typeFilter}
            onChange={value => setTypeFilter(value || 'ALL')}
            multiple={false}
          />
          <ExcelFilter
            label="Item Code"
            placeholder="All Item Codes"
            options={itemCodeOptions}
            value={codeFilter}
            onChange={setCodeFilter}
          />
          <ExcelFilter
            label="Item Name"
            placeholder="All Item Names"
            options={itemNameOptions}
            value={nameFilter}
            onChange={setNameFilter}
          />
          <button onClick={resetFilters} className="btn-secondary h-[42px] px-4">
            <RotateCcw size={16} />
          </button>
        </div>
      </div>

      {loading ? <Spinner size="lg" /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[980px]">
              <thead className="table-head">
                <tr>
                  {['Item Registry', 'Type', 'Unit / Stock', 'GST', 'Batch No.', 'Actions'].map(h => (
                    <th key={h} className={`table-th ${h === 'Actions' ? 'sticky right-0 z-30 min-w-[124px] text-right' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filteredItems.length === 0 ? (
                  <tr><td colSpan={6}><Empty message="No items found" /></td></tr>
                ) : itemPagination.pageRecords.map(item => (
                      <tr key={item.id} data-record-id={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 text-slate-400 dark:border-white/10 dark:bg-white/5">
                          {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-full w-full object-cover" /> : <ImageIcon size={17} />}
                        </div>
                        <div className="flex min-w-0 flex-col">
                          <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">{item.itemCode}</span>
                          <span className="text-xs font-bold text-gray-900 dark:text-white uppercase">{item.itemName}</span>
                          <span className="mt-1 max-w-[260px] truncate text-[10px] font-medium text-gray-400">{item.description || 'No description'}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-3 py-1 bg-gray-100 dark:bg-gray-700 text-[10px] font-bold text-gray-600 dark:text-gray-400 uppercase rounded-full tracking-wide">
                        {item.itemType?.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200">{item.unit?.unitCode}</span>
                        <span className="text-[10px] text-rose-500 font-bold mt-1">MIN: {item.minStockLevel} / MAX: {item.maxStockLevel || 0}</span>
                      </div>
                    </td>
                    <td className="max-w-[260px] px-6 py-4 text-[10px] font-bold uppercase leading-snug text-gray-500 dark:text-gray-400">
                      {gstLabel(item.gst)}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wider ${item.batchNumberEnabled ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-200' : 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400'}`}>
                        <Barcode size={12} /> {item.batchNumberEnabled ? 'Yes' : 'No'}
                      </span>
                      {item.defaultBatchNo && <p className="mt-1 text-[10px] font-black uppercase text-slate-400">{item.defaultBatchNo}</p>}
                    </td>
                    <td className="sticky right-0 z-10 bg-white/95 px-6 py-4 text-right shadow-[-18px_0_30px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95">
                      <div className="flex justify-end gap-2">
                        {item.batchNumberEnabled && (
                          <button onClick={() => handlePrintBatchLabel(item)} className="btn-secondary !h-9 !w-9 !p-0" title="Print Batch Label" aria-label={`Print batch label for ${item.itemName || 'item'}`}><Printer size={14} /></button>
                        )}
                        <button onClick={() => openEdit(item)} className="btn-secondary !h-9 !w-9 !p-0" title="Edit Item" aria-label={`Edit ${item.itemName || 'item'}`}><Edit3 size={14} /></button>
                        <button onClick={() => remove(item)} className="btn-danger-icon" title="Delete Item" aria-label={`Delete ${item.itemName || 'item'}`}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={itemPagination.page}
            totalRecords={itemPagination.totalRecords}
            pageSize={itemPagination.pageSize}
            onPageChange={itemPagination.setPage}
            label="items"
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editingId ? 'Edit Item' : 'New Item Registration'} size="lg">
        <div className="space-y-6 py-4">
          <div className="p-6 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700">
            <FormRow cols={2}>
              <div>
                <label className="label">Item Code</label>
                <input className="input-field uppercase tracking-wider" value={form.itemCode} onChange={e => setForm({ ...form, itemCode: e.target.value.toUpperCase() })} placeholder="Auto for most item types" />
              </div>
              <SearchableSelect
                label="GST Rate"
                options={[{ label: 'No GST', value: '' }, ...gstRates.map(g => ({ label: gstLabel(g), value: g.id }))]}
                value={form.gstId}
                onChange={v => setForm({ ...form, gstId: v })}
              />
            </FormRow>
            <div className="mt-4">
              <label className="label">Item Name *</label>
              <input className="input-field uppercase" value={form.itemName} onChange={e => setForm({ ...form, itemName: e.target.value.toUpperCase() })} />
            </div>
          </div>

          <FormRow cols={2}>
            <SearchableSelect label="Type *" options={typeOptions} value={form.itemType} onChange={v => setForm({ ...form, itemType: v })} />
            <SearchableSelect
              label="Unit *"
              options={unitOptions}
              value={form.unitId}
              onChange={v => setForm({ ...form, unitId: v })}
            />
          </FormRow>

          <FormRow cols={2}>
            <div>
              <label className="label">Minimum Stock Level</label>
              <input type="number" className="input-field" value={form.minStockLevel} onChange={e => setForm({ ...form, minStockLevel: e.target.value })} />
            </div>
            <div>
              <label className="label">Maximum Stock Level</label>
              <input type="number" className="input-field" value={form.maxStockLevel} onChange={e => setForm({ ...form, maxStockLevel: e.target.value })} />
            </div>
          </FormRow>

          <FormRow cols={2}>
            <div>
              <label className="label">Batch Number Required</label>
              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1 dark:border-white/10 dark:bg-white/5">
                {[
                  { label: 'Yes', value: true },
                  { label: 'No', value: false },
                ].map(option => (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => setForm({ ...form, batchNumberEnabled: option.value })}
                    className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl text-xs font-black uppercase tracking-widest transition ${
                      form.batchNumberEnabled === option.value
                        ? 'bg-blue-600 text-white shadow-[0_10px_25px_rgba(37,99,235,0.25)]'
                        : 'text-slate-500 hover:bg-white dark:text-slate-400 dark:hover:bg-white/10'
                    }`}
                  >
                    <Barcode size={14} /> {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="label">Default Batch No.</label>
              <input className="input-field font-black uppercase" value={form.defaultBatchNo} onChange={e => setForm({ ...form, defaultBatchNo: e.target.value.toUpperCase() })} placeholder="Optional default batch no." />
            </div>
          </FormRow>

          <div className="rounded-3xl border border-slate-200 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <label className="label">Item Image</label>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Upload JPG, PNG or WEBP up to 2MB.</p>
              </div>
              {form.imageUrl && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, imageUrl: '' })}
                  className="inline-flex h-9 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 text-[10px] font-black uppercase tracking-widest text-rose-600 transition hover:bg-rose-600 hover:text-white dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-200"
                >
                  <X size={13} /> Remove
                </button>
              )}
            </div>
            <label className="flex min-h-[150px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-3xl border border-dashed border-slate-300 bg-white text-center transition hover:border-blue-400 hover:bg-blue-50/60 dark:border-white/10 dark:bg-[#0b1018] dark:hover:border-cyan-300/40 dark:hover:bg-cyan-400/5">
              {form.imageUrl ? (
                <img src={form.imageUrl} alt="Item preview" className="h-40 w-full object-contain p-3" />
              ) : (
                <span className="flex flex-col items-center gap-3 p-6">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-200 bg-blue-50 text-blue-600 dark:border-cyan-300/20 dark:bg-cyan-300/10 dark:text-cyan-200">
                    <Upload size={20} />
                  </span>
                  <span className="text-xs font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">Upload Item Image</span>
                </span>
              )}
              <input type="file" accept="image/*" className="hidden" onChange={event => handleImageSelect(event.target.files?.[0])} />
            </label>
          </div>

          <div>
            <label className="label">Description / Specifications</label>
            <textarea className="input-field" rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Technical details, material composition..." />
          </div>

          <div className="flex justify-end gap-3 pt-6 border-t dark:border-gray-700">
            <button className="px-6 py-2 text-sm font-bold text-gray-500 hover:text-gray-700 transition-colors" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-primary" onClick={save}>{editingId ? 'Update Item' : 'Register Item'}</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
