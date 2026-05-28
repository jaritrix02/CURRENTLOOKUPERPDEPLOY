import { useEffect, useState, useMemo, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  ArrowLeftRight, Plus, Search, RotateCcw, 
  Warehouse, ArrowUpRight, ArrowDownLeft, 
  FileText, Activity, Info, X
} from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, Badge, PageHeader, Spinner, Empty, FormRow, SearchableSelect, RecordSearchFilter, RecordPagination, useRecordPagination, ExcelFilter } from '../../components/ui'

const movementOptions = [
  { label: 'IN - Intake Receipt', value: 'IN' },
  { label: 'OUT - Dispatch Issue', value: 'OUT' },
  { label: 'TRANSFER - Store Reallocation', value: 'TRANSFER' }
]

const formatQty = (value) => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 })

export default function StockMovements({ mode = '' }) {
  const pageMovementType = ['IN', 'OUT'].includes(String(mode || '').toUpperCase()) ? String(mode).toUpperCase() : ''
  const blankMovement = { productId:'', itemId:'', movementType: pageMovementType || 'IN', quantity:0, fromStoreId:'', toStoreId:'', remark:'' }
  const [list, setList]     = useState([])
  const [products, setProducts] = useState([])
  const [stores, setStores]   = useState([])
  const [productionDemandLines, setProductionDemandLines] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal]     = useState(false)
  const [form, setForm]       = useState(blankMovement)
  const [issueLines, setIssueLines] = useState([])
  
  const [listSearch, setListSearch] = useState('')
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [typeFilter, setTypeFilter] = useState('')
  const [itemFilterIds, setItemFilterIds] = useState(null)
  const [storeFilterIds, setStoreFilterIds] = useState(null)

  const load = () => {
    setLoading(true)
    Promise.all([
      api.get('/movements', pageMovementType && pageMovementType !== 'OUT' ? { params: { type: pageMovementType } } : undefined),
      api.get('/products'),
      api.get('/stores'),
      pageMovementType === 'OUT' ? api.get('/movements/indent-requests', { params: { type: 'PRODUCTION' } }) : Promise.resolve({ data: { data: [] } })
    ]).then(([m,p,s,d]) => {
      const movements = m.data.data || []
      setList(pageMovementType === 'OUT' ? movements.filter(move => ['OUT', 'TRANSFER'].includes(move.movementType)) : movements)
      setProducts(p.data.data)
      setStores(s.data.data)
      setProductionDemandLines(d.data.data || [])
    })
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const save = async () => {
    const tid = toast.loading('Recording Movement...')
    try {
      if (pageMovementType === 'OUT' && form.indentId) {
        if (!form.toStoreId) throw new Error('Destination production/floor store select karein')
        if (!issueLines.length) throw new Error('Approved demand lines available nahi hain')
        const activeLines = issueLines.filter(line => Number(line.quantity || 0) > 0)
        if (!activeLines.length) throw new Error('Issue quantity zero se greater honi chahiye')
        if (activeLines.some(line => !line.fromStoreId || !line.productId)) throw new Error('Har material ke liye source store select karein')
        const shortLine = activeLines.find(line => Number(line.quantity || 0) > Number(line.storeStock || 0))
        if (shortLine) throw new Error(`${shortLine.itemName} ke liye selected store me stock kam hai`)
        const overDemandLine = activeLines.find(line => Number(line.quantity || 0) > Number(line.requestQty || 0))
        if (overDemandLine) throw new Error(`${overDemandLine.itemName} demand balance se zyada issue nahi ho sakta`)
        await api.post('/movements', {
          movementType: 'OUT',
          indentId: form.indentId,
          toStoreId: form.toStoreId,
          remark: form.remark,
          items: activeLines.map(line => ({
            indentItemId: line.indentItemId,
            itemId: line.itemId,
            productId: line.productId,
            fromStoreId: line.fromStoreId,
            quantity: Number(line.quantity || 0)
          }))
        })
        toast.success('Full demand issue ho gayi', { id: tid }); setModal(false); setIssueLines([]); load()
        return
      }
      if(!form.productId || !form.quantity) throw new Error('Mandatory fields missing')
      if(pageMovementType === 'OUT' && form.indentItemId && Number(form.quantity || 0) > Number(form.demandBalanceQty || 0)) throw new Error(`Demand balance se zyada issue nahi ho sakta. Balance: ${formatQty(form.demandBalanceQty)}`)
      if (form.movementType === 'IN' && !form.toStoreId) throw new Error('Destination warehouse required')
      if (form.movementType === 'OUT' && !form.fromStoreId) throw new Error('Source warehouse required')
      if (form.movementType === 'TRANSFER' && (!form.fromStoreId || !form.toStoreId)) throw new Error('Source and destination warehouses required')
      await api.post('/movements', {
        ...form,
        fromStoreId: form.fromStoreId || null,
        toStoreId: form.toStoreId || null,
        quantity: Number(form.quantity || 0)
      })
      toast.success('Transaction Dispatched', { id: tid }); setModal(false); load()
    } catch(e) { toast.error(e.response?.data?.message || e.message || 'Error', { id: tid }) }
  }

  const filteredList = list.filter(m => {
    const query = listSearch.toLowerCase()
    const matchesSearch = !query || [
      m.item?.itemName,
      m.item?.itemCode,
      m.product?.barcode,
      m.movementType,
      m.fromStore?.storeName,
      m.toStore?.storeName,
      m.remark
    ].some(value => String(value || '').toLowerCase().includes(query))
    const matchesExcel = recordFilterIds === null || recordFilterIds.includes(m.id)
    const matchesType = pageMovementType
      ? (pageMovementType === 'OUT' ? ['OUT', 'TRANSFER'].includes(m.movementType) : m.movementType === pageMovementType)
      : (!typeFilter || m.movementType === typeFilter)
    const matchesItem = itemFilterIds === null || itemFilterIds.includes(m.itemId)
    const matchesStore = storeFilterIds === null || [m.fromStoreId, m.toStoreId].some(id => storeFilterIds.includes(id))
    return matchesSearch && matchesExcel && matchesType && matchesItem && matchesStore
  })
  const pagination = useRecordPagination(filteredList, {
    resetKey: JSON.stringify({ listSearch, recordFilterIds, typeFilter, itemFilterIds, storeFilterIds, pageMovementType })
  })

  const title = pageMovementType === 'IN' ? 'Stock IN Movements' : pageMovementType === 'OUT' ? 'Stock OUT Movements' : 'Stock Movements'
  const subtitle = pageMovementType === 'IN'
    ? 'Material receipts and inward stock entries against purchase, opening, or production demand.'
    : pageMovementType === 'OUT'
      ? 'Material issue, outward stock and store-to-floor transfer entries against approved indent demand.'
      : 'End-to-end traceability of inventory intake, issuance, and warehouse transfers.'
  const actionLabel = pageMovementType === 'IN' ? 'Record Stock IN' : pageMovementType === 'OUT' ? 'Record Stock OUT' : 'Record Transaction'
  const modalProducts = form.indentItemId
    ? products.filter(product => product.itemId === form.itemId && Number(product.quantity || 0) > 0)
    : products
  const selectedDemandLine = productionDemandLines.find(line => line.indentItemId === form.indentItemId)
  const productionDemandGroups = useMemo(() => {
    const groups = new Map()
    productionDemandLines.forEach(line => {
      const key = line.indentId
      if (!key) return
      const existing = groups.get(key) || {
        indentId: key,
        indentNo: line.indentNo,
        orderId: line.orderId,
        requestMode: line.requestMode,
        requestedBy: line.requestedBy,
        lines: [],
        totalDemand: 0,
        totalStock: 0,
        totalShortage: 0
      }
      existing.lines.push(line)
      existing.totalDemand += Number(line.requestQty || 0)
      existing.totalStock += Number(line.stockInHand || 0)
      existing.totalShortage += Number(line.shortageQty || 0)
      groups.set(key, existing)
    })
    return Array.from(groups.values())
  }, [productionDemandLines])
  const selectedDemand = productionDemandGroups.find(group => group.indentId === form.indentId)
  const isDemandIssueMode = pageMovementType === 'OUT' && Boolean(form.indentId)

  const getItemStoreOptions = (itemId) => stores
    .map(store => {
      const storeProducts = products.filter(product => product.itemId === itemId && product.storeId === store.id && Number(product.quantity || 0) > 0)
      const stock = storeProducts.reduce((sum, product) => sum + Number(product.quantity || 0), 0)
      const bestProduct = [...storeProducts].sort((left, right) => Number(right.quantity || 0) - Number(left.quantity || 0))[0]
      return {
        value: store.id,
        label: store.storeName,
        subLabel: `Stock ${formatQty(stock)}`,
        stock,
        productId: bestProduct?.id || ''
      }
    })
    .filter(option => option.stock > 0)
    .sort((left, right) => right.stock - left.stock)

  const buildIssueLine = (line) => {
    const firstStore = getItemStoreOptions(line.itemId)[0]
    return {
      indentItemId: line.indentItemId,
      itemId: line.itemId,
      itemName: line.item?.itemName || '-',
      itemCode: line.item?.itemCode || '-',
      unitCode: line.unitCode || '',
      requestQty: Number(line.requestQty || 0),
      stockInHand: Number(line.stockInHand || 0),
      shortageQty: Number(line.shortageQty || 0),
      quantity: Number(line.issueQty || line.requestQty || 0),
      fromStoreId: firstStore?.value || '',
      productId: firstStore?.productId || '',
      storeStock: Number(firstStore?.stock || 0)
    }
  }

  const patchIssueLine = (indentItemId, patch) => {
    setIssueLines(lines => lines.map(line => line.indentItemId === indentItemId ? { ...line, ...patch } : line))
  }

  const pickDemandLine = (line) => {
    const firstProduct = products
      .filter(product => product.itemId === line.itemId && Number(product.quantity || 0) > 0)
      .sort((left, right) => Number(right.quantity || 0) - Number(left.quantity || 0))[0]
    setForm(prev => ({
      ...prev,
      indentId: line.indentId || '',
      indentItemId: line.indentItemId || '',
      itemId: line.itemId || '',
      productId: firstProduct?.id || '',
      fromStoreId: firstProduct?.storeId || '',
      quantity: Number(line.issueQty || line.requestQty || 0),
      demandBalanceQty: Number(line.requestQty || 0),
      remark: `Against Production Demand ${line.indentNo}`
    }))
  }

  return (
    <div className="record-page-shell animate-fade-in pb-4">
      <PageHeader 
        title={title} 
        subtitle={subtitle}
        icon={<ArrowLeftRight size={28} className="text-blue-600" />}
        actions={<button className="btn-primary" onClick={() => { setForm(blankMovement); setIssueLines([]); setModal(true) }}><Plus size={16} /> {actionLabel}</button>} 
      />

      <div className="card p-4 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border-slate-200 dark:border-white/5 shadow-xl">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(260px,1fr)_minmax(180px,0.45fr)_minmax(220px,0.55fr)_minmax(220px,0.55fr)_auto] xl:items-end">
          <RecordSearchFilter
            label="Stock Movement Search"
            records={list}
            getLabel={m => `${m.item?.itemName || 'Unknown'} - ${m.movementType} - ${m.product?.barcode?.slice(-8) || ''}`}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="All Movements"
          />
          {!pageMovementType && (
            <ExcelFilter
              label="Movement Type"
              placeholder="All Types"
              options={movementOptions}
              value={typeFilter}
              onChange={value => setTypeFilter(value || '')}
              multiple={false}
            />
          )}
          <ExcelFilter
            label="Material"
            placeholder="All Materials"
            options={products.map(product => ({ label: `${product.item?.itemCode || ''} - ${product.item?.itemName || 'Unknown'} - ${product.batchNo || product.barcode || ''}`, value: product.itemId }))}
            value={itemFilterIds}
            onChange={setItemFilterIds}
          />
          <ExcelFilter
            label="Warehouse"
            placeholder="All Warehouses"
            options={stores.map(store => ({ label: `${store.storeCode || ''} ${store.storeName}`.trim(), value: store.id }))}
            value={storeFilterIds}
            onChange={setStoreFilterIds}
          />
          <button onClick={() => { setListSearch(''); setRecordFilterIds(null); setTypeFilter(''); setItemFilterIds(null); setStoreFilterIds(null) }} className="btn-secondary h-[42px] px-6"><RotateCcw size={16}/> Reset</button>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1050px]">
              <thead className="table-head">
                <tr>{['Timeline','Material Specification','Operation','Quantity','Contextual Routing','Audit Notes'].map(h=><th key={h} className="table-th">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                <AnimatePresence>
                  {filteredList.length === 0 ? (
                    <tr><td colSpan={6}><Empty /></td></tr>
                  ) : pagination.pageRecords.map((m, idx) => (
                    <motion.tr 
                      key={m.id} 
                      data-record-id={m.id}
                      initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }} transition={{ delay: idx * 0.02 }}
                      className="group hover:bg-slate-50 dark:hover:bg-white/5 transition-all"
                    >
                      <td className="px-8 py-5">
                        <div className="flex flex-col">
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{new Date(m.date).toLocaleDateString('en-IN')}</span>
                          <span className="text-[9px] font-bold text-slate-400 uppercase mt-1">{new Date(m.date).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                        </div>
                      </td>
                      <td className="py-5">
                        <div className="flex flex-col">
                          <span className="text-[11px] font-black text-slate-900 dark:text-white uppercase leading-none">{m.item?.itemName}</span>
                          <span className="text-[9px] font-mono font-bold text-slate-400 uppercase mt-1 tracking-tighter">BARCODE: {m.product?.barcode?.slice(-8)}</span>
                        </div>
                      </td>
                      <td className="py-5">
                        <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border ${m.movementType === 'IN' ? 'bg-emerald-50 text-emerald-600 border-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20' : m.movementType === 'OUT' ? 'bg-rose-50 text-rose-600 border-rose-100 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20' : 'bg-blue-50 text-blue-600 border-blue-100 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20'}`}>
                          {m.movementType}
                        </span>
                      </td>
                      <td className="py-5">
                        <span className="text-sm font-black text-slate-900 dark:text-white">{m.quantity}</span>
                        <span className="text-[9px] font-bold text-slate-400 ml-1 uppercase">{m.item?.unit?.unitCode}</span>
                      </td>
                      <td className="py-5">
                        <div className="flex flex-col gap-1.5">
                          {m.fromStore && <div className="flex items-center gap-2 text-[9px] font-black text-rose-500 uppercase"><ArrowUpRight size={12}/> {m.fromStore.storeName}</div>}
                          {m.toStore && <div className="flex items-center gap-2 text-[9px] font-black text-emerald-500 uppercase"><ArrowDownLeft size={12}/> {m.toStore.storeName}</div>}
                        </div>
                      </td>
                      <td className="px-8 py-5 text-[10px] font-bold text-slate-400 uppercase italic tracking-tighter leading-tight max-w-[200px] truncate">{m.remark || '—'}</td>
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
            label="stock movements"
          />
        </div>
      )}

      {/* TRANSACTION MODAL */}
      <Modal open={modal} onClose={() => setModal(false)} title="Log Inventory Transaction" size="lg">
        <div className="flex flex-col h-[70vh]">
          <div className="flex-1 overflow-y-auto custom-scrollbar pr-4 space-y-8">
            {pageMovementType === 'OUT' && (
              <div className="space-y-4">
                <SearchableSelect
                  label="Approved Production Demand"
                  placeholder="Select approved Production Demand..."
                  options={productionDemandGroups.map(demand => ({
                    value: demand.indentId,
                    label: `${demand.indentNo} - ${demand.lines.length} Materials`,
                    subLabel: `Demand: ${formatQty(demand.totalDemand)} | Stock: ${formatQty(demand.totalStock)} | Short: ${formatQty(demand.totalShortage)} | WO: ${demand.orderId || '-'}`
                  }))}
                  value={form.indentId || ''}
                  onChange={value => {
                    const demand = productionDemandGroups.find(row => row.indentId === value)
                    setForm(prev => ({
                      ...prev,
                      indentId: value || '',
                      indentItemId: '',
                      itemId: '',
                      productId: '',
                      fromStoreId: '',
                      toStoreId: '',
                      quantity: 0,
                      demandBalanceQty: 0,
                      remark: value ? `Against Production Demand ${demand?.indentNo || ''}` : prev.remark
                    }))
                    setIssueLines(value && demand ? demand.lines.map(buildIssueLine) : [])
                  }}
                />
                {selectedDemand && (
                  <div className="overflow-hidden rounded-2xl border border-cyan-500/20 bg-cyan-500/[0.04]">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/10 px-4 py-3">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Approved Demand Full Detail</p>
                        <p className="mt-1 text-xs font-black uppercase text-white">{selectedDemand.indentNo} • {selectedDemand.lines.length} materials</p>
                      </div>
                      <div className="flex flex-wrap gap-2 text-[10px] font-black uppercase">
                        <span className="rounded-full bg-blue-500/10 px-3 py-1 text-blue-400">Demand {formatQty(selectedDemand.totalDemand)}</span>
                        <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-emerald-400">Stock {formatQty(selectedDemand.totalStock)}</span>
                        <span className="rounded-full bg-amber-500/10 px-3 py-1 text-amber-400">Short {formatQty(selectedDemand.totalShortage)}</span>
                      </div>
                    </div>
                    <div className="max-h-[260px] overflow-auto custom-scrollbar">
                      <table className="w-full min-w-[780px] text-left">
                        <thead className="table-head">
                          <tr>{['Item', 'Demand Qty', 'Current Stock', 'Source Store', 'Issue Qty'].map(head => <th key={head} className="table-th">{head}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {issueLines.map(line => {
                            const sourceOptions = getItemStoreOptions(line.itemId)
                            return (
                              <tr key={line.indentItemId} className="hover:bg-white/5">
                                <td className="px-4 py-3">
                                  <p className="text-xs font-black uppercase text-white">{line.itemCode} - {line.itemName}</p>
                                  <p className="mt-1 text-[10px] font-bold uppercase text-slate-500">{line.unitCode || 'UNITS'}</p>
                                </td>
                                <td className="px-4 py-3 text-xs font-black text-blue-400">{formatQty(line.requestQty)} {line.unitCode || ''}</td>
                                <td className="px-4 py-3 text-xs font-black text-emerald-400">{formatQty(line.stockInHand)} {line.unitCode || ''}</td>
                                <td className="px-4 py-3 min-w-[220px]">
                                  <SearchableSelect
                                    placeholder="Select source store"
                                    options={sourceOptions}
                                    value={line.fromStoreId}
                                    onChange={storeId => {
                                      const selected = sourceOptions.find(option => option.value === storeId)
                                      patchIssueLine(line.indentItemId, {
                                        fromStoreId: storeId,
                                        productId: selected?.productId || '',
                                        storeStock: Number(selected?.stock || 0),
                                        quantity: Math.min(Number(line.requestQty || 0), Number(selected?.stock || 0))
                                      })
                                    }}
                                    dense
                                    forceBelow
                                  />
                                </td>
                                <td className="px-4 py-3 w-36">
                                  <input
                                    type="number"
                                    className="input-field py-2 text-xs font-black"
                                    min="0"
                                    step="0.001"
                                    value={line.quantity}
                                    onChange={event => patchIssueLine(line.indentItemId, { quantity: Number(event.target.value || 0) })}
                                  />
                                  <p className="mt-1 text-[9px] font-black uppercase text-slate-500">Store stock {formatQty(line.storeStock)}</p>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
            {isDemandIssueMode && (
              <div className="rounded-2xl border border-emerald-500/15 bg-emerald-500/[0.05] p-4">
                <SearchableSelect
                  label="Destination Production / Floor Store *"
                  placeholder="Select destination store for all materials..."
                  options={stores.map(store => ({ value: store.id, label: store.storeName, subLabel: store.storeCode || store.storeType }))}
                  value={form.toStoreId}
                  onChange={value => setForm(prev => ({ ...prev, toStoreId: value }))}
                  forceBelow
                />
                <p className="mt-2 text-[10px] font-bold uppercase text-slate-500">Puri demand issue hone ke baad material selected production/floor store me add hoga.</p>
              </div>
            )}

            {!isDemandIssueMode && (
              <>
                <SearchableSelect 
                  label="Asset Portfolio Specification *"
                  placeholder="Search SKU Code/Name/Batch..."
                  options={modalProducts.map(p => ({ value: p.id, label: `${p.item?.itemCode} - ${p.item?.itemName}`, subLabel: `Batch: ${p.batchNo || 'N/A'} | Stock: ${formatQty(p.quantity)} | ${p.store?.storeName}` }))}
                  value={form.productId}
                  onChange={v => {
                    const p = products.find(x=>x.id===v);
                    setForm(prev => ({
                      ...prev,
                      productId: v,
                      itemId: p?.itemId || '',
                      fromStoreId: pageMovementType === 'OUT' ? p?.storeId || prev.fromStoreId : prev.fromStoreId
                    }))
                  }}
                />
                
                <FormRow cols={2}>
                  <SearchableSelect 
                    label="Operation Modality *"
                    options={pageMovementType ? movementOptions.filter(option => option.value === pageMovementType) : movementOptions}
                    value={form.movementType}
                    disabled={Boolean(pageMovementType)}
                    onChange={v => setForm(p => ({...p, movementType: v, fromStoreId: '', toStoreId: ''}))}
                  />
                  <div><label className="label">Transaction Volume *</label><input type="number" className="input-field font-black" value={form.quantity} onChange={e=>setForm(p=>({...p, quantity: parseFloat(e.target.value)}))} /></div>
                </FormRow>
                {selectedDemandLine && (
                  <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/10 px-4 py-3 text-[11px] font-bold uppercase text-cyan-300">
                    Demand balance: {formatQty(selectedDemandLine.requestQty)} {selectedDemandLine.unitCode} | Available stock: {formatQty(selectedDemandLine.stockInHand)}
                  </div>
                )}

                <AnimatePresence mode="wait">
                  <motion.div key={form.movementType} initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }} className="p-6 bg-slate-50 dark:bg-white/5 rounded-3xl border border-slate-100 dark:border-white/10 space-y-6">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2"><Warehouse size={14}/> Contextual Routing</p>
                    <FormRow cols={2}>
                      {(form.movementType === 'OUT' || form.movementType === 'TRANSFER') && (
                        <SearchableSelect 
                          label="Source Warehouse"
                          placeholder="Select Origin..."
                          options={stores.map(s => ({ value: s.id, label: s.storeName }))}
                          value={form.fromStoreId}
                          onChange={v => setForm(p => ({...p, fromStoreId: v}))}
                        />
                      )}
                      {(form.movementType === 'IN' || form.movementType === 'TRANSFER') && (
                        <SearchableSelect 
                          label="Destination Warehouse"
                          placeholder="Select Target..."
                          options={stores.map(s => ({ value: s.id, label: s.storeName }))}
                          value={form.toStoreId}
                          onChange={v => setForm(p => ({...p, toStoreId: v}))}
                        />
                      )}
                    </FormRow>
                  </motion.div>
                </AnimatePresence>
              </>
            )}
            
            <div>
              <label className="label">Audit Annotation</label>
              <textarea className="input-field" rows={4} value={form.remark} onChange={e=>setForm(p=>({...p, remark: e.target.value}))} placeholder="State the rationale for this movement (e.g., Against PO #102)..." />
            </div>
          </div>

          <div className="shrink-0 flex justify-end gap-3 pt-8 border-t dark:border-white/5 mt-auto">
            <button className="text-xs font-black text-slate-500 uppercase tracking-widest hover:text-slate-900 dark:hover:text-white px-8" onClick={() => setModal(false)}>Discard</button>
            <button className="btn-primary min-w-[200px] shadow-lg shadow-blue-500/20" onClick={save}>AUTHORIZE TRANSACTION</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
