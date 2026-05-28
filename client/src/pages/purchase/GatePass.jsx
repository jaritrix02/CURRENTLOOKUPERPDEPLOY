import { useEffect, useMemo, useState } from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import {
  Empty,
  FormRow,
  Modal,
  PageHeader,
  RecordPagination,
  RecordSearchFilter,
  SearchableSelect,
  Spinner,
  useRecordPagination
} from '../../components/ui'
import { Eye, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { usePermissions } from '../../hooks/usePermissions'

const number = (value) => {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) ? parsed : 0
}

const qty3 = value => Number(number(value).toFixed(3))
const formatQty = value => qty3(value).toLocaleString('en-IN', { maximumFractionDigits: 3 })
const money = (value) => `Rs. ${number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const MANUAL_PO_OPTION = '__MANUAL_PO_DETAIL__'

const clampQty = (value, maxQty = Infinity) => {
  if (value === '') return ''
  const normalized = String(value).replace(/[^\d.]/g, '')
  if (!normalized) return ''
  const [whole, ...decimalParts] = normalized.split('.')
  const decimal = decimalParts.join('').slice(0, 3)
  const limited = decimalParts.length ? `${whole || '0'}.${decimal}` : whole
  const qty = Math.min(number(limited), number(maxQty) || Infinity)
  return Number.isInteger(qty) ? String(qty) : String(Number(qty.toFixed(3)))
}

const emptyForm = () => ({
  poId: '',
  vendorId: '',
  manualPoRefNo: '',
  manualPoDate: '',
  manualQty: '',
  manualRate: '',
  vehicleNo: '',
  driverName: '',
  receivedQty: '',
  remark: ''
})

const GATE_PASS_CARDS = [
  {
    value: 'ALL',
    label: 'All Records',
    active: 'bg-blue-600 text-white shadow-md shadow-blue-500/15',
    idle: 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
  },
  {
    value: 'PO_LINKED',
    label: 'PO Linked',
    active: 'bg-emerald-600 text-white shadow-md shadow-emerald-500/15',
    idle: 'bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300'
  },
  {
    value: 'DIRECT',
    label: 'Direct Gate Pass',
    active: 'bg-amber-500 text-white shadow-md shadow-amber-500/15',
    idle: 'bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300'
  },
  {
    value: 'TODAY',
    label: 'Today Inward',
    active: 'bg-cyan-600 text-white shadow-md shadow-cyan-500/15',
    idle: 'bg-cyan-500/10 text-cyan-700 hover:bg-cyan-500/15 dark:text-cyan-300'
  }
]

const isToday = (value) => {
  if (!value) return false
  return new Date(value).toDateString() === new Date().toDateString()
}

export default function GatePass() {
  const { canDeleteSingle, canDeleteMulti } = usePermissions('purchase_gate_pass')
  const [list, setList] = useState([])
  const [pos, setPOs] = useState([])
  const [vendors, setVendors] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [editId, setEditId] = useState('')
  const [viewRecord, setViewRecord] = useState(null)
  const [form, setForm] = useState(emptyForm())
  const [selectedPO, setSelectedPO] = useState(null)
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [cardFilter, setCardFilter] = useState('ALL')
  const [selectedIds, setSelectedIds] = useState([])

  const load = async () => {
    setLoading(true)
    try {
      const [gateRes, poRes, vendorRes] = await Promise.all([
        api.get('/gate-pass'),
        api.get('/purchase-orders', { params: { status: 'APPROVED' } }),
        api.get('/vendors')
      ])
      setList(gateRes.data.data || [])
      setPOs(poRes.data.data || [])
      setVendors(vendorRes.data.data || [])
    } catch (error) {
      toast.error(error.response?.data?.message || 'Gate pass data load nahi ho paaya')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const getPoGateBalance = (po, excludeGateId = '') => {
    const orderedQty = (po?.items || []).reduce((sum, line) => sum + number(line.qty), 0)
    const returnedQty = number(po?.receivingSummary?.returnedQty)
    const gateQty = (po?.gatePasses || [])
      .filter(gate => !excludeGateId || gate.id !== excludeGateId)
      .reduce((sum, gate) => sum + number(gate.receivedQty), 0)
    return qty3(Math.max(0, orderedQty + returnedQty - gateQty))
  }

  const poOptions = useMemo(() => [
    {
      value: MANUAL_PO_OPTION,
      label: 'Manual Purchase Order Detail',
      subLabel: 'Direct gate pass ke liye PO ref manually enter karein'
    },
    ...pos.filter(po => {
      const balanceQty = getPoGateBalance(po, editId)
      return balanceQty > 0 || po.id === form.poId
    }).map(po => {
      const balanceQty = getPoGateBalance(po, editId)
      return {
        value: po.id,
        label: `${po.poNo} - ${po.vendor?.companyName || 'Vendor'}`,
        subLabel: `${po.indent?.indentNo || 'Direct PO'} | Balance ${formatQty(balanceQty)}${number(po.receivingSummary?.returnedQty) > 0 ? ` | Replacement ${formatQty(po.receivingSummary?.returnedQty)}` : ''} | ${money(po.totalAmount)}`
      }
    })
  ], [pos, editId, form.poId])

  const vendorOptions = useMemo(() => vendors.map(vendor => ({
    value: vendor.id,
    label: `${vendor.vendorCode || ''} - ${vendor.companyName || vendor.name || ''}`,
    subLabel: [vendor.city, vendor.state, vendor.gstNumber].filter(Boolean).join(' | ')
  })), [vendors])

  const selectedVendor = useMemo(
    () => vendors.find(vendor => vendor.id === form.vendorId),
    [vendors, form.vendorId]
  )

  const selectedPoTotalQty = useMemo(
    () => (selectedPO?.items || []).reduce((sum, line) => sum + number(line.qty), 0),
    [selectedPO]
  )

  const selectedPoReplacementQty = useMemo(
    () => number(selectedPO?.receivingSummary?.returnedQty),
    [selectedPO]
  )

  const selectedPoGateQty = useMemo(
    () => (selectedPO?.gatePasses || [])
      .filter(gate => !editId || gate.id !== editId)
      .reduce((sum, gate) => sum + number(gate.receivedQty), 0),
    [selectedPO, editId]
  )

  const selectedPoBalanceQty = qty3(Math.max(0, selectedPoTotalQty + selectedPoReplacementQty - selectedPoGateQty))

  const handlePOChange = (poId) => {
    if (poId === MANUAL_PO_OPTION) {
      setSelectedPO(null)
      setForm(current => ({
        ...current,
        poId: '',
        vendorId: '',
        manualPoRefNo: current.manualPoRefNo || '',
        manualPoDate: current.manualPoDate || '',
        manualQty: current.manualQty || '',
        manualRate: current.manualRate || '',
        receivedQty: current.receivedQty || ''
      }))
      return
    }
    const po = pos.find(item => item.id === poId) || null
    const balanceQty = getPoGateBalance(po, editId)
    if (po && balanceQty <= 0 && po.id !== form.poId) {
      toast.error('Is Purchase Order ka balance qty 0 hai. Gate Pass nahi banega.')
      return
    }
    setSelectedPO(po)
    setForm(current => ({
      ...current,
      poId: poId || '',
      vendorId: po?.vendorId || '',
      manualPoRefNo: '',
      manualPoDate: '',
      manualQty: '',
      manualRate: '',
      receivedQty: po ? clampQty(current.receivedQty || '', balanceQty || Infinity) : current.receivedQty
    }))
  }

  const openCreate = () => {
    setForm(emptyForm())
    setEditId('')
    setSelectedPO(null)
    setModal(true)
  }

  const openEdit = (gate) => {
    setEditId(gate.id)
    setSelectedPO(pos.find(po => po.id === gate.poId) || gate.po || null)
    setForm({
      poId: gate.poId || '',
      vendorId: gate.vendorId || gate.vendor?.id || '',
      manualPoRefNo: gate.manualPoRefNo || '',
      manualPoDate: gate.manualPoDate?.slice(0, 10) || '',
      manualQty: gate.manualQty ?? '',
      manualRate: gate.manualRate ?? '',
      vehicleNo: gate.vehicleNo || '',
      driverName: gate.driverName || '',
      receivedQty: gate.receivedQty || '',
      remark: gate.remark || ''
    })
    setModal(true)
  }

  const save = async () => {
    if (!form.poId && !form.vendorId) return toast.error('Direct Gate Pass ke liye vendor select karein.')
    const receivedQty = qty3(form.receivedQty)
    if (receivedQty <= 0) return toast.error('Received quantity zero se greater honi chahiye.')
    if (selectedPO && selectedPoBalanceQty <= 0) return toast.error('Is Purchase Order ka balance qty 0 hai. Gate Pass nahi banega.')
    if (selectedPO && selectedPoBalanceQty >= 0 && receivedQty > selectedPoBalanceQty + 0.0001) return toast.error(`Received qty PO balance se zyada nahi ho sakti. Balance qty: ${formatQty(selectedPoBalanceQty)}`)
    if (!selectedPO && form.manualQty !== '' && number(form.receivedQty) > number(form.manualQty)) {
      return toast.error('Received qty manual PO qty se zyada nahi ho sakti.')
    }
    try {
      const payload = {
        ...form,
        poId: form.poId || undefined,
        vendorId: form.vendorId || undefined,
        manualPoRefNo: form.poId ? undefined : form.manualPoRefNo || undefined,
        manualPoDate: form.poId ? undefined : form.manualPoDate || undefined,
        manualQty: form.poId || form.manualQty === '' ? undefined : number(form.manualQty),
        manualRate: form.poId || form.manualRate === '' ? undefined : number(form.manualRate),
        receivedQty
      }
      if (editId) await api.put(`/gate-pass/${editId}`, payload)
      else await api.post('/gate-pass', payload)
      toast.success(editId ? 'Gate pass updated' : 'Gate pass created')
      setModal(false)
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Gate pass create nahi ho paaya')
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this gate pass?')) return
    try {
      await api.delete(`/gate-pass/${id}`)
      toast.success('Gate pass deleted')
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Delete failed')
    }
  }

  const cardCounts = useMemo(() => list.reduce((acc, gate) => {
    acc.ALL += 1
    if (gate.poId || gate.po?.id) acc.PO_LINKED += 1
    if (!gate.poId && !gate.po?.id) acc.DIRECT += 1
    if (isToday(gate.date || gate.createdAt)) acc.TODAY += 1
    return acc
  }, { ALL: 0, PO_LINKED: 0, DIRECT: 0, TODAY: 0 }), [list])

  const filtered = list.filter(gate => {
    const matchesExcel = recordFilterIds === null || recordFilterIds.includes(gate.id)
    const matchesCard =
      cardFilter === 'ALL' ||
      (cardFilter === 'PO_LINKED' && (gate.poId || gate.po?.id)) ||
      (cardFilter === 'DIRECT' && !gate.poId && !gate.po?.id) ||
      (cardFilter === 'TODAY' && isToday(gate.date || gate.createdAt))
    return matchesExcel && matchesCard
  })

  const pagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ recordFilterIds, cardFilter }),
    pageSize: 50
  })

  const pageRecords = pagination.pageRecords
  const allPageSelected = pageRecords.length > 0 && pageRecords.every(gate => selectedIds.includes(gate.id))

  const toggleSelect = (id) => {
    setSelectedIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  }

  const toggleSelectAll = () => {
    if (allPageSelected) {
      setSelectedIds(current => current.filter(id => !pageRecords.some(gate => gate.id === id)))
      return
    }
    setSelectedIds(current => [...new Set([...current, ...pageRecords.map(gate => gate.id)])])
  }

  const deleteSelected = async () => {
    if (!selectedIds.length) return
    if (!canDeleteMulti && selectedIds.length > 1) return toast.error('Multiple gate passes delete karne ki permission nahi hai.')
    if (!window.confirm(`${selectedIds.length} selected gate pass delete karne hain?`)) return
    try {
      await Promise.all(selectedIds.map(id => api.delete(`/gate-pass/${id}`)))
      toast.success('Selected gate passes deleted')
      setSelectedIds([])
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Selected delete failed')
    }
  }

  return (
    <div className="record-page-shell">
      <PageHeader
        title="Gate Pass Entry"
        subtitle={`Tracking ${list.length} inbound material shipments. PO based aur direct dono gate pass supported hain.`}
        actions={(
          <>
            {selectedIds.length > 0 && (
              <button className="btn-danger" onClick={deleteSelected} disabled={!canDeleteSingle && !canDeleteMulti}>
                <Trash2 size={15} /> Delete Selected ({selectedIds.length})
              </button>
            )}
            <button className="btn-primary" onClick={openCreate}>+ New Gate Pass</button>
          </>
        )}
      />

      <div className="card grid gap-2 p-2 md:grid-cols-4">
        {GATE_PASS_CARDS.map(card => {
          const selectedCard = cardFilter === card.value
          return (
            <button
              key={card.value}
              type="button"
              onClick={() => setCardFilter(card.value)}
              className={`rounded-lg px-3 py-2 text-left transition-all ${selectedCard ? card.active : card.idle}`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-[10px] font-black uppercase tracking-widest">{card.label}</span>
                <span className="text-lg font-black">{cardCounts[card.value] || 0}</span>
              </div>
            </button>
          )
        })}
      </div>

      <div className="record-filter-card card grid gap-2 border-slate-200 bg-white/70 px-4 py-2.5 shadow-sm backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:grid-cols-[minmax(0,1fr)_44px] md:items-end">
        <RecordSearchFilter
          label="Gate Pass Search"
          records={list}
          getLabel={gate => `${gate.gatePassNo || ''} - ${gate.po?.poNo || gate.manualPoRefNo || 'Direct'} - ${gate.vendor?.companyName || ''}`}
          value={recordFilterIds}
          onChange={setRecordFilterIds}
          placeholder="All Gate Passes"
          compact
        />
        <button
          type="button"
          onClick={() => { setRecordFilterIds(null); setCardFilter('ALL') }}
          className="btn-secondary !h-9 !w-11 !p-0"
          title="Reset filters"
        >
          <RotateCcw size={15} />
        </button>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card table-container border-b-4 border-black shadow-2xl dark:border-white">
          <table className="w-full min-w-[980px] text-left">
            <thead className="table-head">
              <tr>
                <th className="w-14 px-6 py-4"><input type="checkbox" checked={allPageSelected} onChange={toggleSelectAll} className="h-4 w-4 rounded border-slate-300 accent-blue-600" /></th>
                {['Gate Pass No', 'PO Reference', 'Partner', 'Vehicle No', 'Driver', 'Received Qty', 'Timestamp', 'Actions'].map(header => <th key={header} className="table-th">{header}</th>)}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={9}><Empty message="No gate pass records found" /></td></tr>
              ) : pageRecords.map(gate => (
                <tr key={gate.id} data-record-id={gate.id} className="border-b border-slate-100 transition-colors hover:bg-slate-50 dark:border-slate-800/50 dark:hover:bg-slate-800/50">
                  <td className="px-6 py-4"><input type="checkbox" checked={selectedIds.includes(gate.id)} onChange={() => toggleSelect(gate.id)} className="h-4 w-4 rounded border-slate-300 accent-blue-600" /></td>
                  <td className="px-6 py-4 font-mono text-xs font-bold tracking-widest text-slate-400">{gate.gatePassNo}</td>
                  <td className="px-6 py-4">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-tighter text-blue-600 dark:text-blue-400">{gate.po?.poNo || gate.manualPoRefNo || 'DIRECT'}</p>
                    {!gate.poId && (gate.manualPoDate || gate.manualQty || gate.manualRate) && (
                      <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                        {[gate.manualPoDate?.slice(0, 10), gate.manualQty ? `Qty ${number(gate.manualQty).toLocaleString('en-IN')}` : '', gate.manualRate ? `Rate ${money(gate.manualRate)}` : ''].filter(Boolean).join(' | ')}
                      </p>
                    )}
                  </td>
                  <td className="px-6 py-4 text-xs font-bold uppercase text-black dark:text-white">{gate.vendor?.companyName || '-'}</td>
                  <td className="px-6 py-4 font-mono text-xs font-bold text-black dark:text-white">{gate.vehicleNo || '-'}</td>
                  <td className="px-6 py-4 text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">{gate.driverName || '-'}</td>
                  <td className="px-6 py-4 text-base font-bold text-black dark:text-white">{number(gate.receivedQty).toLocaleString('en-IN')}</td>
                  <td className="px-6 py-4 text-[10px] font-bold uppercase text-slate-400">{gate.date?.slice(0, 10)}</td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button onClick={() => setViewRecord(gate)} className="btn-secondary !h-9 !w-9 !p-0 text-blue-600 hover:!bg-blue-600 hover:!text-white" title="View Gate Pass" aria-label="View Gate Pass"><Eye size={14} /></button>
                      <button onClick={() => openEdit(gate)} className="btn-secondary !h-9 !w-9 !p-0 text-amber-600 hover:!bg-amber-600 hover:!text-white" title="Edit Gate Pass" aria-label="Edit Gate Pass"><Pencil size={14} /></button>
                      {canDeleteSingle && <button onClick={() => handleDelete(gate.id)} className="btn-danger-icon" title="Delete Gate Pass" aria-label="Delete Gate Pass"><Trash2 size={14} /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <RecordPagination
            page={pagination.page}
            totalRecords={pagination.totalRecords}
            pageSize={pagination.pageSize}
            onPageChange={pagination.setPage}
            label="gate passes"
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editId ? 'Edit Gate Pass Entry' : 'New Gate Pass Entry'} size="lg">
        <div className="space-y-6 p-2 text-black dark:text-white">
          <SearchableSelect
            label="1. Linked Purchase Order (Optional)"
            placeholder="Search approved PO, or leave blank for direct gate pass..."
            options={poOptions}
            value={form.poId}
            onChange={handlePOChange}
            disabled={Boolean(editId)}
          />

          {selectedPO && (
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-white/5 dark:bg-white/5">
              <div className="grid gap-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 md:grid-cols-3">
                <div><span className="block text-slate-400">PO No</span><b className="text-slate-950 dark:text-white">{selectedPO.poNo}</b></div>
                <div><span className="block text-slate-400">Supplier</span><b className="text-slate-950 dark:text-white">{selectedPO.vendor?.companyName}</b></div>
                <div><span className="block text-slate-400">Order / Balance</span><b className="text-slate-950 dark:text-white">{formatQty(selectedPoTotalQty)} / {formatQty(selectedPoBalanceQty)}</b></div>
              </div>
              {selectedPoReplacementQty > 0 && (
                <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                  Approved return replacement allowance: {formatQty(selectedPoReplacementQty)}
                </p>
              )}
              <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-cyan-500">
                Gate par sirf simple inward qty record hogi. Item-wise receiving aur QC Incoming Inspection screen par direct hogi.
              </p>
            </div>
          )}

          <SearchableSelect
            label={selectedPO ? '2. Vendor / Party (Auto from PO)' : '2. Vendor / Party *'}
            placeholder="Select vendor for direct gate pass..."
            options={vendorOptions}
            value={form.vendorId}
            onChange={value => setForm(current => ({ ...current, vendorId: value }))}
            disabled={Boolean(selectedPO)}
          />

          {!selectedPO && selectedVendor && (
            <div className="rounded-2xl border border-amber-400/20 bg-amber-400/10 p-4 text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300">
              Direct gate pass vendor: {selectedVendor.companyName || selectedVendor.name}
            </div>
          )}

          {!selectedPO && (
            <div className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4">
              <p className="mb-3 text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-300">Manual Purchase Order Detail</p>
              <FormRow cols={2}>
                <div>
                  <label className="label">Purchase Order Ref No.</label>
                  <input className="input-field font-mono font-bold uppercase" value={form.manualPoRefNo} onChange={event => setForm(current => ({ ...current, manualPoRefNo: event.target.value }))} placeholder="Vendor PO / Ref No" />
                </div>
                <div>
                  <label className="label">Purchase Order Date</label>
                  <input type="date" className="input-field font-bold" value={form.manualPoDate} onChange={event => setForm(current => ({ ...current, manualPoDate: event.target.value }))} />
                </div>
              </FormRow>
              <FormRow cols={2}>
                <div>
                  <label className="label">PO Quantity</label>
                  <input type="number" min="0" step="0.001" className="input-field font-bold" value={form.manualQty} onChange={event => setForm(current => ({ ...current, manualQty: clampQty(event.target.value), receivedQty: current.receivedQty ? clampQty(current.receivedQty, event.target.value) : clampQty(event.target.value) }))} />
                </div>
                <div>
                  <label className="label">PO Rate</label>
                  <input type="number" min="0" step="0.001" inputMode="decimal" className="input-field font-bold" value={form.manualRate} onChange={event => setForm(current => ({ ...current, manualRate: clampQty(event.target.value) }))} />
                </div>
              </FormRow>
            </div>
          )}

          <FormRow cols={2}>
            <div>
              <label className="label">Vehicle Registration No</label>
              <input className="input-field font-mono font-bold uppercase" value={form.vehicleNo} onChange={event => setForm(current => ({ ...current, vehicleNo: event.target.value }))} placeholder="DL01AB1234" />
            </div>
            <div>
              <label className="label">Operator / Driver Name</label>
              <input className="input-field font-bold uppercase" value={form.driverName} onChange={event => setForm(current => ({ ...current, driverName: event.target.value }))} />
            </div>
          </FormRow>

          <FormRow cols={2}>
            <div>
              <label className="label">Received Quantity *</label>
              <input type="number" min="0" max={selectedPO ? selectedPoBalanceQty : number(form.manualQty) || undefined} step="0.001" inputMode="decimal" className="input-field font-bold" value={form.receivedQty} onChange={event => setForm(current => ({ ...current, receivedQty: clampQty(event.target.value, selectedPO ? selectedPoBalanceQty : (current.manualQty || Infinity)) }))} />
            </div>
            <div>
              <label className="label">Receiving Remark</label>
              <input className="input-field font-bold" value={form.remark} onChange={event => setForm(current => ({ ...current, remark: event.target.value }))} />
            </div>
          </FormRow>

          <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-6 dark:border-slate-800">
            <button className="btn-secondary px-8" onClick={() => setModal(false)}>Discard</button>
            <button className="btn-primary px-12" onClick={save}>{editId ? 'Update Pass' : 'Authorize Pass'}</button>
          </div>
        </div>
      </Modal>
      <Modal open={Boolean(viewRecord)} onClose={() => setViewRecord(null)} title={`Gate Pass View - ${viewRecord?.gatePassNo || ''}`} size="md">
        {viewRecord && (
          <div className="grid gap-3 text-sm text-black dark:text-white md:grid-cols-2">
            {[
              ['Gate Pass No', viewRecord.gatePassNo],
              ['PO / Manual Ref', viewRecord.po?.poNo || viewRecord.manualPoRefNo || 'DIRECT'],
              ['Vendor', viewRecord.vendor?.companyName || '-'],
              ['Vehicle No', viewRecord.vehicleNo || '-'],
              ['Driver', viewRecord.driverName || '-'],
              ['Received Qty', number(viewRecord.receivedQty).toLocaleString('en-IN')],
              ['Manual Qty', viewRecord.manualQty ? number(viewRecord.manualQty).toLocaleString('en-IN') : '-'],
              ['Manual Rate', viewRecord.manualRate ? money(viewRecord.manualRate) : '-'],
              ['Date', viewRecord.date?.slice(0, 10) || '-'],
              ['Remark', viewRecord.remark || '-']
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/5">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</p>
                <p className="mt-1 font-bold">{value}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  )
}
