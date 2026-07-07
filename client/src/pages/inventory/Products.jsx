import { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Package, Plus, Search, Filter, RotateCcw,
  Printer, Barcode as BarcodeIcon, Edit3, Trash2,
  Warehouse, Calendar, Tag, DollarSign, Info,
  ChevronRight, Download, Zap, X, MoreVertical, Box, ClipboardPlus
} from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, Badge, PageHeader, Spinner, Empty, FormRow, SearchableSelect, ExcelFilter, ExportButton, CalendarPicker, RecordPagination, useRecordPagination, RecordSearchFilter, RECORDS_MUTATED_EVENT } from '../../components/ui'
import JsBarcode from 'jsbarcode'
import { exportToCSV } from '../../utils/exportUtils'

const blank = { itemId: '', storeId: '', batchNo: '', mfgDate: '', expDate: '', quantity: 0, rate: 0, size: '', remark: '' }
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))

const ARTIFACT_PAGE_CONFIG = {
  RAW_MATERIAL: { title: 'Raw Material Artifacts', subtitle: 'Raw material batches, stores, minimum and maximum stock visibility.' },
  SEMI_FINISHED: { title: 'Semi Finished Artifacts', subtitle: 'Semi finished material inventory with batch and store control.' },
  FINISHED: { title: 'Finished Goods Artifacts', subtitle: 'Dispatch-ready finished goods inventory with stock limits and indent action.' },
  CONSUMABLE: { title: 'Consumable Artifacts', subtitle: 'Consumable stock records and replenishment control.' },
  FIXED_ASSET: { title: 'Fixed Asset Artifacts', subtitle: 'Fixed asset inventory records and tagged storage nodes.' },
  TOOLS_FIXTURES: { title: 'Tools & Fixtures Artifacts', subtitle: 'Tools and fixtures batch inventory with store mapping.' },
  MEASUREMENT_INSTRUMENT: { title: 'Measurement Instrument Artifacts', subtitle: 'Measurement instrument stock and custody trail.' },
  SERVICE_ITEM: { title: 'Service Item Artifacts', subtitle: 'Service item inventory and procurement-ready references.' },
  PACKING_MATERIAL: { title: 'Packing Material Artifacts', subtitle: 'Packing material batches with min and max stock visibility.' },
  REPAIR_MAINTENANCE: { title: 'Repair & Maintenance Artifacts', subtitle: 'Repair and maintenance materials stock ledger.' },
  CNC_TOOLING: { title: 'CNC Tooling Artifacts', subtitle: 'CNC tooling stock, batch, and warehouse view.' },
  VMC_TOOLING: { title: 'VMC Tooling Artifacts', subtitle: 'VMC tooling inventory and replenishment planning.' },
  TOOLING: { title: 'Tooling Artifacts', subtitle: 'Tooling stock records with batch genealogy.' },
  WASTAGE_SCRAP: { title: 'Wastage & Scrap Artifacts', subtitle: 'Wastage and scrap stock register with store mapping.' }
}

const number = (value) => {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) ? parsed : 0
}

const formatNumber = (value, digits = 2) => number(value).toLocaleString('en-IN', {
  maximumFractionDigits: digits,
  minimumFractionDigits: number(value) % 1 === 0 ? 0 : Math.min(2, digits)
})

const getStockState = (product) => {
  const quantity = number(product.quantity)
  const minStock = number(product.item?.minStockLevel)
  const maxStock = number(product.item?.maxStockLevel)
  if (quantity <= 0) return 'OUT'
  if (minStock > 0 && quantity <= minStock) return 'LOW'
  if (maxStock > 0 && quantity > maxStock) return 'OVER'
  return 'AVAILABLE'
}

const STOCK_STATUS_OPTIONS = [
  { label: 'Available Stock', value: 'AVAILABLE' },
  { label: 'Low Stock', value: 'LOW' },
  { label: 'Out Of Stock', value: 'OUT' },
  { label: 'Over Maximum', value: 'OVER' }
]

export default function Products({ itemType = '', title, subtitle }) {
  const navigate = useNavigate()
  const normalizedItemType = String(itemType || '').toUpperCase()
  const pageConfig = ARTIFACT_PAGE_CONFIG[normalizedItemType] || {
    title: title || 'Current Stock',
    subtitle: subtitle || 'Live stock availability, batch details, store location, and reorder visibility.'
  }
  const [list, setList] = useState([])
  const [items, setItems] = useState([])
  const [stores, setStores] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [barcodeModal, setBarcodeModal] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])

  const [listSearch, setListSearch] = useState('')
  const [warehouseFilterIds, setWarehouseFilterIds] = useState(null)
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [stockStatusFilter, setStockStatusFilter] = useState('')
  const barcodeRef = useRef(null)
  const set = (key, value) => setForm(prev => ({ ...prev, [key]: value }))

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [p, i, s] = await Promise.all([
        api.get('/products', normalizedItemType ? { params: { itemType: normalizedItemType } } : undefined),
        api.get('/items', normalizedItemType ? { params: { type: normalizedItemType } } : undefined),
        api.get('/stores')
      ])
      setList(p.data.data)
      setItems(i.data.data)
      setStores(s.data.data)
      setSelectedIds([])
    } catch (e) {
      toast.error('Inventory Feed Failure')
    } finally { setLoading(false) }
  }, [normalizedItemType])

  const lastBatch = useMemo(() => {
    if (!form.itemId) return null
    return list.find(p => p.itemId === form.itemId && (!editing || p.id !== editing))
  }, [form.itemId, list, editing])

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return
    const phrase = `DELETE ${selectedIds.length}`
    const confirmation = window.prompt(`Selected ${selectedIds.length} stock batches permanently delete karke stock reverse ho jayega. Confirm karne ke liye "${phrase}" type karein.`)
    if (confirmation !== phrase) return

    const tid = toast.loading('Selected stock batches delete ho rahe hain...')
    try {
      await api.post('/bulk-operations/delete', {
        endpoint: '/products',
        ids: selectedIds
      })
      toast.success('Selected stock batches deleted', { id: tid })
      setSelectedIds([])
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Delete operation failed', { id: tid })
    }
  }

  const printReport = () => {
    const rows = filteredList.map(p => `
      <tr>
        <td>${escapeHtml(p.item?.itemName || '—')}</td>
        <td>${escapeHtml(p.item?.itemCode || '—')}</td>
        <td>${escapeHtml(p.store?.storeName || '—')}</td>
        <td>${escapeHtml(p.batchNo || '—')}</td>
        <td>${escapeHtml(p.mfgDate?.slice(0, 10) || 'N/A')}</td>
        <td>${escapeHtml(p.expDate?.slice(0, 10) || 'N/A')}</td>
        <td>${escapeHtml(p.quantity)} ${escapeHtml(p.item?.unit?.unitCode || '')}</td>
        <td>₹ ${escapeHtml(p.rate?.toLocaleString())}</td>
        <td>${escapeHtml(p.item?.minStockLevel ?? '0')}</td>
        <td>${escapeHtml(p.item?.maxStockLevel ?? '0')}</td>
      </tr>
    `).join('')

    const win = window.open('', '_blank');
    if (!win) return
    win.document.write(`
      <html>
        <head>
          <title>${escapeHtml(pageConfig.title)} Report</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #111827; background: #fff; }
            .toolbar { display: flex; justify-content: flex-end; gap: 10px; padding: 12px 18px; background: #111827; border-bottom: 1px solid #334155; position: sticky; top: 0; margin-bottom: 20px; }
            .toolbar button { border: 0; border-radius: 8px; padding: 10px 16px; font-size: 12px; font-weight: 800; text-transform: uppercase; cursor: pointer; }
            .print-btn { background: #2563eb; color: #fff; }
            .close-btn { background: #e5e7eb; color: #111827; }
            .header-info { margin-bottom: 20px; }
            .header-info h1 { margin: 0; font-size: 20px; text-transform: uppercase; }
            .header-info p { margin: 4px 0 0; font-size: 12px; color: #4b5563; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
            th, td { border: 1px solid #111827; padding: 8px 10px; text-align: left; }
            th { background: #f3f4f6; font-weight: bold; text-transform: uppercase; }
            @media print {
              @page { size: landscape; margin: 10mm; }
              body { padding: 0; }
              .toolbar { display: none; }
            }
          </style>
        </head>
        <body>
          <div class="toolbar">
            <button class="close-btn" onclick="window.close()">Close</button>
            <button class="print-btn" onclick="window.print()">Print</button>
          </div>
          <div class="header-info">
            <h1>${escapeHtml(pageConfig.title)}</h1>
            <p>Generated on ${new Date().toLocaleDateString('en-IN')} | Total Records: ${filteredList.length}</p>
          </div>
          <table>
            <thead>
              <tr>
                <th>Item Name</th>
                <th>Item Code</th>
                <th>Warehouse</th>
                <th>Batch No.</th>
                <th>Mfg Date</th>
                <th>Expiry Date</th>
                <th>Qty</th>
                <th>Valuation</th>
                <th>Min Limit</th>
                <th>Max Limit</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length ? rows : '<tr><td colspan="10" style="text-align: center;">No records found</td></tr>'}
            </tbody>
          </table>
          <script>
            window.onload = () => {
              setTimeout(() => { window.print(); }, 300);
            }
          </script>
        </body>
      </html>
    `)
    win.document.close()
  }

  useEffect(() => { load() }, [load])

  useEffect(() => {
    const handler = (event) => {
      const endpoint = String(event.detail?.endpoint || event.detail?.readEndpoint || event.detail?.url || event.detail?.path || '')
      if (!['/products', '/item-openings', '/purchase-bills', '/grn', '/movements'].some(path => endpoint.includes(path))) return
      if (event.type === RECORDS_MUTATED_EVENT) event.preventDefault()
      load()
    }
    window.addEventListener(RECORDS_MUTATED_EVENT, handler)
    window.addEventListener('nexuserp:mutation', handler)
    return () => {
      window.removeEventListener(RECORDS_MUTATED_EVENT, handler)
      window.removeEventListener('nexuserp:mutation', handler)
    }
  }, [load])

  useEffect(() => {
    if (barcodeModal && selectedProduct && barcodeRef.current) {
      setTimeout(() => {
        try {
          JsBarcode(barcodeRef.current, selectedProduct.barcode, {
            format: 'CODE128', width: 2, height: 60,
            displayValue: true, fontSize: 12, margin: 10
          })
        } catch (e) { console.log(e) }
      }, 100)
    }
  }, [barcodeModal, selectedProduct])

  const pageItems = useMemo(() => (
    normalizedItemType ? items.filter(item => item.itemType === normalizedItemType) : items
  ), [items, normalizedItemType])

  const pageList = useMemo(() => (
    normalizedItemType ? list.filter(product => product.item?.itemType === normalizedItemType) : list
  ), [list, normalizedItemType])

  const printBarcode = () => {
    if (!selectedProduct || !barcodeRef.current) return
    const barcodeMarkup = new XMLSerializer().serializeToString(barcodeRef.current)
    const win = window.open('', '_blank');
    if (!win) return
    win.document.write(`
      <html>
        <head>
          <title>Batch Sticker</title>
          <style>
            body{display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;font-family:Arial,sans-serif;color:#111827;background:#fff}
            .sticker{width:380px;border:2px solid #111827;border-radius:22px;padding:24px;text-align:center}
            h2{margin:0;text-transform:uppercase;font-size:17px;letter-spacing:.04em}
            .meta{margin:8px 0 16px;font-weight:800;color:#64748b;font-size:10px;text-transform:uppercase;letter-spacing:.12em}
            .details{margin-top:18px;display:grid;grid-template-columns:1fr 1fr;gap:8px;text-align:left}
            .box{border:1px solid #e5e7eb;border-radius:12px;padding:8px}
            .label{font-size:8px;font-weight:900;color:#64748b;text-transform:uppercase;letter-spacing:.1em}
            .value{font-size:11px;font-weight:900;text-transform:uppercase;margin-top:3px}
            svg{max-width:100%;height:auto}
            @media print{body{min-height:auto}.sticker{page-break-inside:avoid}}
          </style>
        </head>
        <body>
          <div class="sticker">
            <h2>${escapeHtml(selectedProduct.item?.itemName || 'Stock Item')}</h2>
            <div class="meta">Batch: ${escapeHtml(selectedProduct.batchNo || 'N/A')} | Store: ${escapeHtml(selectedProduct.store?.storeName || 'N/A')}</div>
            ${barcodeMarkup}
            <p style="font-family:monospace;font-weight:900;letter-spacing:4px;font-size:12px;">${escapeHtml(selectedProduct.barcode)}</p>
            <div class="details">
              <div class="box"><div class="label">Quantity</div><div class="value">${escapeHtml(selectedProduct.quantity || 0)} ${escapeHtml(selectedProduct.item?.unit?.unitCode || '')}</div></div>
              <div class="box"><div class="label">Rate</div><div class="value">Rs. ${Number(selectedProduct.rate || 0).toLocaleString()}</div></div>
              <div class="box"><div class="label">MFG</div><div class="value">${escapeHtml(selectedProduct.mfgDate?.slice(0, 10) || 'N/A')}</div></div>
              <div class="box"><div class="label">Expiry</div><div class="value">${escapeHtml(selectedProduct.expDate?.slice(0, 10) || 'N/A')}</div></div>
            </div>
          </div>
          <script>setTimeout(() => { window.print(); window.close(); }, 500);</script>
        </body>
      </html>
    `);
    win.document.close();
  }

  const handleExport = () => {
    const headers = [
      { label: 'SKU CODE', key: 'item.itemCode' },
      { label: 'ITEM NAME', key: 'item.itemName' },
      { label: 'WAREHOUSE', key: 'store.storeName' },
      { label: 'BATCH', key: 'batchNo' },
      { label: 'QUANTITY', key: 'quantity' },
      { label: 'RATE', key: 'rate' }
    ]
    exportToCSV(pageList, pageConfig.title.replace(/[^a-z0-9]+/gi, '_'), headers)
    toast.success('Inventory Ledger Exported')
  }

  const save = async () => {
    const tid = toast.loading(editing ? 'Refining Archive...' : 'Recording New Artifact...')
    try {
      if (editing) await api.put(`/products/${editing}`, form)
      else await api.post('/products', form)
      toast.success('Inventory Synchronized', { id: tid }); setModal(false); load()
    } catch (e) { toast.error(e.response?.data?.message || 'Transaction failure', { id: tid }) }
  }

  const remove = async (product) => {
    if (!confirm(`Delete stock batch ${product.batchNo || product.barcode}?`)) return
    try {
      await api.delete(`/products/${product.id}`)
      toast.success('Stock batch deleted')
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Unable to delete stock batch')
    }
  }

  const filteredList = pageList.filter(p => {
    const query = listSearch.toLowerCase()
    const matchesSearch = !query || [
      p.item?.itemName,
      p.item?.itemCode,
      p.batchNo,
      p.barcode,
      p.store?.storeName,
      p.store?.storeCode
    ].some(value => String(value || '').toLowerCase().includes(query))
    const matchesExcel = recordFilterIds === null || recordFilterIds.includes(p.id)
    const matchesWarehouse = warehouseFilterIds === null || warehouseFilterIds.includes(p.storeId)
    const matchesStockStatus = !stockStatusFilter || getStockState(p) === stockStatusFilter
    return matchesSearch && matchesExcel && matchesWarehouse && matchesStockStatus
  })
  const pagination = useRecordPagination(filteredList, {
    resetKey: JSON.stringify({ listSearch, warehouseFilterIds, recordFilterIds, stockStatusFilter, normalizedItemType })
  })

  const totalMaterialValue = useMemo(() =>
    filteredList.reduce((sum, p) => sum + number(p.quantity) * number(p.rate), 0)
  , [filteredList])

  const activeCount = filteredList.filter(p => number(p.quantity) > 0).length
  const uniqueItemsCount = new Set(filteredList.map(p => p.itemId)).size

  const handleRaiseIndent = (product) => {
    const current = number(product.quantity)
    const minStock = number(product.item?.minStockLevel)
    const maxStock = number(product.item?.maxStockLevel)
    const suggestedQty = Math.max(1, Math.ceil(Math.max(maxStock - current, minStock - current, 1) * 1000) / 1000)
    const productionTypes = new Set(['SEMI_FINISHED', 'FINISHED'])
    const params = new URLSearchParams({
      source: 'artifact',
      stockType: product.item?.itemType || normalizedItemType || 'inventory',
      indentType: productionTypes.has(product.item?.itemType || normalizedItemType) ? 'PRODUCTION' : 'OPEN_INDENT',
      itemId: product.itemId || '',
      itemCode: product.item?.itemCode || '',
      itemName: product.item?.itemName || '',
      currentQty: String(current),
      minStock: String(minStock),
      maxStock: String(maxStock),
      suggestedQty: String(suggestedQty)
    })
    navigate(`/purchase/indent/create?${params.toString()}`)
  }

  return (
    <div className="record-page-shell animate-fade-in pb-4">
      <PageHeader
        title={pageConfig.title}
        subtitle={pageConfig.subtitle}
        icon={<Box size={28} className="text-blue-600" />}
        hidePrint
        actions={<>
          {selectedIds.length > 0 && (
            <button type="button" onClick={handleBulkDelete} className="btn-danger flex items-center gap-2 px-4 py-2">
              <Trash2 size={14} />
              Delete Selected ({selectedIds.length})
            </button>
          )}
          <button type="button" onClick={printReport} className="btn-secondary flex items-center gap-2 px-4 py-2">
            <Printer size={14} />
            Print Report
          </button>
          <ExportButton onClick={handleExport} />
        </>}
      />

      {/* Summary stat cards — suppress AutoRecordStats by using record-auto-stats-grid class */}
      <div className="record-auto-stats-grid grid gap-2" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <div data-tone="blue" className="record-auto-stat-card card min-h-[54px] rounded-xl px-4 py-2.5">
          <div className="flex h-full items-center justify-between gap-3">
            <span className="min-w-0 truncate text-[10px] font-black uppercase tracking-widest">Total Records</span>
            <span className="text-lg font-black text-slate-950 dark:text-white">{filteredList.length}</span>
          </div>
        </div>
        <div data-tone="emerald" className="record-auto-stat-card card min-h-[54px] rounded-xl px-4 py-2.5">
          <div className="flex h-full items-center justify-between gap-3">
            <span className="min-w-0 truncate text-[10px] font-black uppercase tracking-widest">Active (Qty &gt; 0)</span>
            <span className="text-lg font-black text-slate-950 dark:text-white">{activeCount}</span>
          </div>
        </div>
        <div data-tone="cyan" className="record-auto-stat-card card min-h-[54px] rounded-xl px-4 py-2.5">
          <div className="flex h-full items-center justify-between gap-3">
            <span className="min-w-0 truncate text-[10px] font-black uppercase tracking-widest">Unique Items</span>
            <span className="text-lg font-black text-slate-950 dark:text-white">{uniqueItemsCount}</span>
          </div>
        </div>
        <div data-tone="amber" className="record-auto-stat-card card min-h-[54px] rounded-xl px-4 py-2.5">
          <div className="flex h-full items-center justify-between gap-3">
            <span className="min-w-0 truncate text-[10px] font-black uppercase tracking-widest">Total Material Value</span>
            <span className="text-lg font-black text-slate-950 dark:text-white">₹{totalMaterialValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
          </div>
        </div>
      </div>

      <div className="card p-4 bg-white/70 dark:bg-slate-900/70 backdrop-blur-2xl border-slate-200 dark:border-white/5 shadow-xl">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(260px,1fr)_minmax(220px,0.55fr)_minmax(180px,0.45fr)_auto] xl:items-end">
          <RecordSearchFilter
            label="Stock Record Search"
            records={pageList}
            getLabel={p => `${p.item?.itemCode || ''} - ${p.item?.itemName || 'Unknown'} - ${p.batchNo || ''} - ${p.barcode || ''}`}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="All Stock Records"
          />
          <ExcelFilter
            label="Warehouse"
            placeholder="All Warehouses"
            options={stores.map(store => ({ label: `${store.storeCode || ''} ${store.storeName}`.trim(), value: store.id }))}
            value={warehouseFilterIds}
            onChange={setWarehouseFilterIds}
          />
          <ExcelFilter
            label="Stock Status"
            placeholder="All Status"
            options={STOCK_STATUS_OPTIONS}
            value={stockStatusFilter}
            onChange={value => setStockStatusFilter(value || '')}
            multiple={false}
          />
          <button onClick={() => { setListSearch(''); setWarehouseFilterIds(null); setRecordFilterIds(null); setStockStatusFilter(''); }} className="btn-secondary h-[42px] px-7"><RotateCcw size={16} /> Reset</button>
        </div>
      </div>

      {loading ? <Spinner size="lg" /> : (
        <div className="record-table-card card overflow-hidden shadow-2xl">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1100px] text-xs">
              <thead className="table-head">
                <tr>
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      className="rounded border-slate-300 dark:border-white/10 text-blue-600 focus:ring-blue-500"
                      checked={pagination.pageRecords.length > 0 && pagination.pageRecords.every(r => selectedIds.includes(r.id))}
                      onChange={(e) => {
                        if (e.target.checked) {
                          const pageIds = pagination.pageRecords.map(r => r.id)
                          setSelectedIds(prev => Array.from(new Set([...prev, ...pageIds])))
                        } else {
                          const pageIds = pagination.pageRecords.map(r => r.id)
                          setSelectedIds(prev => prev.filter(id => !pageIds.includes(id)))
                        }
                      }}
                    />
                  </th>
                  <th className="table-th">Item Name</th>
                  <th className="table-th">Item Code</th>
                  <th className="table-th">Warehouse</th>
                  <th className="table-th">Batch No.</th>
                  <th className="table-th">Mfg Date</th>
                  <th className="table-th">Expiry Date</th>
                  <th className="table-th">Qty</th>
                  <th className="table-th">Valuation</th>
                  <th className="table-th">Min</th>
                  <th className="table-th">Max</th>
                  <th className="table-th min-w-[130px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                <AnimatePresence>
                  {filteredList.length === 0 ? (
                    <tr><td colSpan={12}><Empty /></td></tr>
                  ) : pagination.pageRecords.map((p, idx) => (
                    <motion.tr
                      key={p.id}
                      data-record-id={p.id}
                      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.02 }}
                      className="group hover:bg-blue-50/40 dark:hover:bg-blue-600/5 transition-all duration-200"
                    >
                      <td className="w-10 px-3 py-2">
                        <input
                          type="checkbox"
                          className="rounded border-slate-300 dark:border-white/10 text-blue-600 focus:ring-blue-500"
                          checked={selectedIds.includes(p.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds(prev => [...prev, p.id])
                            } else {
                              setSelectedIds(prev => prev.filter(id => id !== p.id))
                            }
                          }}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <span className="text-[11px] font-bold text-slate-900 dark:text-white uppercase tracking-tight leading-none">{p.item?.itemName}</span>
                      </td>
                      <td className="px-3 py-2">
                        <span className="text-[10px] font-mono font-black text-blue-600 uppercase tracking-widest">{p.item?.itemCode}</span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-blue-600/10 text-blue-600 flex items-center justify-center flex-shrink-0"><Warehouse size={11} /></div>
                          <span className="text-[10px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-tight">{p.store?.storeName}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 font-bold text-slate-800 dark:text-slate-200 uppercase tracking-tight text-[10px]">
                        {p.batchNo || '—'}
                      </td>
                      <td className="px-3 py-2 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        {p.mfgDate?.slice(0, 10) || 'N/A'}
                      </td>
                      <td className="px-3 py-2 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        {p.expDate?.slice(0, 10) || 'N/A'}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-black text-slate-900 dark:text-white">{p.quantity}</span>
                          <span className="text-[9px] font-black text-slate-400 uppercase bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/5">{p.item?.unit?.unitCode}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 font-bold text-slate-900 dark:text-white text-[10px]">₹ {p.rate?.toLocaleString()}</td>
                      <td className="px-3 py-2 text-[10px] font-bold text-amber-500">
                        {formatNumber(p.item?.minStockLevel, 3)}
                      </td>
                      <td className="px-3 py-2 text-[10px] font-bold text-emerald-500">
                        {formatNumber(p.item?.maxStockLevel, 3)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex justify-end gap-1.5">
                          <button onClick={() => handleRaiseIndent(p)} className="btn-secondary !p-1.5" title="Create Indent From Stock" aria-label="Create Indent From Stock"><ClipboardPlus size={13} /></button>
                          <button onClick={() => { setSelectedProduct(p); setBarcodeModal(true) }} className="btn-secondary !p-1.5" title="Print Batch Sticker" aria-label="Print Batch Sticker"><BarcodeIcon size={13} /></button>
                          <button onClick={() => remove(p)} className="btn-danger-icon !p-1.5" title="Delete Stock Batch" aria-label="Delete Stock Batch"><Trash2 size={13} /></button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={pagination.page}
            totalRecords={pagination.totalRecords}
            pageSize={pagination.pageSize}
            onPageChange={pagination.setPage}
            label="stock records"
          />
        </div>
      )}

      {/* STOCK REGISTRATION MODAL */}
      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Refine Inventory Artifact' : 'Archive New Stock Protocol'} size="lg">
        <div className="flex flex-col h-[70vh]">
          <div className="flex-1 overflow-y-auto custom-scrollbar pr-4 space-y-10">
            <FormRow cols={2}>
              <SearchableSelect
                label="Item Specification *"
                placeholder="Search SKU Code/Name..."
                options={pageItems.map(i => ({ value: i.id, label: `${i.itemCode} — ${i.itemName}`, subLabel: i.itemType }))}
                value={form.itemId}
                onChange={v => setForm(p => ({ ...p, itemId: v }))}
              />
              <SearchableSelect
                label="Target Warehouse Node *"
                placeholder="Select Storage Location..."
                options={stores.map(s => ({ value: s.id, label: s.storeName }))}
                value={form.storeId}
                onChange={v => setForm(p => ({ ...p, storeId: v }))}
              />

            </FormRow>

            {lastBatch && (
              <div className="p-6 bg-blue-600/5 rounded-3xl border border-blue-500/10 grid grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-[10px] font-black text-slate-400 block uppercase tracking-widest">Last Batch No.</span>
                  <span className="font-mono font-black text-slate-900 dark:text-white text-sm">{lastBatch.batchNo || 'GENERIC'}</span>
                </div>
                <div>
                  <span className="text-[10px] font-black text-slate-400 block uppercase tracking-widest">Last Quantity</span>
                  <span className="font-mono font-black text-slate-900 dark:text-white text-sm">{lastBatch.quantity} {lastBatch.item?.unit?.unitCode || ''}</span>
                </div>
                <div>
                  <span className="text-[10px] font-black text-slate-400 block uppercase tracking-widest">Last Rate</span>
                  <span className="font-mono font-black text-slate-900 dark:text-white text-sm">₹ {lastBatch.rate?.toLocaleString()}</span>
                </div>
              </div>
            )}

            <div className="p-10 bg-blue-600/5 rounded-[2.5rem] border border-blue-500/10 space-y-8 shadow-inner">
              <p className="text-[10px] font-black text-blue-600 uppercase tracking-[0.3em] flex items-center gap-3"><Tag size={14} /> Batch Genealogy</p>
              <FormRow cols={3}>
                <div><label className="label">Batch Reference</label><input className="input-field font-black uppercase tracking-widest" value={form.batchNo} onChange={e => set('batchNo', e.target.value.toUpperCase())} /></div>
                <CalendarPicker label="Manufacturing Date" value={form.mfgDate} onChange={v => set('mfgDate', v)} />
                <CalendarPicker label="Expiration Date" value={form.expDate} onChange={v => set('expDate', v)} />
              </FormRow>
            </div>

            <FormRow cols={2}>
              <div><label className="label">Registry Volume *</label><input type="number" className="input-field font-black" value={form.quantity} onChange={e => set('quantity', parseFloat(e.target.value))} /></div>
              <div><label className="label">Acquisition Rate (₹) *</label><div className="relative"><span className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 font-black">₹</span><input type="number" className="input-field pl-10 font-black" value={form.rate} onChange={e => set('rate', parseFloat(e.target.value))} /></div></div>
            </FormRow>

            <div>
              <label className="label">Technical Annotations</label>
              <textarea className="input-field min-h-[120px]" rows={4} value={form.remark} onChange={e => set('remark', e.target.value)} placeholder="Provide contextual annotations for audit trails..." />
            </div>
          </div>

          <div className="shrink-0 flex justify-end gap-4 pt-10 border-t dark:border-white/5 mt-auto">
            <button className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-10" onClick={() => setModal(false)}>Discard</button>
            <button className="btn-primary min-w-[240px] shadow-blue-500/30" onClick={save}>{editing ? 'ARCHIVE REFINEMENTS' : 'AUTHORIZE REGISTRY'}</button>
          </div>

        </div>
      </Modal>

      {/* BARCODE MODAL */}
      <Modal open={barcodeModal} onClose={() => setBarcodeModal(false)} title="Security Asset Tracking" size="sm">
        {selectedProduct && (
          <div className="text-center space-y-10 py-10">
            <div className="space-y-3">
              <div className="w-20 h-20 bg-blue-600/10 text-blue-600 rounded-[2rem] flex items-center justify-center mx-auto mb-6 shadow-2xl shadow-blue-500/10"><BarcodeIcon size={40} /></div>
              <h3 className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-tighter leading-tight">{selectedProduct.item?.itemName}</h3>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">BATCH: {selectedProduct.batchNo || 'GENERIC'} • {selectedProduct.store?.storeName}</p>
            </div>

            <div className="bg-white p-12 rounded-[3rem] border border-slate-100 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.1)] inline-block group">
              <svg ref={barcodeRef} className="mx-auto"></svg>
              <p className="mt-8 font-mono text-sm font-black text-slate-900 tracking-[0.4em]">{selectedProduct.barcode}</p>
            </div>

            <div className="flex flex-col gap-4 max-w-xs mx-auto">
              <button onClick={printBarcode} className="btn-primary py-5 shadow-blue-500/40"><Printer size={18} /> Print Batch Sticker</button>
              <button onClick={() => setBarcodeModal(false)} className="text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-rose-600 transition-colors">Dismiss Surveillance</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
