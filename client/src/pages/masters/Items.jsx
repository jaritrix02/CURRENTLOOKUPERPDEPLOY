import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  Barcode,
  Boxes,
  Columns,
  Database,
  Edit3,
  Eye,
  Filter,
  Image as ImageIcon,
  Layers,
  MoreHorizontal,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import {
  Empty,
  ExportButton,
  FormRow,
  Modal,
  PageHeader,
  RecordPagination,
  SearchableSelect,
  SortableHeader,
  Spinner,
  useRecordPagination,
} from '../../components/ui'
import ExcelColumnFilter from '../../components/ExcelColumnFilter'
import { exportToCSV } from '../../utils/exportUtils'
import { printBatchLabel } from '../../utils/batchLabelPrint'

const blankForm = {
  itemCode: '',
  itemName: '',
  itemType: 'RAW_MATERIAL',
  unitId: '',
  gstId: '',
  itemCategory: '',
  partyName: '',
  minStockLevel: 0,
  reorderLevel: 0,
  maxStockLevel: 0,
  batchNumberEnabled: true,
  imageUrl: '',
  backImageUrl: '',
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
  return code + (name ? ' - ' + name : '') + ' (IGST ' + igst + '%)'
}

const SECTION_TITLE = 'flex items-center gap-2 text-[10px] font-black text-indigo-600 uppercase tracking-[0.2em] border-b pb-3 dark:border-gray-800'

// ─── Right-side slide-over for column visibility ────────────────────────────────
function ColumnsSlideOver({ open, onClose, columns, onToggle, onReset, freezeCount, onFreezeChange }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[99999] flex items-center justify-center">
      <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm dark:bg-slate-950/80" onClick={onClose} />
      <div className="relative w-full max-w-[650px] rounded-2xl border border-slate-200/80 bg-white shadow-[0_32px_120px_rgba(0,0,0,0.35)] dark:border-white/10 dark:bg-[#141922]">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white"><Columns size={16} /></span>
            <h3 className="text-[11px] font-black uppercase tracking-[0.16em] text-gray-900 dark:text-white">Columns</h3>
          </div>
          <button onClick={onClose} className="rounded-md p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800"><X size={18} /></button>
        </div>
        <div className="px-5 py-4">
          <p className="mb-3 text-[9px] font-black uppercase tracking-widest text-gray-400">Toggle columns to show / hide</p>
          <div className="grid grid-cols-4 gap-3">
          {columns.map(({ key, label, visible }) => (
            <button key={key} type="button" onClick={() => onToggle(key)}
              className={'flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors ' + (visible ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300' : 'border-gray-200 bg-white text-gray-500 hover:border-indigo-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400')}>
              <span className="text-[11px] font-black uppercase tracking-wider">{label}</span>
              <span className={'flex h-5 w-5 items-center justify-center rounded-md border ' + (visible ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-gray-300 dark:border-gray-600')}>
                {visible && (<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2 6.5L4.5 9L10 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>)}
              </span>
            </button>
          ))}
          </div>
        </div>
        <div className="border-t border-slate-200 px-5 py-3 dark:border-white/10">
          <label className="text-[9px] font-black uppercase tracking-widest text-gray-400">Freeze columns</label>
          <select value={freezeCount} onChange={e => onFreezeChange(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-bold text-slate-700 focus:border-indigo-400 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-slate-200">
            <option value={0}>None</option>
            <option value={1}>1 column (Checkbox)</option>
            <option value={2}>2 columns (+ Item Code)</option>
            <option value={3}>3 columns (+ Item Name)</option>
            <option value={4}>4 columns (+ Type)</option>
            <option value={5}>5 columns (+ Unit)</option>
            <option value={6}>6 columns (+ Min Stock)</option>
            <option value={7}>7 columns (+ Max Stock)</option>
            <option value={8}>8 columns (+ Reorder)</option>
            <option value={9}>9 columns (+ GST)</option>
            <option value={10}>10 columns (+ Batch)</option>
          </select>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-6 py-4 dark:border-white/10">
          <button onClick={onReset} className="text-[10px] font-black uppercase tracking-widest text-gray-500 transition hover:text-rose-600">Reset</button>
          <button onClick={onClose} className="btn-primary !px-5 !py-2 text-[11px]">Done</button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// ─── Tri-state toggle (Any / Yes / No) ──────────────────────────────────────────
const TriToggle = ({ value, onChange, options }) => (
  <div className="grid grid-cols-3 gap-2 rounded-xl border border-gray-200 bg-gray-50 p-1 dark:border-gray-700 dark:bg-gray-800">
    {options.map(option => (
      <button key={option.value} type="button" onClick={() => onChange(option.value)}
        className={'inline-flex h-9 items-center justify-center rounded-md text-[10px] font-black uppercase tracking-widest transition ' + (value === option.value ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-500 hover:bg-white dark:text-gray-400 dark:hover:bg-gray-700') }>
        {option.label}
      </button>
    ))}
  </div>
);

const Items = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [items, setItems] = useState([]);
  const [units, setUnits] = useState([]);
  const [gstRates, setGstRates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(blankForm)

  // ─── Column visibility ─────────────────────────────────────────────────────
  const [columnModal, setColumnModal] = useState(false)
  const [columnVisibility, setColumnVisibility] = useState({
    itemRegistry: true, type: true, unitStock: true, reorder: true, gst: true, batchNo: true, actions: true,
  })
  const [columnWidths, setColumnWidths] = useState({})
  const [pageSize, setPageSize] = useState(9999)
  const [freezeCount, setFreezeCount] = useState(0)
  const [showFilters, setShowFilters] = useState(false)
  const [showSort, setShowSort] = useState(false)

  const columnRows = useMemo(() => ([
    { key: 'itemRegistry', label: 'Item Registry', visible: columnVisibility.itemRegistry },
    { key: 'type', label: 'Type', visible: columnVisibility.type },
    { key: 'unitStock', label: 'Unit / Stock', visible: columnVisibility.unitStock },
    { key: 'reorder', label: 'Reorder', visible: columnVisibility.reorder },
    { key: 'gst', label: 'GST', visible: columnVisibility.gst },
    { key: 'batchNo', label: 'Batch No.', visible: columnVisibility.batchNo },
    { key: 'actions', label: 'Actions', visible: columnVisibility.actions },
  ]), [columnVisibility])

  // ─── Per-column Excel filters (funnel icons) ───────────────────────────────
  const [colFilters, setColFilters] = useState({
    codes: null, names: null, types: null, units: null, reorders: null, gsts: null, batches: null,
  })

  // ─── Sort (Excel-style sortable headers) ────────────────────────────────────
  const [sortConfig, setSortConfig] = useState(null)
  const requestSort = (key) => {
    setSortConfig(prev => {
      if (!prev || prev.key !== key) return { key, direction: 'asc' }
      if (prev.direction === 'asc') return { key, direction: 'desc' }
      return null
    })
  }

  // ─── Advance filters ────────────────────────────────────────────────────────
  const [advanceFilterOpen, setAdvanceFilterOpen] = useState(false)
  const [advanceFilters, setAdvanceFilters] = useState({
    minStockFrom: '', maxStockTo: '', batchEnabled: 'ANY', hasImage: 'ANY', status: 'ANY', createdFrom: '', createdTo: '',
  })
  const [advanceDraft, setAdvanceDraft] = useState(advanceFilters)

  const autoFitColumn = (colKey) => {
    // Find all cells (header and body) for this column and compute max width
    const header = document.querySelector('th[data-col=\'' + colKey + '\']')
    const cells = document.querySelectorAll('td[data-col=\'' + colKey + '\']')
    let maxWidth = header ? header.getBoundingClientRect().width : 0
    cells.forEach(cell => {
      const w = cell.getBoundingClientRect().width
      if (w > maxWidth) maxWidth = w
    })
    // +2px buffer for border
    setColumnWidths(prev => ({ ...prev, [colKey]: maxWidth + 2 }))
  }

  // ─── Column resize handles ──────────────────────────────────────────────────
  useEffect(() => {
    const table = document.querySelector('.excel-table')
    if (!table) return
    const headers = table.querySelectorAll('thead th')
    let activeHandle = null
    let startX = 0
    let startWidth = 0

    const onMouseMove = (e) => {
      if (!activeHandle) return
      const diff = e.clientX - startX
      const newWidth = Math.max(50, startWidth + diff)
      activeHandle.parentElement.style.width = newWidth + 'px'
      activeHandle.parentElement.style.minWidth = newWidth + 'px'
      activeHandle.parentElement.style.maxWidth = newWidth + 'px'
      // Also set width on corresponding td's
      const colIndex = Array.from(activeHandle.parentElement.parentElement.children).indexOf(activeHandle.parentElement)
      table.querySelectorAll('tbody tr').forEach(row => {
        const cell = row.children[colIndex]
        if (cell) {
          cell.style.width = newWidth + 'px'
          cell.style.minWidth = newWidth + 'px'
          cell.style.maxWidth = newWidth + 'px'
        }
      })
    }

    const onMouseUp = () => {
      activeHandle = null
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }

    headers.forEach(th => {
      if (th.querySelector('.resize-handle')) return
      const handle = document.createElement('div')
      handle.className = 'resize-handle'
      handle.style.cssText = 'position:absolute;top:0;right:0;bottom:0;width:5px;cursor:col-resize;z-index:30;'
      th.style.position = 'relative'
      th.appendChild(handle)
      handle.addEventListener('mousedown', (e) => {
        e.preventDefault()
        e.stopPropagation()
        activeHandle = handle
        startX = e.clientX
        startWidth = th.getBoundingClientRect().width
        document.addEventListener('mousemove', onMouseMove)
        document.addEventListener('mouseup', onMouseUp)
        document.body.style.cursor = 'col-resize'
        document.body.style.userSelect = 'none'
      })
    })

    return () => {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
    }
  }, [items, columnVisibility, freezeCount, showFilters, showSort])
  useEffect(() => {
    const table = document.querySelector('.excel-table')
    if (!table) return
    // Remove any existing freeze styles from all cells
    table.querySelectorAll('thead th, tbody td').forEach(cell => {
      cell.style.position = ''
      cell.style.left = ''
      cell.style.zIndex = ''
    })
    if (freezeCount <= 0) return

    const rows = table.querySelectorAll('thead tr, tbody tr')
    rows.forEach(row => {
      const cells = row.querySelectorAll('th, td')
      let cumWidth = 0
      for (let i = 0; i < Math.min(freezeCount, cells.length); i++) {
        const cell = cells[i]
        cell.style.position = 'sticky'
        cell.style.left = cumWidth + 'px'
        cell.style.zIndex = i === 0 ? '20' : '15'
        cumWidth += cell.getBoundingClientRect().width
      }
    })
  }, [freezeCount])

  const load = async () => {
    setLoading(true)
    try {
      const [itemRes, unitRes, gstRes] = await Promise.all([api.get('/items?limit=1000'), api.get('/units'), api.get('/gst')])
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

  const typeCounts = useMemo(() => items.reduce((acc, item) => { acc[item.itemType] = (acc[item.itemType] || 0) + 1; return acc }, {}), [items])
  const rawMaterialCount = useMemo(() => items.filter(i => i.itemType === 'RAW_MATERIAL').length, [items])
  const finishedGoodsCount = useMemo(() => items.filter(i => i.itemType === 'FINISHED').length, [items])
  const othersItemsCount = useMemo(() => items.filter(i => i.itemType !== 'RAW_MATERIAL' && i.itemType !== 'FINISHED').length, [items])

  const batchYesCount = useMemo(() => items.filter(i => i.batchNumberEnabled).length, [items])
  const totalUniquePartyCount = useMemo(() => {
    const parties = items.map(i => i.partyName).filter(Boolean)
    return new Set(parties).size
  }, [items])

  const advanceActiveCount = useMemo(() => {
    const af = advanceFilters; let n = 0
    if (af.minStockFrom !== '') n++
    if (af.maxStockTo !== '') n++
    if (af.batchEnabled !== 'ANY') n++
    if (af.hasImage !== 'ANY') n++
    if (af.status !== 'ANY') n++
    if (af.createdFrom) n++
    if (af.createdTo) n++
    return n
  }, [advanceFilters])

  // ─── Combined filter (search + per-column + advance) ───────────────────────
  const filteredItems = useMemo(() => {

    const s = search.toLowerCase().trim()
    const af = advanceFilters
    const minFrom = af.minStockFrom !== '' ? Number(af.minStockFrom) : null
    const maxTo = af.maxStockTo !== '' ? Number(af.maxStockTo) : null
    const fromD = af.createdFrom ? new Date(af.createdFrom) : null
    const toD = af.createdTo ? new Date(af.createdTo) : null
    if (toD) toD.setHours(23, 59, 59, 999)

    let result = items.filter(item => {
      const matchesSearch = !s || item.itemCode?.toLowerCase().includes(s) || item.itemName?.toLowerCase().includes(s) || item.itemType?.toLowerCase().includes(s)
      const matchesCode = !colFilters.codes || colFilters.codes.includes(item.itemCode)
      const matchesName = !colFilters.names || colFilters.names.includes(item.itemName)
      const matchesType = !colFilters.types || colFilters.types.includes(item.itemType)
      const matchesUnit = !colFilters.units || colFilters.units.includes(item.unit?.unitCode)
      const matchesReorder = !colFilters.reorders || colFilters.reorders.includes(String(item.reorderLevel ?? 0))
      const matchesGst = !colFilters.gsts || colFilters.gsts.includes(item.gst?.hsnCode || item.gst?.rateName || 'No GST')
      const matchesBatch = !colFilters.batches || colFilters.batches.includes(item.batchNumberEnabled ? 'Yes' : 'No')
      const matchesMinFrom = minFrom === null || Number(item.minStockLevel) >= minFrom
      const matchesMaxTo = maxTo === null || Number(item.maxStockLevel) <= maxTo
      const matchesAdvBatch = af.batchEnabled === 'ANY' || (af.batchEnabled === 'YES' ? item.batchNumberEnabled : !item.batchNumberEnabled)
      const matchesImage = af.hasImage === 'ANY' || (af.hasImage === 'YES' ? !!item.imageUrl : !item.imageUrl)
      const matchesStatus = af.status === 'ANY' || (item.status || 'ACTIVE') === af.status
      const created = item.createdAt ? new Date(item.createdAt) : null
      const matchesFrom = !fromD || (created && created >= fromD)
      const matchesTo = !toD || (created && created <= toD)
      return matchesSearch && matchesCode && matchesName && matchesType && matchesUnit && matchesReorder && matchesGst && matchesBatch && matchesMinFrom && matchesMaxTo && matchesAdvBatch && matchesImage && matchesStatus && matchesFrom && matchesTo
    })

    // Excel-style sorting
    if (sortConfig) {
      const { key, direction } = sortConfig
      result = [...result].sort((a, b) => {
        let av = a[key], bv = b[key]
        if (key === 'unitCode') { av = a.unit?.unitCode; bv = b.unit?.unitCode }
        if (key === 'gst') { av = a.gst?.hsnCode || a.gst?.rateName; bv = b.gst?.hsnCode || b.gst?.rateName }
        if (av == null) av = ''
        if (bv == null) bv = ''
        if (typeof av === 'number' && typeof bv === 'number') return direction === 'asc' ? av - bv : bv - av
        return direction === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av))
      })
    }
    return result
  }, [items, search, colFilters, sortConfig, advanceFilters])

  const itemPagination = useRecordPagination(filteredItems, {
    pageSize,
    resetKey: JSON.stringify({ search, colFilters, sortConfig, advanceFilters })
  })

  const unitOptions = useMemo(() => units.map(unit => {
    const code = unit.unitCode || unit.code || unit.UnitCode || ''
    const name = unit.unitName || unit.name || unit.UnitName || code || 'Unit'
    return { label: code ? name + ' (' + code + ')' : name, value: unit.id }
  }), [units])

  const resetAllFilters = () => {
    setSearch('')
    setColFilters({ codes: null, names: null, types: null, units: null, reorders: null, gsts: null, batches: null })
    setSortConfig(null)
    setAdvanceFilters({ minStockFrom: '', maxStockTo: '', batchEnabled: 'ANY', hasImage: 'ANY', status: 'ANY', createdFrom: '', createdTo: '' })
  }

  // ─── Active filter chips ───────────────────────────────────────────────────
  const activeChips = useMemo(() => {
    const chips = []
    if (search) chips.push({ key: 'search', label: 'Search: ' + search })
    if (colFilters.codes?.length) chips.push({ key: 'col_codes', label: 'Code (' + colFilters.codes.length + ')' })
    if (colFilters.names?.length) chips.push({ key: 'col_names', label: 'Name (' + colFilters.names.length + ')' })
    if (colFilters.types?.length) chips.push({ key: 'col_types', label: 'Type (' + colFilters.types.length + ')' })
    if (colFilters.units?.length) chips.push({ key: 'col_units', label: 'Unit (' + colFilters.units.length + ')' })
    if (colFilters.reorders?.length) chips.push({ key: 'col_reorders', label: 'Reorder (' + colFilters.reorders.length + ')' })
    if (colFilters.gsts?.length) chips.push({ key: 'col_gsts', label: 'GST (' + colFilters.gsts.length + ')' })
    if (colFilters.batches?.length) chips.push({ key: 'col_batches', label: 'Batch (' + colFilters.batches.length + ')' })
    if (advanceFilters.minStockFrom !== '') chips.push({ key: 'af_minStockFrom', label: 'Min ≥ ' + advanceFilters.minStockFrom })
    if (advanceFilters.maxStockTo !== '') chips.push({ key: 'af_maxStockTo', label: 'Max ≤ ' + advanceFilters.maxStockTo })
    if (advanceFilters.batchEnabled !== 'ANY') chips.push({ key: 'af_batchEnabled', label: 'Batch: ' + (advanceFilters.batchEnabled === 'YES' ? 'Yes' : 'No') })
    if (advanceFilters.hasImage !== 'ANY') chips.push({ key: 'af_hasImage', label: 'Image: ' + (advanceFilters.hasImage === 'YES' ? 'Yes' : 'No') })
    if (advanceFilters.status !== 'ANY') chips.push({ key: 'af_status', label: 'Status: ' + advanceFilters.status })
    if (advanceFilters.createdFrom) chips.push({ key: 'af_createdFrom', label: 'From: ' + advanceFilters.createdFrom })
    if (advanceFilters.createdTo) chips.push({ key: 'af_createdTo', label: 'To: ' + advanceFilters.createdTo })
    return chips
  }, [search, colFilters, advanceFilters])

  const clearChip = (key) => {
    if (key === 'search') setSearch('')
    else if (key.startsWith('col_')) setColFilters(prev => ({ ...prev, [key.slice(4)]: null }))
    else if (key.startsWith('af_')) {
      const field = key.slice(3)
      const defVal = ['batchEnabled', 'hasImage', 'status'].includes(field) ? 'ANY' : ''
      setAdvanceFilters(f => ({ ...f, [field]: defVal }))
    }
  }

  // ─── Stock threshold validation ────────────────────────────────────────────
  const stockErrors = useMemo(() => {
    const min = Number(form.minStockLevel || 0)
    const max = Number(form.maxStockLevel || 0)
    const reorder = Number(form.reorderLevel || 0)
    const errors = {}
    if (max > 0 && min >= max) errors.max = 'Max stock min se bada hona chahiye (equal nahi)'
    if (reorder > 0 || max > 0) {
      if (reorder < min) errors.reorder = 'Reorder min stock se kam nahi ho sakta'
      else if (max > 0 && reorder > max) errors.reorder = 'Reorder max stock se jyada nahi ho sakta'
    }
    return errors
  }, [form.minStockLevel, form.reorderLevel, form.maxStockLevel])

  const hasStockErrors = Object.keys(stockErrors).length > 0

  const openAdd = () => { setEditingId(null); setForm({ ...blankForm, unitId: units[0]?.id || '' }); setModal(true) }

  const openEdit = (item) => {
    setEditingId(item.id)
    setForm({
      itemCode: item.itemCode || '', itemName: item.itemName || '', itemType: item.itemType || 'RAW_MATERIAL',
      unitId: item.unitId || '', gstId: item.gstId || '', minStockLevel: item.minStockLevel || 0,
      reorderLevel: item.reorderLevel || 0, maxStockLevel: item.maxStockLevel || 0,
      batchNumberEnabled: item.batchNumberEnabled ?? true, defaultBatchNo: item.defaultBatchNo || '',
      imageUrl: item.imageUrl || '', description: item.description || '',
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
    if (!file.type?.startsWith('image/')) { toast.error('Please upload only item image files'); return }
    if (file.size > 2 * 1024 * 1024) { toast.error('Item image must be less than 2MB'); return }
    const reader = new FileReader()
    reader.onload = event => setForm(current => ({ ...current, imageUrl: event.target.result }))
    reader.readAsDataURL(file)
  }

  const handleBackImageSelect = (file) => {
    if (!file) return
    if (!file.type?.startsWith('image/')) { toast.error('Please upload only image files'); return }
    if (file.size > 2 * 1024 * 1024) { toast.error('Image must be less than 2MB'); return }
    const reader = new FileReader()
    reader.onload = event => setForm(current => ({ ...current, backImageUrl: event.target.result }))
    reader.readAsDataURL(file)
  }

  const save = async () => {
    const tid = toast.loading('Saving item data...')
    try {
      if (!form.itemName || !form.itemType || !form.unitId) { toast.error('Item name, type, and unit are required', { id: tid }); return }
      if (hasStockErrors) { toast.error('Stock threshold validation failed. Min < Reorder < Max hona chahiye.', { id: tid }); return }
      const payload = {
        ...form, itemCode: form.itemCode || undefined, gstId: form.gstId || null,
        minStockLevel: Number(form.minStockLevel || 0), reorderLevel: Number(form.reorderLevel || 0),
        maxStockLevel: Number(form.maxStockLevel || 0), batchNumberEnabled: Boolean(form.batchNumberEnabled),
        itemCategory: form.itemCategory || null, partyName: form.partyName || null,
        imageUrl: form.imageUrl || null, backImageUrl: form.backImageUrl || null,
      }
      if (editingId) await api.put('/items/' + editingId, payload)
      else await api.post('/items', payload)
      toast.success('Item saved successfully', { id: tid })
      setModal(false)
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to save item', { id: tid })
    }
  }

  const remove = async (item) => {
    if (!confirm('Delete ' + item.itemName + '?')) return
    try { await api.delete('/items/' + item.id); toast.success('Item deleted'); load() }
    catch (e) { toast.error(e.response?.data?.message || 'Unable to delete item') }
  }

  const handleExport = () => {
    exportToCSV(filteredItems.map(item => ({ ...item, batchNumberLabel: item.batchNumberEnabled ? 'YES' : 'NO' })), 'Item_Master_Registry', [
      { label: 'ITEM CODE', key: 'itemCode' }, { label: 'ITEM NAME', key: 'itemName' }, { label: 'TYPE', key: 'itemType' },
      { label: 'UNIT', key: 'unit.unitCode' }, { label: 'GST RATE', key: 'gst.rate' },
      { label: 'MIN STOCK', key: 'minStockLevel' }, { label: 'REORDER LEVEL', key: 'reorderLevel' }, { label: 'MAX STOCK', key: 'maxStockLevel' },
      { label: 'BATCH NUMBER', key: 'batchNumberLabel' }, { label: 'DEFAULT BATCH NO', key: 'defaultBatchNo' },
    ])
    toast.success('Items exported successfully')
  }

  const handlePrintBatchLabel = (item) => {
    if (!item.batchNumberEnabled) { toast.error('Batch type Yes hone par hi label print hoga'); return }
    if (!printBatchLabel(item)) toast.error('Print window open nahi ho paayi')
  }

  return (
    <div className="record-page-shell pb-20">
      <PageHeader
        title="Item Master"
        subtitle="Excel-style registry for item codes, specifications, and stock thresholds."
        icon={<Database size={24} className="text-indigo-600" />}
        hideAutoStats
        actions={
          <>
            <ExportButton onClick={handleExport} />
            <button className="btn-primary" onClick={openAdd}><Plus size={16} /> Add Item</button>
            <button className="btn-secondary" onClick={() => setColumnModal(true)} title="Column Selector"><Columns size={16} /></button>
            <button className={'btn-secondary ' + (showFilters ? 'bg-indigo-100 dark:bg-indigo-500/20' : '')} onClick={() => setShowFilters(!showFilters)} title="Toggle Column Filters"><Filter size={16} /></button>
            <button className={'btn-secondary ' + (showSort ? 'bg-indigo-100 dark:bg-indigo-500/20' : '')} onClick={() => setShowSort(!showSort)} title="Toggle Sort Icons"><ArrowUpDown size={16} /></button>
            <button className="btn-secondary" onClick={() => { setAdvanceDraft(advanceFilters); setAdvanceFilterOpen(true) }} title="Advance Filter"><SlidersHorizontal size={16} /></button>
          </>
        }
      />

      {/* ─── Stat cards (single row, gradient per theme) ─── */}
      <div className="flex flex-wrap gap-2">
        <div className="flex-1 min-w-[110px] rounded-xl overflow-hidden shadow-sm bg-gradient-to-br from-blue-500 to-indigo-500 dark:from-blue-800 dark:to-indigo-800">
          <div className="flex flex-col p-2.5 gap-0.5">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-white/80 truncate">Total Items</p>
            <div className="flex items-center justify-between">
              <h3 className="text-2xl font-black tracking-tight text-white">{items.length}</h3>
              <div className="rounded-2xl border border-white/20 bg-white/15 p-1.5 text-white shadow-sm">
                <Boxes size={14} />
              </div>
            </div>
          </div>
        </div>
        <div className="flex-1 min-w-[110px] rounded-xl overflow-hidden shadow-sm bg-gradient-to-br from-emerald-500 to-green-500 dark:from-emerald-800 dark:to-green-800">
          <div className="flex flex-col p-2.5 gap-0.5">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-white/80 truncate">Raw Material</p>
            <div className="flex items-center justify-between">
              <h3 className="text-2xl font-black tracking-tight text-white">{rawMaterialCount}</h3>
              <div className="rounded-2xl border border-white/20 bg-white/15 p-1.5 text-white shadow-sm">
                <Package size={14} />
              </div>
            </div>
          </div>
        </div>
        <div className="flex-1 min-w-[110px] rounded-xl overflow-hidden shadow-sm bg-gradient-to-br from-amber-500 to-orange-500 dark:from-amber-800 dark:to-orange-800">
          <div className="flex flex-col p-2.5 gap-0.5">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-white/80 truncate">Finished Goods</p>
            <div className="flex items-center justify-between">
              <h3 className="text-2xl font-black tracking-tight text-white">{finishedGoodsCount}</h3>
              <div className="rounded-2xl border border-white/20 bg-white/15 p-1.5 text-white shadow-sm">
                <Layers size={14} />
              </div>
            </div>
          </div>
        </div>
        <div className="flex-1 min-w-[110px] rounded-xl overflow-hidden shadow-sm bg-gradient-to-br from-rose-500 to-pink-500 dark:from-rose-800 dark:to-pink-800">
          <div className="flex flex-col p-2.5 gap-0.5">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-white/80 truncate">Others Items</p>
            <div className="flex items-center justify-between">
              <h3 className="text-2xl font-black tracking-tight text-white">{othersItemsCount}</h3>
              <div className="rounded-2xl border border-white/20 bg-white/15 p-1.5 text-white shadow-sm">
                <AlertTriangle size={14} />
              </div>
            </div>
          </div>
        </div>
        <div className="flex-1 min-w-[110px] rounded-xl overflow-hidden shadow-sm bg-gradient-to-br from-indigo-500 to-purple-500 dark:from-indigo-800 dark:to-purple-800">
          <div className="flex flex-col p-2.5 gap-0.5">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-white/80 truncate">Filtered Items</p>
            <div className="flex items-center justify-between">
              <h3 className="text-2xl font-black tracking-tight text-white">{filteredItems.length}</h3>
              <div className="rounded-2xl border border-white/20 bg-white/15 p-1.5 text-white shadow-sm">
                <Search size={14} />
              </div>
            </div>
          </div>
        </div>
        <div className="flex-1 min-w-[110px] rounded-xl overflow-hidden shadow-sm bg-gradient-to-br from-red-500 to-rose-500 dark:from-red-800 dark:to-rose-800">
          <div className="flex flex-col p-2.5 gap-0.5">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-white/80 truncate">Stock Alerts</p>
            <div className="flex items-center justify-between">
              <h3 className="text-2xl font-black tracking-tight text-white">{items.filter(i => Number(i.minStockLevel) > 0).length}</h3>
              <div className="rounded-2xl border border-white/20 bg-white/15 p-1.5 text-white shadow-sm">
                <Activity size={14} />
              </div>
            </div>
          </div>
        </div>
        <div className="flex-1 min-w-[110px] rounded-xl overflow-hidden shadow-sm bg-gradient-to-br from-gray-500 to-slate-500 dark:from-gray-800 dark:to-slate-800">
          <div className="flex flex-col p-2.5 gap-0.5">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-white/80 truncate">Batch Yes</p>
            <div className="flex items-center justify-between">
              <h3 className="text-2xl font-black tracking-tight text-white">{batchYesCount}</h3>
              <div className="rounded-2xl border border-white/20 bg-white/15 p-1.5 text-white shadow-sm">
                <Barcode size={14} />
              </div>
            </div>
          </div>
        </div>
        <div className="flex-1 min-w-[110px] rounded-xl overflow-hidden shadow-sm bg-gradient-to-br from-teal-500 to-cyan-500 dark:from-teal-800 dark:to-cyan-800">
          <div className="flex flex-col p-2.5 gap-0.5">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-white/80 truncate">Total Party</p>
            <div className="flex items-center justify-between">
              <h3 className="text-2xl font-black tracking-tight text-white">{totalUniquePartyCount}</h3>
              <div className="rounded-2xl border border-white/20 bg-white/15 p-1.5 text-white shadow-sm">
                <Boxes size={14} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Filter bar (above table, z-20) ─── */}
      <div className="card relative z-20 p-4">
        {activeChips.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-gray-100 pb-3 dark:border-gray-800">
            <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">Active Filters:</span>
            {activeChips.map(chip => (
              <span key={chip.key} className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
                {chip.label}
                <button onClick={() => clearChip(chip.key)} className="text-indigo-400 transition hover:text-rose-600"><X size={11} /></button>
              </span>
            ))}
            <button onClick={resetAllFilters} className="text-[10px] font-black uppercase tracking-widest text-rose-600 underline-offset-2 hover:underline">Clear all</button>
          </div>
        )}

        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <input type="text" placeholder="Search items (code, name, type)..." value={search} onChange={e => setSearch(e.target.value)} className="input-field w-full" />
          </div>
          <button onClick={resetAllFilters} className="btn-secondary h-[42px] px-4"><RotateCcw size={16} /> Reset</button>
        </div>
      </div>

      {/* ─── Excel-style table ─── */}
      {loading ? <Spinner size="lg" /> : (
        <section className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className={'w-full min-w-[1200px] text-left excel-table' + (showFilters ? '' : ' hide-filters')}>
              <thead className="table-head">
                <tr>
                  {columnVisibility.itemRegistry && (
                    <th className="table-th" data-col="itemCode" onDoubleClick={() => autoFitColumn('itemCode')}>
                      <SortableHeader label="Item Code" sortKey="itemCode" sortConfig={sortConfig} onSort={requestSort} showAllIcons={showSort} />
                      <ExcelColumnFilter field="itemCode" label="Item Code" data={items} value={colFilters.codes} onChange={(f) => setColFilters(prev => ({ ...prev, codes: f.values || null }))} />
                    </th>
                  )}
                  {columnVisibility.itemRegistry && (
                    <th className="table-th" data-col="itemName" onDoubleClick={() => autoFitColumn('itemName')}>
                      <SortableHeader label="Item Name" sortKey="itemName" sortConfig={sortConfig} onSort={requestSort} showAllIcons={showSort} />
                      <ExcelColumnFilter field="itemName" label="Item Name" data={items} value={colFilters.names} onChange={(f) => setColFilters(prev => ({ ...prev, names: f.values || null }))} />
                    </th>
                  )}
                  {columnVisibility.type && (
                    <th className="table-th" data-col="itemType" onDoubleClick={() => autoFitColumn('itemType')}>
                      <SortableHeader label="Type" sortKey="itemType" sortConfig={sortConfig} onSort={requestSort} showAllIcons={showSort} />
                      <ExcelColumnFilter field="itemType" label="Type" data={items} value={colFilters.types} onChange={(f) => setColFilters(prev => ({ ...prev, types: f.values || null }))} />
                    </th>
                  )}
                  {columnVisibility.unitStock && (
                    <th className="table-th" data-col="unitCode" onDoubleClick={() => autoFitColumn('unitCode')}>
                      <SortableHeader label="Unit" sortKey="unitCode" sortConfig={sortConfig} onSort={requestSort} showAllIcons={showSort} />
                      <ExcelColumnFilter field="unit.unitCode" label="Unit" data={items} value={colFilters.units} onChange={(f) => setColFilters(prev => ({ ...prev, units: f.values || null }))} />
                    </th>
                  )}
                  {columnVisibility.unitStock && <th className="table-th" data-col="minStockLevel" onDoubleClick={() => autoFitColumn('minStockLevel')}><SortableHeader label="Min Stock" sortKey="minStockLevel" sortConfig={sortConfig} onSort={requestSort} showAllIcons={showSort} /></th>}
                  {columnVisibility.unitStock && <th className="table-th" data-col="maxStockLevel" onDoubleClick={() => autoFitColumn('maxStockLevel')}><SortableHeader label="Max Stock" sortKey="maxStockLevel" sortConfig={sortConfig} onSort={requestSort} showAllIcons={showSort} /></th>}
                  {columnVisibility.reorder && (
                    <th className="table-th" data-col="reorderLevel" onDoubleClick={() => autoFitColumn('reorderLevel')}>
                      <SortableHeader label="Reorder" sortKey="reorderLevel" sortConfig={sortConfig} onSort={requestSort} showAllIcons={showSort} />
                      <ExcelColumnFilter field="reorderLevel" label="Reorder" data={items} value={colFilters.reorders} onChange={(f) => setColFilters(prev => ({ ...prev, reorders: f.values || null }))} />
                    </th>
                  )}
                  {columnVisibility.gst && (
                    <th className="table-th" data-col="gst" onDoubleClick={() => autoFitColumn('gst')}>
                      <SortableHeader label="GST" sortKey="gst" sortConfig={sortConfig} onSort={requestSort} showAllIcons={showSort} />
                      <ExcelColumnFilter field="gst.hsnCode" label="GST" data={items} value={colFilters.gsts} onChange={(f) => setColFilters(prev => ({ ...prev, gsts: f.values || null }))} />
                    </th>
                  )}
                  {columnVisibility.batchNo && (
                    <th className="table-th" data-col="batchNumberEnabled" onDoubleClick={() => autoFitColumn('batchNumberEnabled')}>
                      <SortableHeader label="Batch" sortKey="batchNumberEnabled" sortConfig={sortConfig} onSort={requestSort} showAllIcons={showSort} />
                      <ExcelColumnFilter field="batchNumberEnabled" label="Batch" data={items} value={colFilters.batches} onChange={(f) => setColFilters(prev => ({ ...prev, batches: f.values || null }))} />
                    </th>
                  )}
                  {columnVisibility.actions && <th className="table-th text-right sticky right-0 z-20 bg-slate-50/95 dark:bg-[#101620]/95">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 bg-white dark:divide-white/5 dark:bg-[#141922]">
                {!itemPagination.pageRecords.length ? (
                  <tr><td colSpan={10}><Empty message="No items found" /></td></tr>
                ) : itemPagination.pageRecords.map(item => {
                  const reorderVal = Number(item.reorderLevel || 0)
                  const lowFlag = reorderVal > 0 && Number(item.minStockLevel || 0) >= reorderVal
                  return (
                    <tr key={item.id} data-record-id={item.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                      <td className="px-4 py-3 text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-300">{item.itemCode || '-'}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-700">
                            {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-full w-full object-cover" /> : <ImageIcon size={13} />}
                          </div>
                          <div className="flex min-w-0 flex-col">
                            <span className="text-xs font-black uppercase text-slate-950 dark:text-white">{item.itemName}</span>
                            <span className="mt-0.5 max-w-[200px] truncate text-[9px] text-slate-400">{item.description || ''}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ' + ({
                          'RAW MATERIAL': 'bg-gray-500/20 text-gray-300 border-gray-500/30',
                          'FINISHED GOODS': 'bg-green-500/20 text-green-300 border-green-500/30',
                          'SEMI FINISHED': 'bg-blue-500/20 text-blue-300 border-blue-500/30',
                          'CONSUMABLE': 'bg-orange-500/20 text-orange-300 border-orange-500/30',
                        }[(item.itemType || '').replace(/_/g, ' ')] || 'bg-purple-500/20 text-purple-300 border-purple-500/30')}>{(item.itemType || '').replace(/_/g, ' ')}</span>
                      </td>
                      <td className="px-4 py-3 text-xs font-black text-slate-700 dark:text-slate-200">{item.unit?.unitCode || '-'}</td>
                      <td className="px-4 py-3 text-xs font-black text-slate-700 dark:text-slate-200">{item.minStockLevel ?? 0}</td>
                      <td className="px-4 py-3 text-xs font-black text-slate-700 dark:text-slate-200">{item.maxStockLevel ?? 0}</td>
                      <td className="px-4 py-3">
                        <span className={'text-xs font-black ' + (lowFlag ? 'text-amber-600 dark:text-amber-400' : 'text-slate-700 dark:text-slate-200')}>{reorderVal}</span>
                        {lowFlag && <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-500" title="Reorder now" />}
                      </td>
                      <td className="px-4 py-3 text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">{gstLabel(item.gst)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className={'inline-block w-2 h-2 rounded-full ' + (item.batchNumberEnabled ? 'bg-green-500' : 'bg-gray-500')} />
                          <span className="text-xs font-medium text-[#F3F4F6]">{item.batchNumberEnabled ? 'Active' : 'Inactive'}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right sticky right-0 z-10 bg-[#161B22]">
                        <div className="flex justify-end gap-1">
                          <button onClick={() => {}} className="btn-ghost !h-8 !w-8 !p-0" title="View"><Eye size={15} /></button>
                          <button onClick={() => openEdit(item)} className="btn-ghost !h-8 !w-8 !p-0" title="Edit Item"><Edit3 size={15} /></button>
                          <div className="relative group">
                            <button className="btn-ghost !h-8 !w-8 !p-0" title="More"><MoreHorizontal size={15} /></button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between bg-slate-50/80 dark:bg-[#101620]/90">
            <div className="flex items-center gap-2 px-5 py-4">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Show</span>
              <select
                value={pageSize}
                onChange={e => setPageSize(Number(e.target.value))}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-700 shadow-sm focus:border-indigo-400 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-slate-200"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={9999}>All</option>
              </select>
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">per page</span>
            </div>
            <RecordPagination page={itemPagination.page} totalRecords={itemPagination.totalRecords} pageSize={itemPagination.pageSize} onPageChange={itemPagination.setPage} label="items" />
          </div>
        </section>
      )}

      {/* ─── Columns slide-over ─── */}
      <ColumnsSlideOver
        open={columnModal}
        onClose={() => setColumnModal(false)}
        columns={columnRows}
        onToggle={(key) => setColumnVisibility(prev => ({ ...prev, [key]: !prev[key] }))}
        onReset={() => setColumnVisibility({ itemRegistry: true, type: true, unitStock: true, reorder: true, gst: true, batchNo: true, actions: true })}
        freezeCount={freezeCount}
        onFreezeChange={setFreezeCount}
      />

      {/* ─── Advance filter modal ─── */}
      <Modal open={advanceFilterOpen} onClose={() => setAdvanceFilterOpen(false)} title="Advance Filter" size="md">
        <div className="space-y-6 py-4">
          <h3 className={SECTION_TITLE}><SlidersHorizontal size={14} /> Stock Range</h3>
          <FormRow cols={2}>
            <div><label className="label uppercase tracking-widest">Min Stock ≥</label><input type="number" className="input-field" value={advanceDraft.minStockFrom} onChange={e => setAdvanceDraft(d => ({ ...d, minStockFrom: e.target.value }))} placeholder="0" /></div>
            <div><label className="label uppercase tracking-widest">Max Stock ≤</label><input type="number" className="input-field" value={advanceDraft.maxStockTo} onChange={e => setAdvanceDraft(d => ({ ...d, maxStockTo: e.target.value }))} placeholder="0" /></div>
          </FormRow>
          <h3 className={SECTION_TITLE}><Package size={14} /> Attributes</h3>
          <FormRow cols={2}>
            <div><label className="label uppercase tracking-widest">Batch Enabled</label><TriToggle value={advanceDraft.batchEnabled} onChange={v => setAdvanceDraft(d => ({ ...d, batchEnabled: v }))} options={[{ label: 'Any', value: 'ANY' }, { label: 'Yes', value: 'YES' }, { label: 'No', value: 'NO' }]} /></div>
            <div><label className="label uppercase tracking-widest">Has Image</label><TriToggle value={advanceDraft.hasImage} onChange={v => setAdvanceDraft(d => ({ ...d, hasImage: v }))} options={[{ label: 'Any', value: 'ANY' }, { label: 'Yes', value: 'YES' }, { label: 'No', value: 'NO' }]} /></div>
          </FormRow>
          <div><label className="label uppercase tracking-widest">Status</label><TriToggle value={advanceDraft.status} onChange={v => setAdvanceDraft(d => ({ ...d, status: v }))} options={[{ label: 'Any', value: 'ANY' }, { label: 'Active', value: 'ACTIVE' }, { label: 'Inactive', value: 'INACTIVE' }]} /></div>
          <h3 className={SECTION_TITLE}><Activity size={14} /> Created Date</h3>
          <FormRow cols={2}>
            <div><label className="label uppercase tracking-widest">From</label><input type="date" className="input-field" value={advanceDraft.createdFrom} onChange={e => setAdvanceDraft(d => ({ ...d, createdFrom: e.target.value }))} /></div>
            <div><label className="label uppercase tracking-widest">To</label><input type="date" className="input-field" value={advanceDraft.createdTo} onChange={e => setAdvanceDraft(d => ({ ...d, createdTo: e.target.value }))} /></div>
          </FormRow>
          <div className="flex justify-end gap-3 pt-4 border-t dark:border-gray-700">
            <button className="px-6 py-2 text-sm font-bold text-gray-500 hover:text-gray-700 transition-colors" onClick={() => setAdvanceDraft({ minStockFrom: '', maxStockTo: '', batchEnabled: 'ANY', hasImage: 'ANY', status: 'ANY', createdFrom: '', createdTo: '' })}>Reset</button>
            <button className="btn-secondary" onClick={() => setAdvanceFilterOpen(false)}>Cancel</button>
            <button className="btn-primary" onClick={() => { setAdvanceFilters(advanceDraft); setAdvanceFilterOpen(false) }}>Apply</button>
          </div>
        </div>
      </Modal>

      {/* ─── Add / Edit Item modal ── ERP sectioned redesign ─── */}
      <Modal open={modal} onClose={() => setModal(false)} title={editingId ? 'Edit Item' : 'New Item Registration'} size="2xl">
        <div className="space-y-2">
          {/* ── 1. Identification ── */}
          <section className="space-y-4">
            <h3 className={SECTION_TITLE}><Package size={14} /> 1. Identification</h3>
            <FormRow cols={3}>
              <div>
                <label className="label uppercase tracking-widest">Item Code</label>
                <input className="input-field font-black uppercase tracking-wider" value={form.itemCode} onChange={e => setForm({ ...form, itemCode: e.target.value.toUpperCase() })} placeholder="Auto if blank" />
              </div>
              <div>
                <label className="label uppercase tracking-widest">Item Name *</label>
                <input className="input-field font-bold uppercase" value={form.itemName} onChange={e => setForm({ ...form, itemName: e.target.value.toUpperCase() })} />
              </div>
              <div>
                <label className="label uppercase tracking-widest">Item Category</label>
                <input className="input-field font-bold uppercase" value={form.itemCategory || ''} onChange={e => setForm({ ...form, itemCategory: e.target.value.toUpperCase() })} placeholder="Category" />
              </div>
            </FormRow>
            <FormRow cols={3}>
              <SearchableSelect label="Type *" options={typeOptions} value={form.itemType} onChange={v => setForm({ ...form, itemType: v })} />
              <SearchableSelect label="Unit *" options={unitOptions} value={form.unitId} onChange={v => setForm({ ...form, unitId: v })} />
              <SearchableSelect label="GST / HSN" options={[{ label: 'No GST', value: '' }, ...gstRates.map(g => ({ label: gstLabel(g), value: g.id }))]} value={form.gstId} onChange={v => setForm({ ...form, gstId: v })} />
            </FormRow>
            <div className="w-1/3">
              <label className="label uppercase tracking-widest">Party Name</label>
              <input className="input-field font-bold uppercase" value={form.partyName || ''} onChange={e => setForm({ ...form, partyName: e.target.value.toUpperCase() })} placeholder="Party / Manufacturer" />
            </div>
          </section>

          {/* ── 2. Description / Specifications ── */}
          <section className="space-y-4 mt-8">
            <h3 className={SECTION_TITLE}><Layers size={14} /> 2. Description / Specifications</h3>
            <textarea className="input-field" rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Technical details, material composition, specifications..." />
          </section>

          {/* ── 3. Stock Thresholds ── */}
          <section className="space-y-4 mt-8">
            <h3 className={SECTION_TITLE}><Boxes size={14} /> 3. Stock Thresholds</h3>
            <p className="-mt-2 text-[9px] font-black uppercase tracking-widest text-gray-400">Rule: Min &lt; Reorder &lt; Max (reorder beech mein hona chahiye)</p>
            <FormRow cols={3}>
              <div>
                <label className="label uppercase tracking-widest">Minimum Stock</label>
                <input type="number" className="input-field font-bold" value={form.minStockLevel} onChange={e => setForm({ ...form, minStockLevel: e.target.value })} />
              </div>
              <div>
                <label className="label uppercase tracking-widest">Reorder Level</label>
                <input type="number" className={'input-field font-bold ' + (stockErrors.reorder ? 'border-rose-400 bg-rose-50 text-rose-700 focus:border-rose-500 dark:bg-rose-500/10' : '') } value={form.reorderLevel} onChange={e => setForm({ ...form, reorderLevel: e.target.value })} />
                {stockErrors.reorder && <p className="mt-1 flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-rose-600"><AlertTriangle size={11} /> {stockErrors.reorder}</p>}
              </div>
              <div>
                <label className="label uppercase tracking-widest">Maximum Stock</label>
                <input type="number" className={'input-field font-bold ' + (stockErrors.max ? 'border-rose-400 bg-rose-50 text-rose-700 focus:border-rose-500 dark:bg-rose-500/10' : '') } value={form.maxStockLevel} onChange={e => setForm({ ...form, maxStockLevel: e.target.value })} />
                {stockErrors.max && <p className="mt-1 flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-rose-600"><AlertTriangle size={11} /> {stockErrors.max}</p>}
              </div>
            </FormRow>
          </section>

          {/* ── 4. Batch & Inventory ── */}
          <section className="space-y-4 mt-8">
            <h3 className={SECTION_TITLE}><Barcode size={14} /> 4. Batch & Inventory</h3>
            <div className="w-1/3">
              <label className="label uppercase tracking-widest">Batch Type</label>
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-gray-200 bg-gray-50 p-1 dark:border-gray-700 dark:bg-gray-800">
                {[{ label: 'Yes', value: true }, { label: 'No', value: false }].map(option => (
                  <button key={option.label} type="button" onClick={() => setForm({ ...form, batchNumberEnabled: option.value })}
                    className={'inline-flex h-10 items-center justify-center gap-2 rounded-md text-xs font-black uppercase tracking-widest transition ' + (form.batchNumberEnabled === option.value ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-500 hover:bg-white dark:text-gray-400 dark:hover:bg-gray-700')}>
                    <Barcode size={14} /> {option.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* ── 5. Item Image ── */}
          <section className="space-y-4 mt-8">
            <h3 className={SECTION_TITLE}><ImageIcon size={14} /> 5. Item Image</h3>
            <div className="grid grid-cols-2 gap-6">
              {/* Front Image */}
              <div>
                <label className="label uppercase tracking-widest mb-2 block">Front Image</label>
                <label className="flex min-h-[160px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-gray-300 bg-white text-center transition hover:border-indigo-400 hover:bg-indigo-50/60 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-indigo-500/40">
                  {form.imageUrl ? (
                    <img src={form.imageUrl} alt="Front" className="h-32 w-full object-contain p-3" />
                  ) : (
                    <span className="flex flex-col items-center gap-2 p-6">
                      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300"><Upload size={18} /></span>
                      <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">Upload Front</span>
                      <span className="text-[9px] text-gray-400">JPG, PNG, WEBP</span>
                    </span>
                  )}
                  <input type="file" accept="image/*" className="hidden" onChange={event => handleImageSelect(event.target.files?.[0])} />
                </label>
                <div className="flex gap-2 mt-2">
                  {form.imageUrl && <button type="button" onClick={() => window.open(form.imageUrl, '_blank')} className="btn-ghost !h-8 text-[10px]"><Eye size={13} /> Preview</button>}
                  {form.imageUrl && <button type="button" onClick={() => setForm({ ...form, imageUrl: '' })} className="btn-ghost !h-8 text-[10px] text-rose-500 hover:text-rose-600"><X size={13} /> Remove</button>}
                </div>
              </div>
              {/* Back Image */}
              <div>
                <label className="label uppercase tracking-widest mb-2 block">Back Image</label>
                <label className="flex min-h-[160px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-gray-300 bg-white text-center transition hover:border-indigo-400 hover:bg-indigo-50/60 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-indigo-500/40">
                  {form.backImageUrl ? (
                    <img src={form.backImageUrl} alt="Back" className="h-32 w-full object-contain p-3" />
                  ) : (
                    <span className="flex flex-col items-center gap-2 p-6">
                      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300"><Upload size={18} /></span>
                      <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">Upload Back</span>
                      <span className="text-[9px] text-gray-400">JPG, PNG, WEBP</span>
                    </span>
                  )}
                  <input type="file" accept="image/*" className="hidden" onChange={event => handleBackImageSelect(event.target.files?.[0])} />
                </label>
                <div className="flex gap-2 mt-2">
                  {form.backImageUrl && <button type="button" onClick={() => window.open(form.backImageUrl, '_blank')} className="btn-ghost !h-8 text-[10px]"><Eye size={13} /> Preview</button>}
                  {form.backImageUrl && <button type="button" onClick={() => setForm({ ...form, backImageUrl: '' })} className="btn-ghost !h-8 text-[10px] text-rose-500 hover:text-rose-600"><X size={13} /> Remove</button>}
                </div>
              </div>
            </div>
          </section>

          <div className="flex justify-end gap-3 pt-6 mt-6 border-t dark:border-gray-700">
            <button className="px-6 py-2 text-sm font-bold text-gray-500 hover:text-gray-700 transition-colors" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-primary" onClick={save}>{editingId ? 'Update Item' : 'Register Item'}</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
export default Items;
