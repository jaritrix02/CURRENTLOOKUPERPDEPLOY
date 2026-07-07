import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { useSearchParams } from 'react-router-dom'
import {
  Barcode,
  Boxes,
  Cpu,
  Factory,
  Gauge,
  Image as ImageIcon,
  Package,
  PackageCheck,
  PackagePlus,
  Percent,
  Plus,
  Pencil,
  Printer,
  RotateCcw,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  Wrench,
  X,
  ChevronDown
} from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import {
  Badge,
  Empty,
  ExcelFilter,
  ExportButton,
  FormRow,
  Modal,
  PageHeader,
  RecordPagination,
  SearchableSelect,
  SortableHeader,
  Spinner,
  StatCard,
  useRecordPagination,
  useTableSort
} from '../../components/ui'
import { exportToCSV } from '../../utils/exportUtils'
import ExcelColumnFilter from '../../components/ExcelColumnFilter'

const OTHER_ITEM_TYPES = [
  { key: 'CONSUMABLE', label: 'Consumable Items', icon: Wrench, tone: 'cyan', codePrefix: 'CO' },
  { key: 'FIXED_ASSET', label: 'Fixed Assets', icon: Factory, tone: 'blue', codePrefix: 'FA' },
  { key: 'TOOLS_FIXTURES', label: 'Tools & Fixtures', icon: Wrench, tone: 'amber', codePrefix: 'TF' },
  { key: 'MEASUREMENT_INSTRUMENT', label: 'Measurement Instruments', icon: Gauge, tone: 'cyan', codePrefix: 'MI' },
  { key: 'SERVICE_ITEM', label: 'Service Items', icon: ShieldCheck, tone: 'violet', codePrefix: 'SV' },
  { key: 'PACKING_MATERIAL', label: 'Packing Material', icon: PackagePlus, tone: 'emerald', codePrefix: 'PM' },
  { key: 'REPAIR_MAINTENANCE', label: 'Repair & Maintenance', icon: Wrench, tone: 'rose', codePrefix: 'RMN' },
  { key: 'CNC_TOOLING', label: 'CNC Tooling', icon: Cpu, tone: 'blue', codePrefix: 'CNC' },
  { key: 'VMC_TOOLING', label: 'VMC Tooling', icon: Cpu, tone: 'cyan', codePrefix: 'VMC' },
  { key: 'TOOLING', label: 'Tooling Master', icon: Tag, tone: 'amber', codePrefix: 'TL' },
  { key: 'WASTAGE_SCRAP', label: 'Wastage & Scrap', icon: RotateCcw, tone: 'rose', codePrefix: 'WS' }
]

const ITEM_CATEGORY_CONFIGS = {
  CONSUMABLE: {
    type: 'CONSUMABLE',
    title: 'Consumable Items',
    addLabel: 'Add Consumable',
    noun: 'Consumable Item',
    codeHint: 'Auto: CO-001',
    subtitle: 'Consumables used across plant, maintenance, and operations.',
    icon: Wrench,
    tone: 'cyan'
  },
  FIXED_ASSET: {
    type: 'FIXED_ASSET',
    title: 'Fixed Assets',
    addLabel: 'Add Fixed Asset',
    noun: 'Fixed Asset',
    codeHint: 'Auto: FA-001',
    subtitle: 'Capital assets, equipment, and long-life inventory records.',
    icon: Factory,
    tone: 'blue'
  },
  TOOLS_FIXTURES: {
    type: 'TOOLS_FIXTURES',
    title: 'Tools & Fixtures',
    addLabel: 'Add Tool Fixture',
    noun: 'Tool / Fixture',
    codeHint: 'Auto: TF-001',
    subtitle: 'Reusable production tools, fixtures, and holding aids.',
    icon: Wrench,
    tone: 'amber'
  },
  MEASUREMENT_INSTRUMENT: {
    type: 'MEASUREMENT_INSTRUMENT',
    title: 'Measurement Instruments',
    addLabel: 'Add Instrument',
    noun: 'Measurement Instrument',
    codeHint: 'Auto: MI-001',
    subtitle: 'Gauges, meters, verniers, and calibration instruments.',
    icon: Gauge,
    tone: 'cyan'
  },
  SERVICE_ITEM: {
    type: 'SERVICE_ITEM',
    title: 'Service Items',
    addLabel: 'Add Service Item',
    noun: 'Service Item',
    codeHint: 'Auto: SV-001',
    subtitle: 'Service purchases and non-stock operational services.',
    icon: ShieldCheck,
    tone: 'violet'
  },
  PACKING_MATERIAL: {
    type: 'PACKING_MATERIAL',
    title: 'Packing Material',
    addLabel: 'Add Packing Material',
    noun: 'Packing Material',
    codeHint: 'Auto: PM-001',
    subtitle: 'Cartons, labels, bags, wrappers, and dispatch packaging.',
    icon: PackagePlus,
    tone: 'emerald'
  },
  REPAIR_MAINTENANCE: {
    type: 'REPAIR_MAINTENANCE',
    title: 'Repair & Maintenance',
    addLabel: 'Add R&M Item',
    noun: 'Repair & Maintenance Item',
    codeHint: 'Auto: RMN-001',
    subtitle: 'Maintenance spares, repair materials, and service consumables.',
    icon: Wrench,
    tone: 'rose'
  },
  CNC_TOOLING: {
    type: 'CNC_TOOLING',
    title: 'CNC Tooling',
    addLabel: 'Add CNC Tooling',
    noun: 'CNC Tooling',
    codeHint: 'Auto: CNC-001',
    subtitle: 'CNC tool holders, inserts, cutters, and machining tooling.',
    icon: Cpu,
    tone: 'blue'
  },
  VMC_TOOLING: {
    type: 'VMC_TOOLING',
    title: 'VMC Tooling',
    addLabel: 'Add VMC Tooling',
    noun: 'VMC Tooling',
    codeHint: 'Auto: VMC-001',
    subtitle: 'VMC tooling, milling cutters, and machining accessories.',
    icon: Cpu,
    tone: 'cyan'
  },
  TOOLING: {
    type: 'TOOLING',
    title: 'Tooling Master',
    addLabel: 'Add Tooling',
    noun: 'Tooling Item',
    codeHint: 'Auto: TL-001',
    subtitle: 'General tooling master for production and maintenance use.',
    icon: Tag,
    tone: 'amber'
  },
  WASTAGE_SCRAP: {
    type: 'WASTAGE_SCRAP',
    title: 'Wastage & Scrap',
    addLabel: 'Add Scrap Item',
    noun: 'Wastage / Scrap Item',
    codeHint: 'Auto: WS-001',
    subtitle: 'Scrap, wastage, rejection, and recoverable residue records.',
    icon: RotateCcw,
    tone: 'rose'
  }
}

const blankForm = (type, defaultGstId = '') => ({
  itemCode: '',
  itemName: '',
  itemType: type,
  unitId: '',
  gstId: defaultGstId,
  minStockLevel: 0,
  maxStockLevel: 0,
  batchNumberEnabled: true,
  defaultBatchNo: '',
  imageUrl: '',
  description: ''
})

const formatNumber = (value) => Number(value || 0).toLocaleString('en-IN')
const normalizeType = (value) => String(value || '').replace(/_/g, ' ')
const clean = (value) => String(value || '').trim()
const upper = (value) => clean(value).toUpperCase()
const buildUniqueOptions = (records, key) => {
  const map = new Map()
  records.forEach(record => {
    const label = clean(record[key])
    const value = upper(label)
    if (!value || map.has(value)) return
    map.set(value, { label: value, value })
  })
  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label))
}

const gstLabel = (gst) => {
  if (!gst) return 'No GST'
  const code = gst.hsnCode || gst.rateName || 'GST'
  const name = gst.hsnName || gst.rateName || ''
  const igst = gst.igstRate ?? gst.rate ?? 0
  return `${code}${name ? ` - ${name}` : ''} / IGST ${igst}%`
}

export default function OtherItemsMaster() {
  const [searchParams] = useSearchParams()
  const initialType = searchParams.get('type')?.toUpperCase() || 'ALL'
  const validType = initialType === 'ALL' || ITEM_CATEGORY_CONFIGS[initialType] ? initialType : 'CONSUMABLE'
  
  const [selectedType, setSelectedType] = useState(validType)
  const { user } = useSelector(state => state.auth)
  const isAdmin = user?.role === 'ADMIN'

  const [items, setItems] = useState([])
  const [units, setUnits] = useState([])
  const [gstRates, setGstRates] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(blankForm(selectedType))
  const [typeFilter, setTypeFilter] = useState([])
  const [codeFilter, setCodeFilter] = useState(null)
  const [nameFilter, setNameFilter] = useState(null)
  const [gstFilterIds, setGstFilterIds] = useState(null)
  const [allItemCodes, setAllItemCodes] = useState(new Set())

  const config = ITEM_CATEGORY_CONFIGS[selectedType] || {
    type: 'ALL',
    title: 'All Other Items',
    addLabel: 'Add Item',
    noun: 'Item',
    codeHint: 'Auto',
    subtitle: 'All other item categories combined.',
    icon: Package,
    tone: 'blue'
  }
  const Icon = config.icon || Package

  const defaultGstId = useMemo(() => {
    return ''
  }, [])

  const existingCodes = useMemo(() => {
    if (!editingId) return allItemCodes
    const s = new Set(allItemCodes)
    const current = items.find(i => i.id === editingId)
    if (current) s.delete(current.itemCode?.toUpperCase())
    return s
  }, [allItemCodes, editingId, items])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [itemRes, unitRes, gstRes, allRes] = await Promise.all([
        api.get('/items', { params: { type: OTHER_ITEM_TYPES.map(t => t.key).join(',') } }),
        api.get('/units'),
        api.get('/gst'),
        api.get('/items')
      ])
      setItems(itemRes.data?.data || [])
      setUnits(unitRes.data?.data || [])
      setGstRates(gstRes.data?.data || [])
      const allItems = allRes.data?.data || []
      setAllItemCodes(new Set(allItems.map(i => i.itemCode?.toUpperCase()).filter(Boolean)))
    } catch (error) {
      toast.error(error.response?.data?.message || `Failed to load ${config.title}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Listen for PageHeader Refresh → clear filters + reload
  useEffect(() => {
    const handler = (e) => {
      if (e.detail?.action !== 'refresh') return
      setTypeFilter([])
      setCodeFilter(null)
      setNameFilter(null)
      setGstFilterIds(null)
      load()
    }
    window.addEventListener('nexuserp:mutation', handler)
    return () => window.removeEventListener('nexuserp:mutation', handler)
  }, [load])

  // Reset filters when type changes
  useEffect(() => {
    setTypeFilter([])
    setCodeFilter(null)
    setNameFilter(null)
    setGstFilterIds(null)
    setForm(blankForm(selectedType, defaultGstId))
    setEditingId(null)
    setModal(false)
    load()
  }, [selectedType, defaultGstId, load])

  const setField = (key, value) => setForm(current => ({ ...current, [key]: value }))

  const openAdd = () => {
    if (selectedType === 'ALL') {
      toast.error('Please select a specific category first')
      return
    }
    setEditingId(null)
    setForm(blankForm(config.type, defaultGstId))
    setModal(true)
  }

  const openEdit = (item) => {
    setEditingId(item.id)
    setForm({
      itemCode: item.itemCode || '',
      itemName: item.itemName || '',
      itemType: item.itemType || config.type,
      unitId: item.unitId || '',
      gstId: item.gstId || defaultGstId,
      minStockLevel: item.minStockLevel || 0,
      maxStockLevel: item.maxStockLevel || 0,
      batchNumberEnabled: item.batchNumberEnabled ?? true,
      defaultBatchNo: item.defaultBatchNo || '',
      imageUrl: item.imageUrl || '',
      description: item.description || ''
    })
    setModal(true)
  }

  const handleImageSelect = (file) => {
    if (!file) return
    if (!file.type?.startsWith('image/')) {
      toast.error('Only image upload karein')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image 2MB se chhoti honi chahiye')
      return
    }
    const reader = new FileReader()
    reader.onload = event => setField('imageUrl', event.target.result)
    reader.readAsDataURL(file)
  }

  const save = async () => {
    if (!form.itemName || !form.unitId) {
      toast.error(`${config.noun} name aur unit required hai`)
      return
    }
    const minStock = Number(form.minStockLevel || 0)
    const maxStock = Number(form.maxStockLevel || 0)
    if (maxStock > 0 && minStock > maxStock) {
      toast.error('Minimum Stock, Maximum Stock se zyada nahi ho sakta')
      return
    }
    const tid = toast.loading(editingId ? 'Updating item...' : 'Saving item...')
    try {
      const payload = {
        ...form,
        itemType: form.itemType,
        itemCode: form.itemCode || undefined,
        gstId: form.gstId && form.gstId !== 'NO_GST' ? form.gstId : null,
        minStockLevel: minStock,
        maxStockLevel: maxStock,
        batchNumberEnabled: Boolean(form.batchNumberEnabled),
        defaultBatchNo: form.defaultBatchNo || null,
        imageUrl: form.imageUrl || null
      }
      if (editingId) await api.put(`/items/${editingId}`, payload)
      else await api.post('/items', payload)
      toast.success(`${config.noun} saved`, { id: tid })
      setModal(false)
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Item save nahi ho paaya', { id: tid })
    }
  }

  const remove = async (item) => {
    if (!isAdmin) {
      toast.error('Only ADMIN can delete items')
      return
    }
    if (!confirm(`Delete ${item.itemName}?`)) return
    try {
      await api.delete(`/items/${item.id}`)
      toast.success('Item deleted')
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Item linked hai, delete nahi ho paaya')
    }
  }

  const filteredItems = useMemo(() => items.filter(item => {
    const matchesType = !typeFilter.length || typeFilter.includes(item.itemType)
    const matchesCode = codeFilter === null || codeFilter.some(cf => upper(cf) === upper(item.itemCode))
    const matchesName = nameFilter === null || nameFilter.some(nf => upper(nf) === upper(item.itemName))
    const matchesGst = gstFilterIds === null || gstFilterIds.includes(item.gstId || 'NO_GST')
    return matchesType && matchesCode && matchesName && matchesGst
  }), [items, typeFilter, codeFilter, nameFilter, gstFilterIds])
  
  // Excel-style cascade: exclude own filter when computing options for each field
  const filterDataSources = useMemo(() => ({
    itemCode: items.filter(item => {
      const matchesType = !typeFilter.length || typeFilter.includes(item.itemType)
      const matchesName = nameFilter === null || nameFilter.some(nf => upper(nf) === upper(item.itemName))
      const matchesGst = gstFilterIds === null || gstFilterIds.includes(item.gstId || 'NO_GST')
      return matchesType && matchesName && matchesGst
    }),
    itemName: items.filter(item => {
      const matchesType = !typeFilter.length || typeFilter.includes(item.itemType)
      const matchesCode = codeFilter === null || codeFilter.some(cf => upper(cf) === upper(item.itemCode))
      const matchesGst = gstFilterIds === null || gstFilterIds.includes(item.gstId || 'NO_GST')
      return matchesType && matchesCode && matchesGst
    }),
  }), [items, typeFilter, codeFilter, nameFilter, gstFilterIds])

  const { sortedRecords, sortConfig, requestSort } = useTableSort(filteredItems, { key: 'itemCode', direction: 'asc' })
  const pagination = useRecordPagination(sortedRecords, {
    resetKey: JSON.stringify({ typeFilter, codeFilter, nameFilter, gstFilterIds, type: config.type })
  })

  const itemNameOptions = useMemo(() => buildUniqueOptions(items, 'itemName'), [items])
  const itemCodeOptions = useMemo(() => buildUniqueOptions(filteredItems, 'itemCode'), [filteredItems])

  const gstFilterOptions = useMemo(() => {
    const map = new Map([['NO_GST', { label: 'No GST', value: 'NO_GST' }]])
    filteredItems.forEach(item => {
      if (item.gstId && item.gst) map.set(item.gstId, { label: gstLabel(item.gst), value: item.gstId })
    })
    return Array.from(map.values())
  }, [filteredItems])

  const unitOptions = useMemo(() => units.map(unit => {
    const code = unit.unitCode || unit.code || unit.UnitCode || ''
    const name = unit.unitName || unit.name || unit.UnitName || code || 'Unit'
    return {
      label: code ? `${name} (${code})` : name,
      value: unit.id
    }
  }), [units])

  const exportRecords = () => {
    exportToCSV(filteredItems.map(item => ({
      ...item,
      gstLabel: gstLabel(item.gst),
      batchLabel: item.batchNumberEnabled ? 'YES' : 'NO'
    })), `${config.title.replace(/\s+/g, '_')}`, [
      { label: 'Item Code', key: 'itemCode' },
      { label: 'Item Name', key: 'itemName' },
      { label: 'Item Type', key: 'itemType' },
      { label: 'Unit', key: 'unit.unitCode' },
      { label: 'GST / HSN', key: 'gstLabel' },
      { label: 'Batch Enabled', key: 'batchLabel' },
      { label: 'Default Batch No', key: 'defaultBatchNo' },
      { label: 'Minimum Stock', key: 'minStockLevel' },
      { label: 'Maximum Stock', key: 'maxStockLevel' },
      { label: 'Description', key: 'description' }
    ])
    toast.success(`${config.title} exported`)
  }

  const toneColors = {
    cyan: 'text-cyan-600 dark:text-cyan-300',
    emerald: 'text-emerald-600 dark:text-emerald-300',
    amber: 'text-amber-600 dark:text-amber-300',
    blue: 'text-blue-600 dark:text-blue-300',
    violet: 'text-violet-600 dark:text-violet-300',
    rose: 'text-rose-600 dark:text-rose-300'
  }

  const toneBgColors = {
    cyan: 'bg-cyan-50 dark:bg-cyan-500/10',
    emerald: 'bg-emerald-50 dark:bg-emerald-500/10',
    amber: 'bg-amber-50 dark:bg-amber-500/10',
    blue: 'bg-blue-50 dark:bg-blue-500/10',
    violet: 'bg-violet-50 dark:bg-violet-500/10',
    rose: 'bg-rose-50 dark:bg-rose-500/10'
  }

  return (
    <div className="record-page-shell pb-20">
      <PageHeader
        title="Other Items Master"
        subtitle="Manage all other item categories from a single page. Select a category from the dropdown."
        icon={<Package size={24} className="text-orange-600 dark:text-orange-300" />}
        actions={(
          <>
            <ExportButton onClick={exportRecords} />
            <div className="flex items-center gap-2 ml-4">
              <div className="relative w-[220px]">
                <SearchableSelect
                  options={[
                    { label: 'All Items', value: 'ALL' },
                    ...OTHER_ITEM_TYPES.map(t => ({ label: t.label, value: t.key }))
                  ]}
                  value={selectedType}
                  onChange={setSelectedType}
                  placeholder="Select item category"
                  className="w-full"
                />
              </div>
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white/90 shadow-sm dark:border-white/10 dark:bg-white/5">
                <Icon className={`h-4 w-4 ${toneColors[config.tone] || 'text-cyan-600'}`} />
              </div>
            </div>
            <button type="button" className="btn-primary" onClick={openAdd}>
              <Plus size={16} /> {config.addLabel}
            </button>
          </>
        )}
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5 mb-4">
        <StatCard label="Total Records" value={items.length} icon={<Boxes size={20} />} color="blue" />
        <StatCard label="Filtered" value={filteredItems.length} icon={<ShieldCheck size={20} />} color="emerald" />
        <StatCard label="GST Mapped" value={items.filter(item => item.gstId).length} icon={<Percent size={20} />} color="purple" />
        <StatCard label="Batch Enabled" value={items.filter(item => item.batchNumberEnabled).length} icon={<Barcode size={20} />} color="amber" />
        <StatCard label="Stock Limits Set" value={items.filter(item => Number(item.maxStockLevel) > 0 || Number(item.minStockLevel) > 0).length} icon={<ShieldCheck size={20} />} color="rose" />
      </section>

      {loading ? <Spinner size="lg" /> : (
        <section className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1220px] text-left excel-table" data-print-ids={filteredItems.map(i => i.id).join(',')}>
              <thead className="table-head">
                <tr>
                  {[
                    ['Item Code', 'itemCode'],
                    ['Item Name', 'itemName'],
                    ['Description', 'description'],
                    ['Unit', 'unit.unitCode'],
                    ['GST / HSN', 'gst.hsnCode'],
                    ['Min Stock', 'minStockLevel'],
                    ['Max Stock', 'maxStockLevel'],
                    ['Batch', 'batchNumberEnabled'],
                    ['Status', 'status'],
                    ['Actions']
                  ].map(([header, field]) => (
                    <th key={header} className="table-th">
                      <div className="flex items-center gap-2">
                        {field && field !== 'status' && (
                          <>
                            <SortableHeader label={header} sortKey={field} sortConfig={sortConfig} onSort={requestSort} />
                            <ExcelColumnFilter
                              field={field}
                              label={header}
                              data={field === 'itemCode' || field === 'itemName' ? (filterDataSources[field] || items) : filteredItems}
                              value={
                                field === 'itemCode' ? codeFilter :
                                field === 'itemName' ? nameFilter :
                                null
                              }
                              onChange={(f) => {
                                if (field === 'itemCode') setCodeFilter(f.values || null)
                                else if (field === 'itemName') setNameFilter(f.values || null)
                              }}
                              onSort={(col, dir) => requestSort(col === 'itemCode' ? 'itemCode' : col === 'itemName' ? 'itemName' : col)}
                              currentSort={sortConfig?.direction}
                            />
                          </>
                        )}
                        {(!field || field === 'status') && <span className="text-[10px] font-bold uppercase">{header}</span>}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 bg-white dark:divide-white/5 dark:bg-[#141922]">
                {!pagination.pageRecords.length ? (
                  <tr><td colSpan={10}><Empty message={`No ${config.noun.toLowerCase()} records found`} /></td></tr>
                ) : pagination.pageRecords.map(item => (
                  <tr key={item.id} data-record-id={item.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                    <td className="px-4 py-3">
                      <p className="text-xs font-black uppercase tracking-wider text-blue-600 dark:text-cyan-300">{item.itemCode}</p>
                      <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{normalizeType(item.itemType)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-black uppercase text-slate-950 dark:text-white">{item.itemName}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="max-w-[200px] truncate text-[10px] font-semibold text-slate-500">{item.description || ''}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">{item.unit?.unitCode || '-'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-black uppercase text-slate-950 dark:text-white">{item.gst?.hsnCode || item.gst?.rateName || '-'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-black text-slate-950 dark:text-white">{formatNumber(item.minStockLevel)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-black text-slate-950 dark:text-white">{formatNumber(item.maxStockLevel)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${item.batchNumberEnabled ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-200' : 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400'}`}>
                        {item.batchNumberEnabled ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="px-4 py-3"><Badge status="ACTIVE" /></td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => openEdit(item)} className="btn-secondary px-2 py-1.5" title="Edit item">
                          <Pencil size={13} />
                        </button>
                        {isAdmin && (
                          <button type="button" onClick={() => remove(item)} className="btn-danger-icon" title="Delete item">
                            <Trash2 size={13} />
                          </button>
                        )}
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
            label={`${config.noun.toLowerCase()} records`}
          />
        </section>
      )}

      {/* Add/Edit Modal */}
      <Modal open={modal} onClose={() => { setModal(false); setEditingId(null); setForm(blankForm(config.type, defaultGstId)) }} title={editingId ? `Edit ${config.noun}` : `Register ${config.noun}`} size="xl">
        <div className="space-y-6 py-2">
          <div className="rounded-3xl border border-slate-200 bg-slate-50/80 p-5 dark:border-white/10 dark:bg-white/[0.03]">
            <FormRow cols={2}>
              <div>
                <label className="label">{config.noun} Name *</label>
                <input className="input-field font-black uppercase" value={form.itemName} onChange={event => setField('itemName', event.target.value.toUpperCase())} placeholder={`Enter ${config.noun.toLowerCase()} name`} />
              </div>
              <div>
                <label className="label">Item Code</label>
                <input className={`input-field font-black uppercase tracking-wider ${form.itemCode && existingCodes.has(form.itemCode) ? 'border-red-400 dark:border-red-500' : ''}`} value={form.itemCode} onChange={event => setField('itemCode', event.target.value.toUpperCase())} placeholder={config.codeHint} />
                {form.itemCode && existingCodes.has(form.itemCode) && (
                  <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-red-500">⚠ This item code already exists!</p>
                )}
              </div>
            </FormRow>
            <div className="mt-4">
              <label className="label">Description / Specification</label>
              <textarea className="input-field min-h-[80px]" value={form.description} onChange={event => setField('description', event.target.value)} placeholder="Technical details, specification, usage, grade..." />
            </div>
          </div>

          <FormRow cols={2}>
            <SearchableSelect
              label="Unit *"
              options={unitOptions}
              value={form.unitId}
              onChange={value => setField('unitId', value)}
              placeholder="Select unit..."
            />
            <SearchableSelect
              label="Default GST / HSN"
              options={[{ label: 'No GST', value: 'NO_GST' }, ...gstRates.map(gst => ({ label: gstLabel(gst), value: gst.id }))]}
              value={form.gstId}
              onChange={value => setField('gstId', value)}
              placeholder="Select GST / HSN..."
            />
          </FormRow>

          <FormRow cols={2}>
            <div>
              <label className="label">Minimum Stock</label>
              <input type="number" min="0" className="input-field font-black" value={form.minStockLevel} onChange={event => setField('minStockLevel', event.target.value)} />
            </div>
            <div>
              <label className="label">Maximum Stock</label>
              <input type="number" min="0" className="input-field font-black" value={form.maxStockLevel} onChange={event => setField('maxStockLevel', event.target.value)} />
            </div>
          </FormRow>

          <div className="rounded-3xl border border-slate-200 bg-slate-50/80 p-5 dark:border-white/10 dark:bg-white/[0.03]">
            <label className="label">Batch Number Required</label>
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-[#0b1018]">
              {[{ label: 'Yes', value: true }, { label: 'No', value: false }].map(option => (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => setField('batchNumberEnabled', option.value)}
                  className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl text-xs font-black uppercase tracking-widest transition ${form.batchNumberEnabled === option.value ? 'bg-blue-600 text-white shadow-[0_10px_25px_rgba(37,99,235,0.25)]' : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10'}`}
                >
                  <Barcode size={14} /> {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <label className="label">Item Image</label>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">JPG, PNG or WEBP up to 2MB.</p>
              </div>
              {form.imageUrl && (
                <button type="button" onClick={() => setField('imageUrl', '')} className="inline-flex h-9 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 text-[10px] font-black uppercase tracking-widest text-rose-600 transition hover:bg-rose-600 hover:text-white dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-200">
                  <X size={13} /> Remove
                </button>
              )}
            </div>
            <label className="flex min-h-[80px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-3xl border border-dashed border-slate-300 bg-white text-center transition hover:border-blue-400 hover:bg-blue-50/60 dark:border-white/10 dark:bg-[#0b1018] dark:hover:border-cyan-300/40 dark:hover:bg-cyan-400/5">
              {form.imageUrl ? (
                <img src={form.imageUrl} alt="Item preview" className="h-20 w-full object-contain p-3" />
              ) : (
                <span className="flex flex-col items-center gap-2 p-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-2xl border border-blue-200 bg-blue-50 text-blue-600 dark:border-cyan-300/20 dark:bg-cyan-300/10 dark:text-cyan-200">
                    <Upload size={16} />
                  </span>
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">Upload Item Image</span>
                </span>
              )}
              <input type="file" accept="image/*" className="hidden" onChange={event => handleImageSelect(event.target.files?.[0])} />
            </label>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-6 dark:border-white/10">
            <button type="button" className="btn-secondary px-8" onClick={() => setModal(false)}>Cancel</button>
            <button type="button" className="btn-primary px-10" onClick={save}>{editingId ? 'Update Item' : 'Save Item'}</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}