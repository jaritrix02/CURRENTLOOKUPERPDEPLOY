import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Boxes,
  CalendarDays,
  Factory,
  Layers3,
  Package,
  PackageCheck,
  PackagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Warehouse
} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'
import {
  Badge,
  CalendarPicker,
  Empty,
  ExcelFilter,
  ExportButton,
  Modal,
  PageHeader,
  RECORDS_MUTATED_EVENT,
  RecordPagination,
  RecordSearchFilter,
  SearchableSelect,
  Spinner,
  useRecordPagination
} from '../../components/ui'
import { exportToCSV } from '../../utils/exportUtils'

const today = () => new Date().toISOString().slice(0, 10)

const CATEGORY_OPTIONS = [
  {
    value: 'RAW_MATERIAL',
    label: 'Raw Material',
    itemTypes: ['RAW_MATERIAL'],
    storeTypes: ['RAW_MATERIAL'],
    tone: 'cyan',
    icon: PackagePlus
  },
  {
    value: 'SEMI_FINISHED',
    label: 'Semi Finished',
    itemTypes: ['SEMI_FINISHED'],
    storeTypes: ['SEMI_FINISHED_1'],
    tone: 'violet',
    icon: Boxes
  },
  {
    value: 'FLOOR',
    label: 'Floor Stock',
    itemTypes: ['RAW_MATERIAL', 'SEMI_FINISHED'],
    storeTypes: ['FLOOR'],
    tone: 'amber',
    icon: Factory
  },
  {
    value: 'FINISHED_GOODS',
    label: 'Finished Goods',
    itemTypes: ['FINISHED'],
    storeTypes: ['FINISHED'],
    tone: 'emerald',
    icon: PackageCheck
  }
]

const storeTypeLabel = {
  RAW_MATERIAL: 'Raw Material Store',
  SEMI_FINISHED_1: 'Semi Finished Store',
  SEMI_FINISHED_2: 'Semi Finished Store',
  FINISHED: 'Finished Goods Store',
  FLOOR: 'Shop Floor Location'
}

const blankForm = (category = 'RAW_MATERIAL') => ({
  category,
  itemId: '',
  storeId: '',
  floorLocation: '',
  batchNo: '',
  quantity: '',
  rate: '',
  openingDate: today(),
  remark: ''
})

const categoryByKey = new Map(CATEGORY_OPTIONS.map(item => [item.value, item]))
const formatNumber = (value, digits = 2) => Number(value || 0).toLocaleString('en-IN', {
  maximumFractionDigits: digits,
  minimumFractionDigits: 0
})
const formatMoney = (value) => `Rs. ${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const formatDate = (value) => {
  if (!value) return '-'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return '-'
  return parsed.toLocaleDateString('en-IN')
}

function StatCard({ label, value, hint, icon: Icon, tone = 'cyan' }) {
  const toneClass = {
    cyan: 'text-cyan-600 dark:text-cyan-300',
    violet: 'text-violet-600 dark:text-violet-300',
    amber: 'text-amber-600 dark:text-amber-300',
    emerald: 'text-emerald-600 dark:text-emerald-300',
    rose: 'text-rose-600 dark:text-rose-300'
  }[tone] || 'text-cyan-600 dark:text-cyan-300'

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white/90 px-3 py-2.5 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[10px] font-black uppercase text-slate-500 dark:text-slate-500">{label}</p>
          <p className="mt-0.5 truncate text-base font-black text-slate-950 dark:text-white">{value}</p>
          <p className="sr-only">{hint}</p>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 dark:border-white/10 dark:bg-white/5">
          <Icon className={`h-4 w-4 ${toneClass}`} />
        </div>
      </div>
    </div>
  )
}

export default function ItemOpening({ floorOnly = false }) {
  const initialCategory = floorOnly ? 'FLOOR' : 'RAW_MATERIAL'
  const [openings, setOpenings] = useState([])
  const [items, setItems] = useState([])
  const [stores, setStores] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [editingOpening, setEditingOpening] = useState(null)
  const [form, setForm] = useState(blankForm(initialCategory))
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [categoryFilter, setCategoryFilter] = useState(floorOnly ? 'FLOOR' : '')
  const [storeFilterIds, setStoreFilterIds] = useState(null)

  const pageTitle = floorOnly ? 'Floor Stock Opening' : 'Item Opening Stock'
  const pageSubtitle = floorOnly
    ? 'Shop floor par pade raw material aur semi finished stock ki controlled opening entry.'
    : 'Raw, semi finished, floor, aur finished goods opening stock ko ek central register se add karein.'
  const pageIcon = floorOnly
    ? <Factory size={24} className="text-amber-600 dark:text-amber-300" />
    : <PackagePlus size={24} className="text-cyan-600 dark:text-cyan-300" />

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [openingRes, itemRes, storeRes] = await Promise.all([
        api.get('/item-openings', { params: floorOnly ? { category: 'FLOOR' } : {} }),
        api.get('/items'),
        api.get('/stores')
      ])
      setOpenings(openingRes.data?.data || [])
      setItems(itemRes.data?.data || [])
      setStores(storeRes.data?.data || [])
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || 'Opening stock load nahi ho paaya')
    } finally {
      setLoading(false)
    }
  }, [floorOnly])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const handler = (event) => {
      const url = String(event.detail?.url || '')
      if (url.includes('/item-openings') || url.includes('/products') || url.includes('/movements')) load()
    }
    window.addEventListener('nexuserp:mutation', handler)
    return () => window.removeEventListener('nexuserp:mutation', handler)
  }, [load])

  useEffect(() => {
    const handler = (event) => {
      const endpoint = String(event.detail?.endpoint || event.detail?.readEndpoint || '')
      if (!endpoint.includes('/item-openings')) return
      event.preventDefault()
      load()
    }
    window.addEventListener(RECORDS_MUTATED_EVENT, handler)
    return () => window.removeEventListener(RECORDS_MUTATED_EVENT, handler)
  }, [load])

  const setField = (key, value) => setForm(prev => ({ ...prev, [key]: value }))

  const selectedCategory = categoryByKey.get(form.category) || categoryByKey.get(initialCategory)
  const selectedItem = items.find(item => item.id === form.itemId)

  const categoryOptions = useMemo(() => (
    floorOnly ? CATEGORY_OPTIONS.filter(item => item.value === 'FLOOR') : CATEGORY_OPTIONS
  ), [floorOnly])

  const itemOptions = useMemo(() => (
    items
      .filter(item => selectedCategory.itemTypes.includes(item.itemType))
      .map(item => ({
        value: item.id,
        label: `${item.itemCode} - ${item.itemName}`,
        subLabel: `${item.itemType?.replaceAll('_', ' ')}${item.unit?.unitCode ? ` / ${item.unit.unitCode}` : ''}`
      }))
  ), [items, selectedCategory])

  const storeOptions = useMemo(() => (
    stores
      .filter(store => selectedCategory.storeTypes.includes(store.storeType))
      .map(store => ({
        value: store.id,
        label: `${store.storeName}${store.floorLocation ? ` - ${store.floorLocation}` : ''}`,
        subLabel: storeTypeLabel[store.storeType] || store.storeType?.replaceAll('_', ' ')
      }))
  ), [stores, selectedCategory])

  const listStoreOptions = useMemo(() => {
    const map = new Map()
    openings.forEach(opening => {
      if (!opening.storeId || map.has(opening.storeId)) return
      map.set(opening.storeId, {
        value: opening.storeId,
        label: `${opening.store?.storeName || 'Store'}${opening.store?.floorLocation ? ` - ${opening.store.floorLocation}` : ''}`
      })
    })
    return Array.from(map.values())
  }, [openings])

  useEffect(() => {
    if (form.itemId && !itemOptions.some(item => item.value === form.itemId)) setField('itemId', '')
    if (form.storeId && !storeOptions.some(store => store.value === form.storeId)) setField('storeId', '')
  }, [form.category, form.itemId, form.storeId, itemOptions, storeOptions])

  const filteredOpenings = useMemo(() => openings.filter(opening => {
    const matchesRecord = recordFilterIds === null || recordFilterIds.includes(opening.id)
    const matchesCategory = !categoryFilter || opening.category === categoryFilter
    const matchesStore = storeFilterIds === null || storeFilterIds.includes(opening.storeId)
    return matchesRecord && matchesCategory && matchesStore
  }), [openings, recordFilterIds, categoryFilter, storeFilterIds])

  const totals = useMemo(() => filteredOpenings.reduce((acc, opening) => {
    const quantity = Number(opening.quantity || 0)
    const rate = Number(opening.rate || 0)
    acc.records += 1
    acc.quantity += quantity
    acc.value += quantity * rate
    acc.items.add(opening.itemId)
    acc.stores.add(opening.storeId)
    return acc
  }, {
    records: 0,
    quantity: 0,
    value: 0,
    items: new Set(),
    stores: new Set()
  }), [filteredOpenings])

  const pagination = useRecordPagination(filteredOpenings, {
    resetKey: JSON.stringify({ floorOnly, recordFilterIds, categoryFilter, storeFilterIds })
  })

  const resetFilters = () => {
    setRecordFilterIds(null)
    setStoreFilterIds(null)
    setCategoryFilter(floorOnly ? 'FLOOR' : '')
  }

  const openCreate = () => {
    setEditingOpening(null)
    setForm(blankForm(initialCategory))
    setModal(true)
  }

  const openEdit = (opening) => {
    setEditingOpening(opening)
    setForm({
      category: opening.category || initialCategory,
      itemId: opening.itemId || '',
      storeId: opening.storeId || '',
      floorLocation: opening.store?.floorLocation || '',
      batchNo: opening.batchNo || '',
      quantity: opening.quantity ?? '',
      rate: opening.rate ?? '',
      openingDate: opening.openingDate ? String(opening.openingDate).slice(0, 10) : today(),
      remark: opening.remark || ''
    })
    setModal(true)
  }

  const closeModal = () => {
    setModal(false)
    setEditingOpening(null)
    setForm(blankForm(initialCategory))
  }

  const save = async () => {
    const quantity = Number(form.quantity || 0)
    if (!form.itemId) {
      toast.error('Item select karein')
      return
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      toast.error('Opening quantity zero se greater honi chahiye')
      return
    }

    const tid = toast.loading('Opening stock save ho raha hai...')
    try {
      const payload = {
        ...form,
        quantity,
        rate: Number(form.rate || 0)
      }
      if (editingOpening?.id) {
        await api.put(`/item-openings/${editingOpening.id}`, payload)
        toast.success('Opening stock updated', { id: tid })
      } else {
        await api.post('/item-openings', payload)
        toast.success('Opening stock added', { id: tid })
      }
      closeModal()
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || 'Opening stock save nahi ho paaya', { id: tid })
    }
  }

  const remove = async (opening) => {
    if (!confirm(`Opening ${opening.openingNo} delete karke stock reverse karna hai?`)) return
    const tid = toast.loading('Opening stock reverse ho raha hai...')
    try {
      await api.delete(`/item-openings/${opening.id}`)
      toast.success('Opening stock reversed', { id: tid })
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || 'Opening delete nahi ho paaya', { id: tid })
    }
  }

  const handleExport = () => {
    if (!filteredOpenings.length) {
      toast.error('Export ke liye records nahi mile')
      return
    }
    exportToCSV(filteredOpenings, floorOnly ? 'floor_stock_opening' : 'item_opening_stock', [
      { label: 'Opening No', key: 'openingNo' },
      { label: 'Category', key: 'category' },
      { label: 'Item Code', key: 'item.itemCode' },
      { label: 'Item Name', key: 'item.itemName' },
      { label: 'Store', key: 'store.storeName' },
      { label: 'Floor Location', key: 'store.floorLocation' },
      { label: 'Quantity', key: 'quantity' },
      { label: 'Rate', key: 'rate' },
      { label: 'Batch No', key: 'batchNo' },
      { label: 'Opening Date', key: 'openingDate' },
      { label: 'Remark', key: 'remark' }
    ])
    toast.success('Opening stock exported')
  }

  return (
    <div className="item-opening-page record-page-shell animate-fade-in">
      <PageHeader
        title={pageTitle}
        subtitle={pageSubtitle}
        icon={pageIcon}
        actions={(
          <>
            <ExportButton onClick={handleExport} moduleName={floorOnly ? 'inventory_floor_stock' : 'inventory_item_opening'} />
            <button type="button" onClick={load} className="btn-secondary px-4">
              <RotateCcw size={14} />
              Refresh
            </button>
            <button type="button" onClick={openCreate} className="btn-primary px-5">
              <Plus size={16} />
              {floorOnly ? 'Add Floor Stock' : 'Add Opening'}
            </button>
          </>
        )}
      />

      <section className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Opening Records" value={formatNumber(totals.records, 0)} hint="registered openings" icon={Layers3} tone="cyan" />
        <StatCard label="Total Quantity" value={formatNumber(totals.quantity, 3)} hint="opening stock units" icon={Package} tone="emerald" />
        <StatCard label="Stock Value" value={formatMoney(totals.value)} hint="opening valuation" icon={PackageCheck} tone="amber" />
        <StatCard label="Items / Stores" value={`${formatNumber(totals.items.size, 0)} / ${formatNumber(totals.stores.size, 0)}`} hint="linked locations" icon={Warehouse} tone="violet" />
      </section>

      <section className="rounded-[24px] border border-slate-200/80 bg-white/85 p-4 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(260px,1fr)_minmax(210px,0.55fr)_minmax(220px,0.65fr)_auto] xl:items-end">
          <RecordSearchFilter
            label="Opening Search"
            records={openings}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="All Opening Records"
            getLabel={opening => `${opening.openingNo} - ${opening.item?.itemCode || ''} - ${opening.item?.itemName || ''} - ${opening.store?.storeName || ''}`}
          />
          {!floorOnly && (
            <ExcelFilter
              label="Category"
              options={CATEGORY_OPTIONS.map(item => ({ label: item.label, value: item.value }))}
              value={categoryFilter}
              onChange={setCategoryFilter}
              placeholder="All Category"
              multiple={false}
            />
          )}
          <ExcelFilter
            label="Store / Floor"
            options={listStoreOptions}
            value={storeFilterIds}
            onChange={setStoreFilterIds}
            placeholder="All Stores"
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
        <section className="record-table-card overflow-hidden rounded-[26px] border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
          <div className="custom-scrollbar overflow-x-auto">
            <table className="w-full min-w-[1180px]">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Opening Identity</th>
                  <th className="table-th">Category</th>
                  <th className="table-th">Item</th>
                  <th className="table-th">Store / Floor</th>
                  <th className="table-th">Quantity</th>
                  <th className="table-th">Valuation</th>
                  <th className="table-th">Batch / Date</th>
                  <th className="table-th sticky right-0 z-30 min-w-[126px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                <AnimatePresence>
                  {!pagination.pageRecords.length ? (
                    <tr>
                      <td colSpan={8} className="p-4">
                        <Empty message="Opening stock records nahi mile" />
                      </td>
                    </tr>
                  ) : pagination.pageRecords.map((opening, index) => {
                    const category = categoryByKey.get(opening.category) || CATEGORY_OPTIONS[0]
                    const Icon = category.icon
                    const value = Number(opening.quantity || 0) * Number(opening.rate || 0)
                    return (
                      <motion.tr
                        key={opening.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ delay: index * 0.015 }}
                        className="group transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.03]"
                      >
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50 text-cyan-600 dark:border-white/10 dark:bg-white/5 dark:text-cyan-300">
                              <Icon size={18} />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-black uppercase text-slate-950 dark:text-white">{opening.openingNo}</p>
                              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Created {formatDate(opening.createdAt)}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <Badge variant={category.tone}>{category.label}</Badge>
                        </td>
                        <td className="px-6 py-5">
                          <p className="truncate text-xs font-black uppercase text-slate-950 dark:text-white">{opening.item?.itemName || '-'}</p>
                          <p className="mt-1 text-[10px] font-black uppercase tracking-wider text-blue-600 dark:text-cyan-300">{opening.item?.itemCode || 'NO CODE'} / {opening.item?.unit?.unitCode || 'UNIT'}</p>
                        </td>
                        <td className="px-6 py-5">
                          <p className="truncate text-xs font-black uppercase text-slate-950 dark:text-white">{opening.store?.storeName || '-'}</p>
                          <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{opening.store?.floorLocation || opening.store?.storeType?.replaceAll('_', ' ') || 'Location'}</p>
                        </td>
                        <td className="px-6 py-5">
                          <p className="text-lg font-black text-slate-950 dark:text-white">{formatNumber(opening.quantity, 3)}</p>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{opening.item?.unit?.unitCode || 'units'}</p>
                        </td>
                        <td className="px-6 py-5">
                          <p className="text-xs font-black uppercase text-slate-950 dark:text-white">{formatMoney(value)}</p>
                          <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Rate {formatMoney(opening.rate)}</p>
                        </td>
                        <td className="px-6 py-5">
                          <p className="truncate text-xs font-black uppercase text-slate-950 dark:text-white">{opening.batchNo || 'No Batch'}</p>
                          <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{formatDate(opening.openingDate)}</p>
                        </td>
                        <td className="sticky right-0 z-10 bg-white/95 px-5 py-5 text-right shadow-[-14px_0_24px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95 dark:shadow-[-14px_0_28px_rgba(0,0,0,0.28)]">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEdit(opening)}
                              className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-blue-200/80 bg-blue-50 text-blue-600 transition-all hover:bg-blue-600 hover:text-white dark:border-cyan-400/20 dark:bg-cyan-500/10 dark:text-cyan-300"
                              title="Edit opening stock"
                              aria-label="Edit opening stock"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(opening)}
                              className="btn-danger-icon"
                              title="Delete and reverse opening stock"
                              aria-label="Delete and reverse opening stock"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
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
            label="opening records"
          />
        </section>
      )}

      <Modal open={modal} onClose={closeModal} title={editingOpening ? (floorOnly ? 'Edit Floor Stock Opening' : 'Edit Item Opening Stock') : (floorOnly ? 'Register Floor Stock Opening' : 'Register Item Opening Stock')} size="lg">
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <SearchableSelect
              label="Opening Category *"
              options={categoryOptions.map(item => ({ value: item.value, label: item.label }))}
              value={form.category}
              onChange={value => setForm(prev => ({
                ...blankForm(value),
                openingDate: prev.openingDate,
                remark: prev.remark
              }))}
              disabled={floorOnly}
            />
            <CalendarPicker label="Opening Date *" value={form.openingDate} onChange={value => setField('openingDate', value)} />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <SearchableSelect
              label="Item *"
              placeholder="Search item code or name..."
              options={itemOptions}
              value={form.itemId}
              onChange={value => setField('itemId', value)}
            />
            <SearchableSelect
              label={form.category === 'FLOOR' ? 'Floor Store / Location' : 'Store'}
              placeholder="Auto create if blank..."
              options={storeOptions}
              value={form.storeId}
              onChange={value => setField('storeId', value)}
            />
          </div>

          {form.category === 'FLOOR' && (
            <div>
              <label className="label">Floor Location</label>
              <input
                className="input-field font-black uppercase"
                value={form.floorLocation}
                onChange={event => setField('floorLocation', event.target.value.toUpperCase())}
                placeholder="E.G. MIXING FLOOR A / ROLLING FLOOR"
              />
              <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-500">
                Agar floor store select nahi hai to is location se floor store auto create hoga.
              </p>
            </div>
          )}

          <div className="rounded-[24px] border border-slate-200/80 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="mb-4 flex items-center gap-2">
              <CalendarDays size={15} className="text-cyan-500" />
              <p className="text-[10px] font-black uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Stock Quantity & Batch</p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="label">Opening Quantity *</label>
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  className="input-field font-black"
                  value={form.quantity}
                  onChange={event => setField('quantity', event.target.value)}
                  placeholder="0"
                />
              </div>
              <div>
                <label className="label">Opening Rate</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="input-field font-black"
                  value={form.rate}
                  onChange={event => setField('rate', event.target.value)}
                  placeholder="0"
                />
              </div>
              <div>
                <label className="label">Batch No</label>
                <input
                  className="input-field font-black uppercase"
                  value={form.batchNo}
                  onChange={event => setField('batchNo', event.target.value.toUpperCase())}
                  placeholder={selectedItem?.batchNumberEnabled === false ? 'Optional' : 'Auto if blank'}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="label">Remark</label>
            <textarea
              className="input-field min-h-[110px]"
              value={form.remark}
              onChange={event => setField('remark', event.target.value)}
              placeholder="Opening stock reason, physical count reference, floor note..."
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200/80 pt-6 dark:border-white/10">
            <button type="button" className="px-8 text-xs font-black uppercase tracking-widest text-slate-500 hover:text-slate-950 dark:hover:text-white" onClick={closeModal}>
              Discard
            </button>
            <button type="button" className="btn-primary min-w-[210px]" onClick={save}>
              {editingOpening ? 'Update Opening Stock' : 'Save Opening Stock'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
