import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { CheckCircle2, ClipboardCheck, Eye, PackageCheck, Printer, RotateCcw, Send, Trash2, Undo2, XCircle } from 'lucide-react'
import api from '../../services/api'
import { Badge, Empty, ExcelFilter, Modal, PageHeader, RecordPagination, RecordSearchFilter, SearchableSelect, Spinner, useRecordPagination } from '../../components/ui'

const statusTabs = [
  { value: 'PENDING', label: 'Pending', active: 'bg-amber-600 text-white', idle: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  { value: 'APPROVED', label: 'Approved', active: 'bg-emerald-600 text-white', idle: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  { value: 'REJECTED', label: 'Rejected', active: 'bg-red-600 text-white', idle: 'bg-red-500/10 text-red-700 dark:text-red-300' },
  { value: 'ALL', label: 'All', active: 'bg-blue-600 text-white', idle: 'bg-slate-100 text-slate-700 dark:bg-white/5 dark:text-slate-300' }
]

const requestModeLabel = {
  INTERNAL_REQUESTED: 'Stock Request',
  BOTH_LEVEL: 'Stock + Purchase',
  PURCHASE_PROCESS: 'Purchase Only'
}

const requestModeOptions = [
  { value: 'INTERNAL_REQUESTED', label: 'Stock Request' },
  { value: 'BOTH_LEVEL', label: 'Stock + Purchase' }
]

const sourceOptions = [
  { value: 'INDENT', label: 'Indent' },
  { value: 'JOB_ROUTE_CARD', label: 'Job Route Card' }
];

const qty = value => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 })
const date = value => value ? new Date(value).toLocaleDateString('en-IN') : '-'
const unit = line => line?.item?.unit?.unitCode || line?.item?.unit?.unitName || 'UNITS'

const openQty = line => Math.max(0, Number(line?.requestQty || 0) - Number(line?.shortQty || 0) - Number(line?.closedQty || 0))

function stockSummary(record) {
  return (record.items || []).reduce((acc, line) => {
    const requestQty = openQty(line)
    const stockInHand = Number(line.stockInHand || 0)
    acc.requestQty += requestQty
    acc.stockQty += Math.min(requestQty, stockInHand)
    acc.shortageQty += Math.max(0, requestQty - stockInHand)
    return acc
  }, { requestQty: 0, stockQty: 0, shortageQty: 0 })
}

export default function StockRequestApprovals() {
  const [records, setRecords] = useState([])
  const [products, setProducts] = useState([])
  const [stores, setStores] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeStatus, setActiveStatus] = useState('PENDING')
  const [modeFilter, setModeFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [selected, setSelected] = useState(null)
  const [decisionRecord, setDecisionRecord] = useState(null)
  const [decision, setDecision] = useState({ status: 'APPROVED', approvalRemark: '' })
  const [issueRecord, setIssueRecord] = useState(null)
  const [issueForm, setIssueForm] = useState({ itemId: '', productId: '', movementType: 'OUT', quantity: '', fromStoreId: '', toStoreId: '', remark: '' })
  const [busyId, setBusyId] = useState('')

  const load = () => {
    setLoading(true)
    api.get('/indents')
      .then(({ data }) => {
        setRecords((data.data || []).filter(record => ['INTERNAL_REQUESTED', 'BOTH_LEVEL'].includes(record.requestMode)))
      })
      .catch(error => toast.error(error.response?.data?.message || 'Stock requests load nahi hue'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  useEffect(() => {
    Promise.all([
      api.get('/products').catch(() => ({ data: { data: [] } })),
      api.get('/stores').catch(() => ({ data: { data: [] } }))
    ]).then(([productRes, storeRes]) => {
      setProducts(productRes.data.data || [])
      setStores(storeRes.data.data || [])
    })
  }, [])

  const counts = useMemo(() => records.reduce((acc, record) => {
    acc.ALL += 1
    acc[record.status] = (acc[record.status] || 0) + 1
    return acc
  }, { ALL: 0, PENDING: 0, APPROVED: 0, REJECTED: 0 }), [records])

  const filteredRecords = useMemo(() => {
    const rank = { PENDING: 0, APPROVED: 1, REJECTED: 2 }
    return records
      .filter(record => activeStatus === 'ALL' || record.status === activeStatus)
      .filter(record => !modeFilter || record.requestMode === modeFilter)
      .filter(record => !sourceFilter || record.sourceReferenceType === sourceFilter)
      .filter(record => recordFilterIds === null || recordFilterIds.includes(record.id))
      .sort((a, b) => {
        const statusSort = (rank[a.status] ?? 9) - (rank[b.status] ?? 9)
        if (statusSort !== 0) return statusSort
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      })
  }, [activeStatus, modeFilter, sourceFilter, recordFilterIds, records])

  const pagination = useRecordPagination(filteredRecords, {
    resetKey: JSON.stringify({ activeStatus, modeFilter, sourceFilter, recordFilterIds })
  })

  const openDecision = (record, status) => {
    setDecisionRecord(record)
    setDecision({ status, approvalRemark: '' })
  }

  const submitDecision = async () => {
    if (!decisionRecord) return
    setBusyId(decisionRecord.id)
    try {
      await api.put(`/indents/${decisionRecord.id}/approve`, decision)
      toast.success(decision.status === 'APPROVED' ? 'Stock request approved' : 'Stock request rejected')
      setDecisionRecord(null)
      load()
      window.dispatchEvent(new CustomEvent('nexuserp:mutation', { detail: { url: '/indents' } }))
    } catch (error) {
      toast.error(error.response?.data?.message || 'Decision save nahi hua')
    } finally {
      setBusyId('')
    }
  }

  const deleteRecord = async (record) => {
    if (record.status !== 'PENDING') {
      toast.error('Approved/Rejected request delete karne se pehle Reopen karein.')
      return
    }
    if (!window.confirm(`${record.indentNo} delete karna hai?`)) return
    setBusyId(record.id)
    try {
      await api.delete(`/indents/${record.id}`)
      toast.success('Stock request deleted')
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Request delete nahi hua')
    } finally {
      setBusyId('')
    }
  }

  const reopenRecord = async (record) => {
    if (!window.confirm(`${record.indentNo} reopen karna hai? Iske baad delete/edit allowed hoga.`)) return
    setBusyId(record.id)
    try {
      await api.put(`/indents/${record.id}/reopen-approval`)
      toast.success('Request reopened')
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Request reopen nahi hua')
    } finally {
      setBusyId('')
    }
  }

  const openIssue = (record) => {
    const firstLine = (record.items || []).find(line => openQty(line) > 0)
    const firstProduct = products.find(product => product.itemId === firstLine?.itemId && Number(product.quantity || 0) > 0)
    setIssueRecord(record)
    setIssueForm({
      itemId: firstLine?.itemId || '',
      productId: firstProduct?.id || '',
      movementType: 'OUT',
      quantity: firstLine ? Math.min(openQty(firstLine), Number(firstLine.stockInHand || 0)) || openQty(firstLine) : '',
      fromStoreId: firstProduct?.storeId || '',
      toStoreId: '',
      remark: `Against stock request ${record.indentNo}`
    })
  }

  const issueItemOptions = useMemo(() => (
    (issueRecord?.items || []).map(line => ({
      value: line.itemId,
      label: `${line.item?.itemCode || ''} - ${line.item?.itemName || 'Item'}`,
      subLabel: `Requested ${qty(openQty(line))} ${unit(line)} | Stock ${qty(line.stockInHand)}`
    }))
  ), [issueRecord])

  const issueProducts = useMemo(() => (
    products.filter(product => product.itemId === issueForm.itemId && Number(product.quantity || 0) > 0)
  ), [issueForm.itemId, products])

  const submitIssue = async () => {
    if (!issueRecord) return
    if (!issueForm.productId || !issueForm.quantity) return toast.error('Batch aur issue qty select karein')
    if (issueForm.movementType === 'TRANSFER' && !issueForm.toStoreId) return toast.error('Transfer ke liye destination store select karein')
    setBusyId(issueRecord.id)
    try {
      await api.post('/movements', {
        ...issueForm,
        quantity: Number(issueForm.quantity),
        toStoreId: issueForm.movementType === 'TRANSFER' ? issueForm.toStoreId : ''
      })
      toast.success(issueForm.movementType === 'TRANSFER' ? 'Stock transferred' : 'Stock issued')
      setIssueRecord(null)
      load()
      window.dispatchEvent(new CustomEvent('nexuserp:mutation', { detail: { url: '/movements' } }))
    } catch (error) {
      toast.error(error.response?.data?.message || 'Stock movement save nahi hua')
    } finally {
      setBusyId('')
    }
  }

  const printRecord = (record) => {
    const rows = (record.items || []).map(line => {
      const requested = openQty(line)
      const stock = Number(line.stockInHand || 0)
      return `<tr><td>${line.item?.itemCode || ''}<br/><b>${line.item?.itemName || '-'}</b></td><td>${qty(requested)} ${unit(line)}</td><td>${qty(stock)} ${unit(line)}</td><td>${qty(Math.max(0, requested - stock))} ${unit(line)}</td><td>${line.remark || '-'}</td></tr>`
    }).join('')
    const printWindow = window.open('', '_blank', 'width=980,height=1200')
    if (!printWindow) return window.print()
    printWindow.document.write(`<!doctype html><html><head><title>${record.indentNo}</title><style>
      body{font-family:Arial,sans-serif;padding:24px;color:#111827} h1{font-size:22px;margin:0 0 4px} .muted{color:#64748b;font-size:12px;text-transform:uppercase;font-weight:700}
      .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:18px 0}.box{border:1px solid #d1d5db;border-radius:10px;padding:10px}.label{font-size:10px;color:#64748b;text-transform:uppercase;font-weight:800}.value{font-size:13px;font-weight:800;margin-top:4px}
      table{width:100%;border-collapse:collapse;margin-top:18px}th,td{border:1px solid #d1d5db;padding:9px;text-align:left;font-size:12px}th{background:#f1f5f9;text-transform:uppercase;font-size:10px}
    </style></head><body><p class="muted">Stock Request / Indent</p><h1>${record.indentNo}</h1>
      <div class="grid"><div class="box"><div class="label">Requester</div><div class="value">${record.requestedBy?.name || '-'}</div></div><div class="box"><div class="label">Status</div><div class="value">${record.status}</div></div><div class="box"><div class="label">Date</div><div class="value">${date(record.createdAt)}</div></div></div>
      <table><thead><tr><th>Item</th><th>Requested</th><th>Stock</th><th>Shortage</th><th>Remark</th></tr></thead><tbody>${rows}</tbody></table>
      <script>window.onload=()=>{window.focus();window.print();}</script></body></html>`)
    printWindow.document.close()
  }

  const resetFilters = () => {
    setActiveStatus('PENDING')
    setModeFilter('')
    setSourceFilter('')
    setRecordFilterIds(null)
  }

  return (
    <div className="record-page-shell animate-fade-in pb-4">
      <PageHeader
        title="Stock Requests"
        subtitle="Internal stock demand aur stock + purchase requests ko yahin se approve/reject karein."
        icon={<ClipboardCheck size={28} className="text-cyan-400" />}
        actions={(
          <button type="button" onClick={load} className="btn-secondary px-4">
            <RotateCcw size={14} />
            Refresh
          </button>
        )}
      />

      <section className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {statusTabs.map(tab => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setActiveStatus(tab.value)}
            className={`rounded-xl px-4 py-3 text-left text-xs font-black uppercase transition ${activeStatus === tab.value ? tab.active : tab.idle}`}
          >
            <span className="block text-[10px] opacity-75">{tab.label}</span>
            <span className="mt-1 block text-lg">{counts[tab.value] || 0}</span>
          </button>
        ))}
      </section>

      <section className="rounded-[20px] border border-slate-200/80 bg-white/85 p-4 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(260px,1fr)_minmax(220px,0.45fr)_auto] xl:items-end">
          <RecordSearchFilter
            label="Stock Request Search"
            records={records}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="All Stock Requests"
            getLabel={record => `${record.indentNo || ''} - ${record.requestedBy?.name || ''} - ${record.status || ''}`}
          />
          <ExcelFilter
            label="Request Type"
            options={requestModeOptions}
            value={modeFilter}
            onChange={value => setModeFilter(value || '')}
            placeholder="All Types"
            multiple={false}
          />
          <ExcelFilter
            label="Source"
            options={sourceOptions}
            value={sourceFilter}
            onChange={value => setSourceFilter(value || '')}
            placeholder="All Sources"
            multiple={false}
          />
          <button type="button" onClick={resetFilters} className="btn-secondary h-[42px] px-7">
            <RotateCcw size={14} />
            Reset
          </button>
        </div>
      </section>

      {loading ? <Spinner size="lg" /> : (
        <section className="record-table-card overflow-hidden rounded-[20px] border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1180px]">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Request</th>
                  <th className="table-th">Requester</th>
                  <th className="table-th">Demand</th>
                  <th className="table-th">Stock Position</th>
                  <th className="table-th">Status</th>
                  <th className="table-th sticky right-0 z-30 w-36 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                {!pagination.pageRecords.length ? (
                  <tr><td colSpan={6} className="p-4"><Empty message="Stock request nahi mile" /></td></tr>
                ) : pagination.pageRecords.map(record => {
                  const summary = stockSummary(record)
                  return (
                    <tr key={record.id} className="transition hover:bg-slate-50/80 dark:hover:bg-white/[0.03]">
                      <td className="px-6 py-4">
                        <p className="font-mono text-xs font-black text-blue-600 dark:text-cyan-300">{record.indentNo}</p>
                        <p className="mt-1 text-[10px] font-black uppercase text-slate-500">{requestModeLabel[record.requestMode] || record.requestMode}</p>
                        <p className="mt-1 text-[10px] font-bold uppercase text-slate-500">Created {date(record.createdAt)}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-xs font-black uppercase text-slate-900 dark:text-white">{record.requestedBy?.name || '-'}</p>
                        <p className="mt-1 text-[10px] font-bold uppercase text-slate-500">{record.requestedBy?.department || record.requestedBy?.employeeCode || '-'}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm font-black text-slate-900 dark:text-white">{record.items?.length || 0} Items</p>
                        <p className="mt-1 text-[10px] font-bold uppercase text-slate-500">Requested {qty(summary.requestQty)}</p>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap gap-2">
                          <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-[10px] font-black uppercase text-emerald-500">Stock {qty(summary.stockQty)}</span>
                          <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1 text-[10px] font-black uppercase text-amber-500">Short {qty(summary.shortageQty)}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <Badge status={record.status} />
                        {record.approvalRemark && <p className="mt-2 max-w-[220px] truncate text-[10px] font-bold uppercase text-slate-500">{record.approvalRemark}</p>}
                      </td>
                      <td className="sticky right-0 z-10 bg-white/95 px-4 py-4 text-center shadow-[-18px_0_30px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95">
                        <div className="flex items-center justify-center gap-2">
                          <button type="button" onClick={() => setSelected(record)} className="btn-secondary !h-9 !w-9 !p-0" title="View request" aria-label="View request">
                            <Eye size={15} />
                          </button>
                          <button type="button" onClick={() => printRecord(record)} className="btn-secondary !h-9 !w-9 !p-0 text-indigo-500 hover:!bg-indigo-600 hover:!text-white" title="Print preview">
                            <Printer size={15} />
                          </button>
                          {record.status === 'PENDING' && (
                            <>
                              <button disabled={busyId === record.id} type="button" onClick={() => openDecision(record, 'APPROVED')} className="rounded-xl bg-emerald-500/10 p-2 text-emerald-500 transition hover:bg-emerald-600 hover:text-white disabled:opacity-50" title="Approve">
                                <CheckCircle2 size={15} />
                              </button>
                              <button disabled={busyId === record.id} type="button" onClick={() => openDecision(record, 'REJECTED')} className="rounded-xl bg-red-500/10 p-2 text-red-500 transition hover:bg-red-600 hover:text-white disabled:opacity-50" title="Reject">
                                <XCircle size={15} />
                              </button>
                              <button disabled={busyId === record.id} type="button" onClick={() => deleteRecord(record)} className="rounded-xl bg-red-500/10 p-2 text-red-500 transition hover:bg-red-600 hover:text-white disabled:opacity-50" title="Delete wrong request">
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                          {record.status === 'APPROVED' && (
                            <button type="button" onClick={() => openIssue(record)} className="rounded-xl bg-blue-500/10 p-2 text-blue-500 transition hover:bg-blue-600 hover:text-white" title="Issue or transfer stock">
                              <Send size={15} />
                            </button>
                          )}
                          {record.status !== 'PENDING' && (
                            <button disabled={busyId === record.id} type="button" onClick={() => reopenRecord(record)} className="rounded-xl bg-amber-500/10 p-2 text-amber-500 transition hover:bg-amber-600 hover:text-white disabled:opacity-50" title="Reopen for correction/delete">
                              <Undo2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={pagination.page}
            totalRecords={pagination.totalRecords}
            pageSize={pagination.pageSize}
            onPageChange={pagination.setPage}
            label="stock requests"
          />
        </section>
      )}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title="Stock Request Detail" size="lg">
        {selected && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {[
                ['Request No', selected.indentNo],
                ['Request Type', requestModeLabel[selected.requestMode] || selected.requestMode],
                ['Status', <Badge key="status" status={selected.status} />],
                ['Requester', selected.requestedBy?.name || '-'],
                ['Created', date(selected.createdAt)],
                ['Due Date', date(selected.dueDate)]
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/5">
                  <p className="text-[10px] font-black uppercase text-slate-500">{label}</p>
                  <div className="mt-1 text-sm font-black uppercase text-slate-900 dark:text-white">{value}</div>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10">
              <table className="w-full min-w-[760px] text-left">
                <thead className="table-head">
                  <tr>
                    <th className="table-th">Item</th>
                    <th className="table-th">Requested</th>
                    <th className="table-th">Stock</th>
                    <th className="table-th">Shortage</th>
                    <th className="table-th">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                  {(selected.items || []).map(line => {
                    const requested = openQty(line)
                    const stock = Number(line.stockInHand || 0)
                    return (
                      <tr key={line.id}>
                        <td className="px-4 py-3">
                          <p className="text-xs font-black uppercase text-slate-900 dark:text-white">{line.item?.itemName || '-'}</p>
                          <p className="mt-1 font-mono text-[10px] font-bold text-cyan-500">{line.item?.itemCode || '-'}</p>
                        </td>
                        <td className="px-4 py-3 text-sm font-black">{qty(requested)} {unit(line)}</td>
                        <td className="px-4 py-3 text-sm font-black text-emerald-500">{qty(stock)} {unit(line)}</td>
                        <td className="px-4 py-3 text-sm font-black text-amber-500">{qty(Math.max(0, requested - stock))} {unit(line)}</td>
                        <td className="px-4 py-3 text-xs font-bold text-slate-500">{line.remark || '-'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(decisionRecord)} onClose={() => setDecisionRecord(null)} title="Stock Request Approval" size="sm">
        {decisionRecord && (
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
              <p className="font-mono text-sm font-black text-blue-600 dark:text-cyan-300">{decisionRecord.indentNo}</p>
              <p className="mt-1 text-xs font-bold uppercase text-slate-500">{decisionRecord.requestedBy?.name || '-'} - {requestModeLabel[decisionRecord.requestMode] || decisionRecord.requestMode}</p>
            </div>
            <SearchableSelect
              label="Decision"
              options={[{ label: 'Approve Request', value: 'APPROVED' }, { label: 'Reject Request', value: 'REJECTED' }]}
              value={decision.status}
              onChange={value => setDecision(prev => ({ ...prev, status: value }))}
            />
            <div>
              <label className="label">Approval Remark</label>
              <textarea className="input-field text-sm" rows={3} value={decision.approvalRemark} onChange={event => setDecision(prev => ({ ...prev, approvalRemark: event.target.value }))} placeholder="Decision reason..." />
            </div>
            <div className="flex justify-end gap-3">
              <button type="button" className="btn-secondary px-6" onClick={() => setDecisionRecord(null)}>Cancel</button>
              <button type="button" className={decision.status === 'APPROVED' ? 'btn-primary px-8' : 'btn-danger px-8'} onClick={submitDecision} disabled={busyId === decisionRecord.id}>
                Save Decision
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(issueRecord)} onClose={() => setIssueRecord(null)} title="Issue / Transfer Against Indent" size="lg">
        {issueRecord && (
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
              <p className="font-mono text-sm font-black text-blue-600 dark:text-cyan-300">{issueRecord.indentNo}</p>
              <p className="mt-1 text-xs font-bold uppercase text-slate-500">Approved request ke against stock movement create hoga.</p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SearchableSelect label="Indent Item" options={issueItemOptions} value={issueForm.itemId} onChange={value => {
                const nextProduct = products.find(product => product.itemId === value && Number(product.quantity || 0) > 0)
                const line = issueRecord.items?.find(item => item.itemId === value)
                setIssueForm(prev => ({ ...prev, itemId: value, productId: nextProduct?.id || '', fromStoreId: nextProduct?.storeId || '', quantity: line ? Math.min(openQty(line), Number(line.stockInHand || 0)) || openQty(line) : '' }))
              }} />
              <SearchableSelect label="Stock Batch / Source" options={issueProducts.map(product => ({ value: product.id, label: `${product.item?.itemCode || ''} - ${product.batchNo || product.barcode || ''}`, subLabel: `${product.store?.storeName || 'Store'} | Stock ${qty(product.quantity)} ${product.item?.unit?.unitCode || ''}` }))} value={issueForm.productId} onChange={value => {
                const product = products.find(item => item.id === value)
                setIssueForm(prev => ({ ...prev, productId: value, fromStoreId: product?.storeId || prev.fromStoreId }))
              }} />
              <SearchableSelect label="Movement Type" options={[{ label: 'Issue Stock OUT', value: 'OUT' }, { label: 'Transfer Store to Store', value: 'TRANSFER' }]} value={issueForm.movementType} onChange={value => setIssueForm(prev => ({ ...prev, movementType: value, toStoreId: value === 'OUT' ? '' : prev.toStoreId }))} />
              <div>
                <label className="label">Issue / Transfer Qty</label>
                <input className="input-field font-black" type="number" value={issueForm.quantity} onChange={event => setIssueForm(prev => ({ ...prev, quantity: event.target.value }))} />
              </div>
              {issueForm.movementType === 'TRANSFER' && (
                <SearchableSelect label="Destination Store" options={stores.filter(store => store.id !== issueForm.fromStoreId).map(store => ({ value: store.id, label: `${store.storeCode || ''} ${store.storeName}`.trim() }))} value={issueForm.toStoreId} onChange={value => setIssueForm(prev => ({ ...prev, toStoreId: value }))} />
              )}
              <div className={issueForm.movementType === 'TRANSFER' ? '' : 'md:col-span-2'}>
                <label className="label">Remark</label>
                <input className="input-field" value={issueForm.remark} onChange={event => setIssueForm(prev => ({ ...prev, remark: event.target.value }))} />
              </div>
            </div>
            <div className="flex justify-end gap-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
              <button type="button" className="btn-secondary px-6" onClick={() => setIssueRecord(null)}>Cancel</button>
              <button type="button" className="btn-primary px-8" onClick={submitIssue} disabled={busyId === issueRecord.id}>
                <PackageCheck size={16} />
                Save Movement
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
