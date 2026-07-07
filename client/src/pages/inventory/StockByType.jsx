import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import {
  Boxes,
  ClipboardPlus,
  Package,
  PackageCheck,
  ReceiptText,
  RotateCcw,
  Warehouse
} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'
import {
  Badge,
  Empty,
  ExcelFilter,
  ExportButton,
  PageHeader,
  RecordPagination,
  RecordSearchFilter,
  Spinner,
  useRecordPagination
} from '../../components/ui'
import { exportToCSV } from '../../utils/exportUtils'

const PAGE_CONFIG = {
  'raw-material': {
    endpoint: 'raw-material',
    module: 'inventory_raw_stock',
    title: 'Raw Material Stock',
    subtitle: 'Purchase bill, GRN, store, batch, and current raw material availability in one stock view.',
    icon: <Package size={24} className="text-cyan-600 dark:text-cyan-300" />,
    tone: 'cyan',
    filename: 'raw_material_stock'
  },
  'semi-finished': {
    endpoint: 'semi-finished',
    module: 'inventory_semi_finished_stock',
    title: 'Semi Finished Stock',
    subtitle: 'Live semi finished stock across intermediate stores with batch and production movement visibility.',
    icon: <Boxes size={24} className="text-violet-600 dark:text-violet-300" />,
    tone: 'purple',
    filename: 'semi_finished_stock'
  },
  'finished-goods': {
    endpoint: 'finished-goods',
    module: 'inventory_finished_stock',
    title: 'Finished Goods Stock',
    subtitle: 'Finished goods stock ready for dispatch, with store wise quantity and valuation.',
    icon: <PackageCheck size={24} className="text-emerald-600 dark:text-emerald-300" />,
    tone: 'emerald',
    filename: 'finished_goods_stock'
  },
  'other-items': {
    endpoint: 'other-items',
    module: 'inventory_other_stock',
    title: 'Other Items Stock',
    subtitle: 'Consumables, fixed assets, tools, instruments, packing, repair, tooling and scrap stock view.',
    icon: <Warehouse size={24} className="text-orange-600 dark:text-orange-300" />,
    tone: 'amber',
    filename: 'other_items_stock'
  }
}

const STOCK_STATUS_OPTIONS = [
  { label: 'Available Stock', value: 'AVAILABLE' },
  { label: 'Low Stock', value: 'LOW' },
  { label: 'Out Of Stock', value: 'OUT' },
  { label: 'Purchase Billed Only', value: 'BILLED_ONLY' }
]

const OTHER_ITEM_TYPE_OPTIONS = [
  { label: 'Consumable', value: 'CONSUMABLE' },
  { label: 'Fixed Assets', value: 'FIXED_ASSET' },
  { label: 'Tools & Fixtures', value: 'TOOLS_FIXTURES' },
  { label: 'Measurement Instruments', value: 'MEASUREMENT_INSTRUMENT' },
  { label: 'Service Items', value: 'SERVICE_ITEM' },
  { label: 'Packing Material', value: 'PACKING_MATERIAL' },
  { label: 'Repair & Maintenance', value: 'REPAIR_MAINTENANCE' },
  { label: 'CNC Tooling', value: 'CNC_TOOLING' },
  { label: 'VMC Tooling', value: 'VMC_TOOLING' },
  { label: 'Tooling Master', value: 'TOOLING' },
  { label: 'Wastage & Scrap', value: 'WASTAGE_SCRAP' }
]

const storeTypeLabel = {
  RAW_MATERIAL: 'Raw Material Store',
  SEMI_FINISHED_1: 'Semi Finished Store',
  SEMI_FINISHED_2: 'Semi Finished Store',
  FINISHED: 'Finished Goods Store',
  FLOOR: 'Shop Floor Location'
}

const number = (value) => {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) ? parsed : 0
}

const formatNumber = (value, digits = 2) => {
  const parsed = number(value)
  return parsed.toLocaleString('en-IN', {
    maximumFractionDigits: digits,
    minimumFractionDigits: parsed % 1 === 0 ? 0 : Math.min(2, digits)
  })
}

const roundForIndent = (value) => Math.max(1, Math.ceil(number(value) * 1000) / 1000)

const formatMoney = (value) => `Rs. ${number(value).toLocaleString('en-IN', {
  maximumFractionDigits: 2
})}`

const formatDate = (value) => {
  if (!value) return '-'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return '-'
  return parsed.toLocaleDateString('en-IN')
}

const uniqueOptions = (rows, getItems) => {
  const map = new Map()
  rows.forEach(row => {
    getItems(row).forEach(item => {
      if (!item?.value || map.has(item.value)) return
      map.set(item.value, item)
    })
  })
  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label))
}

const getStockState = (row) => {
  const currentQty = number(row.currentQty)
  const minStock = number(row.minStockLevel)
  if (currentQty <= 0 && number(row.purchaseBillQty) > 0) return 'BILLED_ONLY'
  if (currentQty <= 0) return 'OUT'
  if (minStock > 0 && currentQty <= minStock) return 'LOW'
  return 'AVAILABLE'
}

function StatCard({ label, value, hint, icon: Icon, tone = 'cyan' }) {
  const toneClass = {
    cyan: 'text-cyan-600 dark:text-cyan-300',
    emerald: 'text-emerald-600 dark:text-emerald-300',
    amber: 'text-amber-600 dark:text-amber-300',
    purple: 'text-violet-600 dark:text-violet-300',
    rose: 'text-rose-600 dark:text-rose-300'
  }[tone] || 'text-cyan-600 dark:text-cyan-300'

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white/85 px-3 py-2.5 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[10px] font-black uppercase text-slate-500 dark:text-slate-500">{label}</p>
          <p className="mt-0.5 truncate text-base font-black text-slate-950 dark:text-white">{value}</p>
          <p className="sr-only">{hint}</p>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white/90 shadow-sm dark:border-white/10 dark:bg-white/5">
          <Icon className={`h-4 w-4 ${toneClass}`} />
        </div>
      </div>
    </div>
  )
}

export default function StockByType({ type = 'raw-material' }) {
  const config = PAGE_CONFIG[type] || PAGE_CONFIG['raw-material']
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [storeFilterIds, setStoreFilterIds] = useState(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [itemTypeFilter, setItemTypeFilter] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const response = await api.get(`/stock-summary/${config.endpoint}`)
      setRows(response.data?.data || [])
      setMeta(response.data?.meta || null)
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || 'Stock load failed')
    } finally {
      setLoading(false)
    }
  }, [config.endpoint])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const handler = (event) => {
      const url = String(event.detail?.url || '')
      if (['/products', '/item-openings', '/purchase-bills', '/grn', '/movements', '/manufacturing'].some(path => url.includes(path))) {
        load()
      }
    }
    window.addEventListener('nexuserp:mutation', handler)
    return () => window.removeEventListener('nexuserp:mutation', handler)
  }, [load])

  const storeOptions = useMemo(() => uniqueOptions(rows, row => (
    (row.stores || []).map(store => ({
      value: store.id,
      label: `${store.storeName}${store.storeType ? ` - ${storeTypeLabel[store.storeType] || store.storeType.replaceAll('_', ' ')}` : ''}`
    }))
  )), [rows])

  const filteredRows = useMemo(() => rows.filter(row => {
    const matchesRecord = recordFilterIds === null || recordFilterIds.includes(row.id)
    const matchesStore = storeFilterIds === null || (row.stores || []).some(store => storeFilterIds.includes(store.id))
    const matchesStatus = !statusFilter || getStockState(row) === statusFilter
    const matchesItemType = !itemTypeFilter || row.itemType === itemTypeFilter
    return matchesRecord && matchesStore && matchesStatus && matchesItemType
  }), [rows, recordFilterIds, storeFilterIds, statusFilter, itemTypeFilter])

  const totals = useMemo(() => filteredRows.reduce((acc, row) => {
    acc.totalSkus += 1
    acc.currentQty += number(row.currentQty)
    acc.stockValue += number(row.stockValue)
    acc.purchaseBillQty += number(row.purchaseBillQty)
    acc.purchaseBillValue += number(row.purchaseBillValue)
    acc.batchCount += number(row.batchCount)
    row.stores?.forEach(store => acc.stores.add(store.id))
    return acc
  }, {
    totalSkus: 0,
    currentQty: 0,
    stockValue: 0,
    purchaseBillQty: 0,
    purchaseBillValue: 0,
    batchCount: 0,
    stores: new Set()
  }), [filteredRows])

  const pagination = useRecordPagination(filteredRows, {
    resetKey: JSON.stringify({ type, recordFilterIds, storeFilterIds, statusFilter })
  })

  const resetFilters = () => {
    setRecordFilterIds(null)
    setStoreFilterIds(null)
    setStatusFilter('')
    setItemTypeFilter('')
  }

  const handleExport = () => {
    if (!filteredRows.length) {
      toast.error('Export ke liye stock records nahi mile')
      return
    }
    exportToCSV(filteredRows, config.filename, [
      { label: 'Item Code', key: 'itemCode' },
      { label: 'Item Name', key: 'itemName' },
      { label: 'Current Qty', key: 'currentQty' },
      { label: 'Unit', key: 'unitCode' },
      { label: 'Minimum Stock', key: 'minStockLevel' },
      { label: 'Maximum Stock', key: 'maxStockLevel' },
      { label: 'Stock Value', key: 'stockValue' },
      { label: 'Average Rate', key: 'averageRate' },
      { label: 'Purchase Bill Qty', key: 'purchaseBillQty' },
      { label: 'Purchase Bill Value', key: 'purchaseBillValue' },
      { label: 'Purchase Bill Count', key: 'purchaseBillCount' },
      { label: 'Batch Count', key: 'batchCount' },
      { label: 'Store Count', key: 'storeCount' },
      { label: 'Last Purchase Bill', key: 'lastPurchaseBillNo' },
      { label: 'Last Vendor', key: 'lastVendor' }
    ])
    toast.success(`${config.title} exported`)
  }

  const getSuggestedIndentQty = (row) => {
    const current = number(row.currentQty)
    const minStock = number(row.minStockLevel)
    const maxStock = number(row.maxStockLevel)
    if (maxStock > current) return roundForIndent(maxStock - current)
    if (minStock > current) return roundForIndent(minStock - current)
    return 1
  }

  const handleRaiseIndent = (row) => {
    const params = new URLSearchParams({
      source: 'stock',
      stockType: config.endpoint,
      indentType: type === 'raw-material' ? 'OPEN_INDENT' : 'PRODUCTION',
      itemId: row.itemId || row.id,
      itemCode: row.itemCode || '',
      itemName: row.itemName || '',
      currentQty: String(number(row.currentQty)),
      minStock: String(number(row.minStockLevel)),
      maxStock: String(number(row.maxStockLevel)),
      suggestedQty: String(getSuggestedIndentQty(row))
    })
    navigate(`/purchase/indent/create?${params.toString()}`)
  }

  const pageLabel = meta?.label || config.title

  return (
    <div className="record-page-shell animate-fade-in pb-4">
      <PageHeader
        title={pageLabel}
        subtitle={config.subtitle}
        icon={config.icon}
        actions={(
          <>
            <ExportButton onClick={handleExport} moduleName={config.module} />
            <button type="button" onClick={load} className="btn-secondary px-4">
              <RotateCcw size={14} />
              Refresh
            </button>
          </>
        )}
      />

      <section className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total SKUs" value={formatNumber(totals.totalSkus, 0)} hint="stock items" icon={Boxes} tone={config.tone} />
        <StatCard label="Current Stock" value={formatNumber(totals.currentQty, 3)} hint="available quantity" icon={PackageCheck} tone="emerald" />
        <StatCard label="Stock Value" value={formatMoney(totals.stockValue)} hint="current valuation" icon={ReceiptText} tone="amber" />
        <StatCard label="Stores / Batches" value={`${formatNumber(totals.stores.size, 0)} / ${formatNumber(totals.batchCount, 0)}`} hint="locations and lots" icon={Warehouse} tone="purple" />
      </section>

      <section className="rounded-[24px] border border-slate-200/80 bg-white/85 p-4 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(260px,1fr)_minmax(220px,0.7fr)_minmax(220px,0.6fr)_auto] xl:items-end">
          <RecordSearchFilter
            label={`${config.title} Search`}
            records={rows}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="All Stock Records"
            getLabel={row => `${row.itemCode} - ${row.itemName} - ${row.unitCode || ''}`}
          />
          {type === 'other-items' ? (
            <ExcelFilter
              label="Item Category"
              options={OTHER_ITEM_TYPE_OPTIONS}
              value={itemTypeFilter}
              onChange={setItemTypeFilter}
              placeholder="All Categories"
              multiple={false}
            />
          ) : (
            <ExcelFilter
              label="Store"
              options={storeOptions}
              value={storeFilterIds}
              onChange={setStoreFilterIds}
              placeholder="All Stores"
            />
          )}
          <ExcelFilter
            label="Stock Status"
            options={STOCK_STATUS_OPTIONS}
            value={statusFilter}
            onChange={setStatusFilter}
            placeholder="All Status"
            multiple={false}
          />
          <button type="button" onClick={resetFilters} className="btn-secondary h-[42px] px-7">
            <RotateCcw size={14} />
            Reset
          </button>
        </div>
      </section>

      {loading ? (
        <Spinner size="lg" />
      ) : (
        <section className="record-table-card overflow-hidden rounded-[20px] border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1180px]">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Item / SKU</th>
                  <th className="table-th">Current Stock</th>
                  <th className="table-th">Min / Max</th>
                  <th className="table-th">Purchase Bills</th>
                  <th className="table-th">Stores / Batches</th>
                  <th className="table-th">Valuation</th>
                  <th className="table-th">Last Source</th>
                  <th className="table-th sticky right-0 z-30 w-20 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                <AnimatePresence>
                  {!pagination.pageRecords.length ? (
                    <tr>
                      <td colSpan={8} className="p-4">
                        <Empty message="Stock records nahi mile" />
                      </td>
                    </tr>
                  ) : pagination.pageRecords.map((row, index) => {
                    const state = getStockState(row)
                    return (
                      <motion.tr
                        key={row.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ delay: index * 0.015 }}
                        className="group transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.03]"
                      >
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50 text-cyan-600 dark:border-white/10 dark:bg-white/5 dark:text-cyan-300">
                              <Package size={18} />
                            </div>
                            <div className="min-w-0">
                               <p className="truncate text-sm font-black uppercase text-slate-950 dark:text-white">{row.itemName}</p>
                               <p className="mt-1 text-[10px] font-black uppercase tracking-wider text-blue-600 dark:text-cyan-300">{row.itemCode || 'NO CODE'}</p>
                               {type === 'other-items' && row.itemType && (
                                 <p className="mt-0.5 text-[9px] font-black uppercase tracking-widest text-orange-500 dark:text-orange-400">{OTHER_ITEM_TYPE_OPTIONS.find(o => o.value === row.itemType)?.label || row.itemType.replaceAll('_', ' ')}</p>
                               )}
                             </div>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-lg font-black text-slate-950 dark:text-white">{formatNumber(row.currentQty, 3)}</span>
                              <span className="rounded-full border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[10px] font-black uppercase text-slate-500 dark:border-white/10 dark:bg-white/5">{row.unitCode || 'UNIT'}</span>
                            </div>
                            <Badge status={state === 'AVAILABLE' ? 'APPROVED' : state === 'OUT' ? 'REJECTED' : 'PENDING'}>
                              {STOCK_STATUS_OPTIONS.find(item => item.value === state)?.label || state}
                            </Badge>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className="grid min-w-[150px] grid-cols-2 gap-2">
                            <div className="rounded-2xl border border-amber-400/20 bg-amber-400/10 px-3 py-2">
                              <p className="text-[9px] font-black uppercase tracking-widest text-amber-500">Min</p>
                              <p className="mt-1 text-sm font-black text-slate-950 dark:text-white">{formatNumber(row.minStockLevel, 3)}</p>
                            </div>
                            <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-2">
                              <p className="text-[9px] font-black uppercase tracking-widest text-emerald-500">Max</p>
                              <p className="mt-1 text-sm font-black text-slate-950 dark:text-white">{formatNumber(row.maxStockLevel, 3)}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className="space-y-1">
                            <p className="text-sm font-black text-slate-950 dark:text-white">{formatNumber(row.purchaseBillQty, 3)} {row.unitCode || ''}</p>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{row.purchaseBillCount || 0} bills - {formatMoney(row.purchaseBillValue)}</p>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className="flex flex-wrap gap-2">
                            {(row.stores || []).slice(0, 3).map(store => (
                              <span key={store.id} className="rounded-full border border-slate-200/80 bg-slate-50 px-3 py-1 text-[10px] font-black uppercase text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                                {store.storeName}: {formatNumber(store.quantity, 3)}
                              </span>
                            ))}
                            {(row.stores || []).length > 3 && (
                              <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-black text-slate-500 dark:bg-white/10">+{row.stores.length - 3}</span>
                            )}
                          </div>
                          <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">{row.batchCount || 0} batches</p>
                        </td>
                        <td className="px-6 py-5">
                          <div className="space-y-1">
                            <p className="text-sm font-black text-slate-950 dark:text-white">{formatMoney(row.stockValue)}</p>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Avg {formatMoney(row.averageRate)}</p>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className="space-y-1">
                            <p className="text-xs font-black uppercase text-slate-900 dark:text-white">{row.lastPurchaseBillNo || row.batches?.[0]?.barcode || 'Stock Ledger'}</p>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{row.lastVendor || row.batches?.[0]?.storeName || 'Inventory'}</p>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{formatDate(row.lastPurchaseBillAt || row.lastReceiptDate)}</p>
                          </div>
                        </td>
                        <td className="sticky right-0 z-10 bg-white/95 px-4 py-4 text-center shadow-[-18px_0_30px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95">
                          <button
                            type="button"
                            onClick={() => handleRaiseIndent(row)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/10 text-blue-600 transition hover:bg-blue-600 hover:text-white dark:text-cyan-200"
                            title="Create indent"
                            aria-label="Create indent"
                          >
                            <ClipboardPlus size={15} />
                          </button>
                        </td>
                      </motion.tr>
                    )
                  })}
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
        </section>
      )}

    </div>
  )
}
