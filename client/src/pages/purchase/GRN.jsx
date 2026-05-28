import { useEffect, useMemo, useState } from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import {
  Badge,
  Empty,
  ExcelFilter,
  FormRow,
  Modal,
  PageHeader,
  RecordPagination,
  RecordSearchFilter,
  SearchableSelect,
  Spinner,
  useRecordPagination
} from '../../components/ui'
import { CheckCircle, Eye, Pencil, RotateCcw, Trash2, XCircle } from 'lucide-react'
import { usePermissions } from '../../hooks/usePermissions'

const number = (value) => {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) ? parsed : 0
}

const dateText = value => value ? String(value).slice(0, 10) : '-'
const round3 = value => Number(number(value).toFixed(3))
const formatQty = value => round3(value).toLocaleString('en-IN', { maximumFractionDigits: 3 })

const STATUS_CARDS = [
  { value: 'PENDING', label: 'Pending', active: 'bg-amber-500 text-white shadow-md shadow-amber-500/15', idle: 'bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300' },
  { value: 'APPROVED', label: 'Approved', active: 'bg-emerald-600 text-white shadow-md shadow-emerald-500/15', idle: 'bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300' },
  { value: 'REJECTED', label: 'Rejected', active: 'bg-red-600 text-white shadow-md shadow-red-500/15', idle: 'bg-red-500/10 text-red-700 hover:bg-red-500/15 dark:text-red-300' },
  { value: 'ALL', label: 'All Records', active: 'bg-blue-600 text-white shadow-md shadow-blue-500/15', idle: 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10' }
]

const emptyForm = () => ({
  gatePassId: '',
  date: new Date().toISOString().slice(0, 10),
  lineItems: []
})

const buildPoLines = (gatePass) => {
  const poItems = gatePass?.po?.items || []
  return poItems.map(line => {
    return {
      lineKey: line.id,
      poItemId: line.id,
      itemId: line.itemId,
      itemName: line.item?.itemName || '',
      itemCode: line.item?.itemCode || '',
      unit: line.item?.unit?.unitCode || '',
      orderQty: number(line.qty),
      gateQty: '',
      receivedQty: '',
      acceptedQty: 0,
      rejectedQty: 0,
      poRate: number(line.rate),
      receivedRate: number(line.rate)
    }
  })
}

export default function GRN() {
  const { canDeleteSingle, canDeleteMulti } = usePermissions('purchase_grn')
  const [list, setList] = useState([])
  const [gatePasses, setGatePasses] = useState([])
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [editId, setEditId] = useState('')
  const [viewRecord, setViewRecord] = useState(null)
  const [form, setForm] = useState(emptyForm())
  const [statusFilter, setStatusFilter] = useState('PENDING')
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [sourceFilter, setSourceFilter] = useState('')
  const [selectedIds, setSelectedIds] = useState([])

  const load = async () => {
    setLoading(true)
    try {
      const [grnRes, gateRes, itemRes] = await Promise.all([
        api.get('/grn'),
        api.get('/gate-pass'),
        api.get('/items')
      ])
      setList(grnRes.data.data || [])
      setGatePasses(gateRes.data.data || [])
      setItems(itemRes.data.data || [])
    } catch (error) {
      toast.error(error.response?.data?.message || 'GRN data load nahi ho paaya')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const usedGateIds = useMemo(() => new Set(
    list.filter(grn => grn.status !== 'REJECTED' && grn.gatePassId).map(grn => grn.gatePassId)
  ), [list])

  const gateOptions = useMemo(() => gatePasses
    .filter(gate => !usedGateIds.has(gate.id) || gate.id === form.gatePassId)
    .map(gate => ({
      value: gate.id,
      label: `${gate.gatePassNo} - ${gate.po?.poNo || gate.manualPoRefNo || 'DIRECT'}`,
      subLabel: `${gate.vendor?.companyName || gate.po?.vendor?.companyName || 'Vendor'} | Qty ${number(gate.receivedQty).toLocaleString('en-IN')}`
    })), [gatePasses, usedGateIds, form.gatePassId])

  const itemOptions = useMemo(() => items.map(item => ({
    value: item.id,
    label: `${item.itemCode || ''} - ${item.itemName || ''}`,
    subLabel: item.unit?.unitCode || item.itemType || ''
  })), [items])

  const selectedGate = useMemo(() => gatePasses.find(gate => gate.id === form.gatePassId), [gatePasses, form.gatePassId])

  const statusCounts = useMemo(() => list.reduce((acc, grn) => {
    acc.ALL += 1
    acc[grn.status || 'PENDING'] = (acc[grn.status || 'PENDING'] || 0) + 1
    return acc
  }, { ALL: 0, PENDING: 0, APPROVED: 0, REJECTED: 0 }), [list])

  const openCreate = () => {
    setEditId('')
    setForm(emptyForm())
    setModal(true)
  }

  const openEdit = (grn) => {
    setEditId(grn.id)
    setForm({
      gatePassId: grn.gatePassId || '',
      date: dateText(grn.date) === '-' ? new Date().toISOString().slice(0, 10) : dateText(grn.date),
      lineItems: Array.isArray(grn.lineItems) ? grn.lineItems : []
    })
    setModal(true)
  }

  const handleGateChange = (gatePassId) => {
    const gate = gatePasses.find(item => item.id === gatePassId)
    const poLines = buildPoLines(gate)
    setForm(current => ({
      ...current,
      gatePassId,
      lineItems: poLines.length ? poLines : [{
        lineKey: `direct-${Date.now()}`,
        poItemId: null,
        itemId: '',
        itemName: '',
        itemCode: '',
        unit: '',
        orderQty: number(gate?.manualQty),
        gateQty: '',
        receivedQty: '',
        acceptedQty: 0,
        rejectedQty: 0,
        poRate: number(gate?.manualRate),
        receivedRate: number(gate?.manualRate)
      }]
    }))
  }

  const updateLine = (index, patch) => {
    setForm(current => ({
      ...current,
      lineItems: current.lineItems.map((line, lineIndex) => {
        if (lineIndex !== index) return line
        const next = { ...line, ...patch }
        return next
      })
    }))
  }

  const selectDirectItem = (index, itemId) => {
    const item = items.find(entry => entry.id === itemId)
    updateLine(index, {
      itemId,
      itemName: item?.itemName || '',
      itemCode: item?.itemCode || '',
      unit: item?.unit?.unitCode || ''
    })
  }

  const save = async () => {
    if (!form.gatePassId) return toast.error('Gate Pass select karein.')
    const selectedLines = form.lineItems.filter(line => line.itemId && number(line.receivedQty) > 0)
    if (!selectedLines.length) return toast.error('Jo item actual receive hua hai usme received qty enter karein.')
    const grnTotal = round3(selectedLines.reduce((sum, line) => sum + number(line.receivedQty), 0))
    const gateQty = round3(selectedGate?.receivedQty)
    if (gateQty && Math.abs(grnTotal - gateQty) > 0.0001) {
      return toast.error(`GRN received total Gate Pass qty ke equal hona chahiye. Gate: ${formatQty(gateQty)}, GRN: ${formatQty(grnTotal)}`)
    }
    try {
      const payload = {
        gatePassId: form.gatePassId,
        date: form.date,
        lineItems: selectedLines.map(line => ({
          ...line,
          receivedQty: number(line.receivedQty),
          acceptedQty: 0,
          rejectedQty: 0,
          receivedRate: number(line.receivedRate),
          poRate: number(line.poRate)
        }))
      }
      if (editId) await api.put(`/grn/${editId}`, payload)
      else await api.post('/grn', payload)
      toast.success(editId ? 'GRN updated' : 'GRN created')
      setModal(false)
      setEditId('')
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'GRN save nahi ho paaya')
    }
  }

  const decide = async (grn, status) => {
    try {
      await api.put(`/grn/${grn.id}/approve`, { status })
      toast.success(`GRN ${status.toLowerCase()}`)
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'GRN approval update nahi hua')
    }
  }

  const handleDelete = async (grn) => {
    if (!window.confirm(`${grn.grnNo} delete karna hai?`)) return
    try {
      await api.delete(`/grn/${grn.id}`)
      toast.success('GRN deleted')
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'GRN delete nahi hua')
    }
  }

  const deleteSelected = async () => {
    if (!selectedIds.length) return
    if (!canDeleteMulti && selectedIds.length > 1) return toast.error('Multiple GRN delete permission nahi hai.')
    if (!window.confirm(`${selectedIds.length} selected GRN delete karne hain?`)) return
    try {
      await Promise.all(selectedIds.map(id => api.delete(`/grn/${id}`)))
      toast.success('Selected GRN deleted')
      setSelectedIds([])
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Selected GRN delete nahi hua')
    }
  }

  const filtered = list.filter(grn => {
    const matchesStatus = statusFilter === 'ALL' || grn.status === statusFilter
    const matchesSource = !sourceFilter || (sourceFilter === 'PO_LINKED' ? Boolean(grn.poId) : !grn.poId)
    const matchesSearch = recordFilterIds === null || recordFilterIds.includes(grn.id)
    return matchesStatus && matchesSource && matchesSearch
  })

  const pagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ statusFilter, sourceFilter, recordFilterIds }),
    pageSize: 50
  })
  const pageRecords = pagination.pageRecords
  const allPageSelected = pageRecords.length > 0 && pageRecords.every(grn => selectedIds.includes(grn.id))

  const toggleSelect = id => setSelectedIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  const toggleSelectAll = () => {
    if (allPageSelected) setSelectedIds(current => current.filter(id => !pageRecords.some(grn => grn.id === id)))
    else setSelectedIds(current => [...new Set([...current, ...pageRecords.map(grn => grn.id)])])
  }

  return (
    <div className="record-page-shell">
      <PageHeader
        title="GRN - Goods Receipt Note"
        subtitle="Gate Pass ke baad item-wise physical received quantity record karein. Accepted/rejected decision Incoming QC me hoga."
        actions={(
          <>
            {selectedIds.length > 0 && (
              <button className="btn-danger" onClick={deleteSelected} disabled={!canDeleteMulti}>
                <Trash2 size={15} /> Delete Selected ({selectedIds.length})
              </button>
            )}
            <button className="btn-primary" onClick={openCreate}>+ Create GRN</button>
          </>
        )}
      />

      <div className="card grid gap-2 p-2 md:grid-cols-4">
        {STATUS_CARDS.map(card => (
          <button key={card.value} type="button" onClick={() => setStatusFilter(card.value)} className={`rounded-lg px-3 py-2 text-left transition-all ${statusFilter === card.value ? card.active : card.idle}`}>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[10px] font-black uppercase tracking-widest">{card.label}</span>
              <span className="text-lg font-black">{statusCounts[card.value] || 0}</span>
            </div>
          </button>
        ))}
      </div>

      <div className="record-filter-card card grid gap-2 border-slate-200 bg-white/70 px-4 py-2.5 shadow-sm backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(180px,240px)_44px] xl:items-end">
        <RecordSearchFilter
          label="GRN Search"
          records={list}
          getLabel={grn => `${grn.grnNo || ''} - ${grn.gatePass?.gatePassNo || ''} - ${grn.po?.poNo || grn.gatePass?.manualPoRefNo || ''} - ${grn.po?.vendor?.companyName || grn.gatePass?.vendor?.companyName || ''}`}
          value={recordFilterIds}
          onChange={setRecordFilterIds}
          placeholder="All GRN Records"
          compact
        />
        <ExcelFilter
          label="Source"
          options={[{ value: 'PO_LINKED', label: 'PO Linked' }, { value: 'DIRECT', label: 'Direct Gate Pass' }]}
          value={sourceFilter}
          onChange={value => setSourceFilter(value || '')}
          placeholder="All Sources"
          multiple={false}
          compact
        />
        <button type="button" onClick={() => { setStatusFilter('PENDING'); setSourceFilter(''); setRecordFilterIds(null) }} className="btn-secondary !h-9 !w-11 !p-0" title="Reset filters">
          <RotateCcw size={15} />
        </button>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card table-container border-b-4 border-black shadow-2xl dark:border-white">
          <table className="w-full min-w-[1120px] text-left">
            <thead className="table-head">
              <tr>
                <th className="w-14 px-6 py-4"><input type="checkbox" checked={allPageSelected} onChange={toggleSelectAll} className="h-4 w-4 rounded border-slate-300 accent-blue-600" /></th>
                {['GRN No', 'Gate Pass / PO', 'Vendor', 'Received', 'QC Accepted', 'QC Rejected', 'Status', 'Date', 'Actions'].map(header => <th key={header} className="table-th">{header}</th>)}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={10}><Empty message="No GRN records found" /></td></tr>
              ) : pageRecords.map(grn => (
                <tr key={grn.id} data-record-id={grn.id} className="border-b border-slate-100 transition-colors hover:bg-slate-50 dark:border-slate-800/50 dark:hover:bg-slate-800/50">
                  <td className="px-6 py-4"><input type="checkbox" checked={selectedIds.includes(grn.id)} onChange={() => toggleSelect(grn.id)} className="h-4 w-4 rounded border-slate-300 accent-blue-600" /></td>
                  <td className="px-6 py-4 font-mono text-xs font-black tracking-widest text-blue-600">{grn.grnNo}</td>
                  <td className="px-6 py-4">
                    <p className="font-mono text-xs font-black text-slate-900 dark:text-white">{grn.gatePass?.gatePassNo || '-'}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase text-slate-400">{grn.po?.poNo || grn.gatePass?.manualPoRefNo || 'DIRECT'}</p>
                  </td>
                  <td className="px-6 py-4 text-xs font-black uppercase text-slate-900 dark:text-white">{grn.po?.vendor?.companyName || grn.gatePass?.vendor?.companyName || '-'}</td>
                  <td className="px-6 py-4 text-sm font-black">{number(grn.receivedQty).toLocaleString('en-IN')}</td>
                  <td className="px-6 py-4 text-sm font-black text-emerald-500">{number(grn.acceptedQty).toLocaleString('en-IN')}</td>
                  <td className="px-6 py-4 text-sm font-black text-rose-500">{number(grn.rejectedQty).toLocaleString('en-IN')}</td>
                  <td className="px-6 py-4"><Badge status={grn.status} /></td>
                  <td className="px-6 py-4 text-[10px] font-bold uppercase text-slate-400">{dateText(grn.date)}</td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button onClick={() => setViewRecord(grn)} className="btn-secondary !h-9 !w-9 !p-0 text-blue-600 hover:!bg-blue-600 hover:!text-white" title="View GRN"><Eye size={15} /></button>
                      <button disabled={grn.status !== 'PENDING'} onClick={() => openEdit(grn)} className="btn-secondary !h-9 !w-9 !p-0 text-amber-600 hover:!bg-amber-600 hover:!text-white disabled:opacity-40" title="Edit GRN"><Pencil size={15} /></button>
                      <button disabled={grn.status !== 'PENDING'} onClick={() => decide(grn, 'APPROVED')} className="btn-secondary !h-9 !w-9 !p-0 text-emerald-600 hover:!bg-emerald-600 hover:!text-white disabled:opacity-40" title="Approve GRN"><CheckCircle size={15} /></button>
                      <button disabled={grn.status !== 'PENDING'} onClick={() => decide(grn, 'REJECTED')} className="btn-secondary !h-9 !w-9 !p-0 text-rose-600 hover:!bg-rose-600 hover:!text-white disabled:opacity-40" title="Reject GRN"><XCircle size={15} /></button>
                      {canDeleteSingle && <button onClick={() => handleDelete(grn)} className="btn-danger-icon" title="Delete GRN"><Trash2 size={15} /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="GRN records" />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editId ? 'Edit GRN' : 'Create GRN'} size="xl">
        <div className="space-y-5 text-black dark:text-white">
          <FormRow cols={2}>
            <SearchableSelect label="Gate Pass *" placeholder="Select gate pass..." options={gateOptions} value={form.gatePassId} onChange={handleGateChange} disabled={Boolean(editId)} />
            <div>
              <label className="label">GRN Date</label>
              <input type="date" className="input-field font-bold" value={form.date} onChange={event => setForm(current => ({ ...current, date: event.target.value }))} />
            </div>
          </FormRow>

          {selectedGate && (
            <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-4 text-[10px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-300">
              Gate Pass: {selectedGate.gatePassNo} | Source: {selectedGate.po?.poNo || selectedGate.manualPoRefNo || 'DIRECT'} | Gate Qty: {formatQty(selectedGate.receivedQty)} | GRN me item-wise physical receive qty fill karein. Rejection QC me decide hoga.
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
            <table className="w-full min-w-[980px] text-left">
              <thead className="bg-slate-100 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:bg-white/5">
                <tr>{['Item', 'Order Qty', 'Received Qty', 'Short Against PO', 'Rate'].map(header => <th key={header} className="px-3 py-3">{header}</th>)}</tr>
              </thead>
              <tbody>
                {form.lineItems.length === 0 ? (
                  <tr><td colSpan={5} className="px-3 py-6 text-xs font-bold text-slate-400">Gate Pass select karein.</td></tr>
                ) : form.lineItems.map((line, index) => (
                  <tr key={line.lineKey || index} className="border-t border-slate-100 dark:border-white/5">
                    <td className="px-3 py-3 min-w-[260px]">
                      {line.poItemId ? (
                        <div>
                          <p className="text-xs font-black uppercase text-slate-950 dark:text-white">{line.itemName}</p>
                          <p className="mt-1 text-[10px] font-bold uppercase text-slate-400">{line.itemCode} / {line.unit}</p>
                        </div>
                      ) : (
                        <SearchableSelect options={itemOptions} value={line.itemId} onChange={value => selectDirectItem(index, value)} placeholder="Select item..." compact />
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs font-black">{number(line.orderQty).toLocaleString('en-IN')}</td>
                    <td className="px-3 py-3"><input type="number" step="0.001" className="input-field h-9 font-bold" value={line.receivedQty} onChange={event => updateLine(index, { receivedQty: event.target.value })} /></td>
                    <td className="px-3 py-3 text-xs font-black text-amber-500">{formatQty(Math.max(0, number(line.orderQty) - number(line.receivedQty)))}</td>
                    <td className="px-3 py-3"><input type="number" step="0.001" className="input-field h-9 font-bold" value={line.receivedRate} onChange={event => updateLine(index, { receivedRate: event.target.value })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-5 dark:border-white/5">
            <button className="btn-secondary px-8" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-primary px-10" onClick={save}>Save GRN</button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(viewRecord)} onClose={() => setViewRecord(null)} title={`GRN Detail - ${viewRecord?.grnNo || ''}`} size="lg">
        {viewRecord && (
          <div className="space-y-4 text-black dark:text-white">
            <div className="grid gap-3 md:grid-cols-4">
              {[
                ['Gate Pass', viewRecord.gatePass?.gatePassNo || '-'],
                ['PO / Ref', viewRecord.po?.poNo || viewRecord.gatePass?.manualPoRefNo || 'DIRECT'],
                ['Vendor', viewRecord.po?.vendor?.companyName || viewRecord.gatePass?.vendor?.companyName || '-'],
                ['Status', viewRecord.status || '-']
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/5">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</p>
                  <p className="mt-1 text-sm font-bold">{value}</p>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="bg-slate-100 font-black uppercase text-slate-500 dark:bg-white/5">
                  <tr>{['Item', 'Received', 'QC Accepted', 'QC Rejected', 'Rate'].map(header => <th key={header} className="px-3 py-3">{header}</th>)}</tr>
                </thead>
                <tbody>
                  {(viewRecord.lineItems || []).map((line, index) => (
                    <tr key={index} className="border-t border-slate-100 dark:border-white/5">
                      <td className="px-3 py-3 font-black">{line.itemName || line.itemCode || line.itemId}</td>
                      <td className="px-3 py-3">{number(line.receivedQty).toLocaleString('en-IN')}</td>
                      <td className="px-3 py-3 text-emerald-500">{number(line.acceptedQty).toLocaleString('en-IN')}</td>
                      <td className="px-3 py-3 text-rose-500">{number(line.rejectedQty).toLocaleString('en-IN')}</td>
                      <td className="px-3 py-3">{number(line.receivedRate).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
