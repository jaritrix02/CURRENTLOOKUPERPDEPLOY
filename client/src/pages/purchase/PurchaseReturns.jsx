import { useEffect, useMemo, useState } from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import {
  Badge,
  Empty,
  Modal,
  PageHeader,
  RecordPagination,
  RecordSearchFilter,
  SearchableSelect,
  Spinner,
  useRecordPagination
} from '../../components/ui'
import { CheckCircle, Eye, Printer, RotateCcw, Trash2, XCircle } from 'lucide-react'
import { usePermissions } from '../../hooks/usePermissions'

const number = (value) => {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) ? parsed : 0
}

const qty = (value) => number(value).toLocaleString('en-IN', { maximumFractionDigits: 3 })
const dateText = (value) => value ? String(value).slice(0, 10) : '-'
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))

const rejectedLines = grn => (grn?.incomingInspections || [])
  .filter(line => number(line.rejectedQty) > 0)
  .map(line => ({
    itemName: line.item?.itemName || line.itemName || 'Material',
    itemCode: line.item?.itemCode || '',
    unit: line.item?.unit?.unitCode || '',
    receivedQty: number(line.receivedQty),
    acceptedQty: number(line.acceptedQty),
    rejectedQty: number(line.rejectedQty),
    result: line.qcResult || line.status || '-',
    remark: line.remark || ''
  }))

const printReturnPreview = (row = {}) => {
  const grn = row.grn || {}
  const lines = rejectedLines(grn)
  const win = window.open('', '_blank', 'width=980,height=760')
  if (!win) return
  win.document.write(`
    <html>
      <head>
        <title>${escapeHtml(row.returnNo || 'Purchase Return')}</title>
        <style>
          body{font-family:Arial,sans-serif;margin:28px;color:#111827;background:#fff}
          .sheet{max-width:940px;margin:auto;border:1px solid #d1d5db;border-radius:16px;padding:26px}
          .head{display:flex;justify-content:space-between;gap:18px;border-bottom:2px solid #111827;padding-bottom:16px;margin-bottom:18px}
          h1{font-size:24px;margin:0;text-transform:uppercase}
          .sub{font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:.14em;margin-top:4px}
          .stamp{border:2px solid #111827;border-radius:12px;padding:12px 18px;text-align:center;font-weight:900;text-transform:uppercase}
          .grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:16px 0}
          .box{border:1px solid #e5e7eb;border-radius:12px;padding:11px}
          .label{font-size:10px;font-weight:900;color:#64748b;text-transform:uppercase;letter-spacing:.1em}
          .value{font-size:13px;font-weight:900;margin-top:4px;text-transform:uppercase}
          table{width:100%;border-collapse:collapse;margin-top:14px}
          th,td{border-bottom:1px solid #e5e7eb;padding:10px;text-align:left;font-size:12px;vertical-align:top}
          th{background:#f8fafc;text-transform:uppercase;font-size:10px;color:#475569;letter-spacing:.1em}
          .total{text-align:right;font-size:18px;font-weight:900;margin-top:18px}
          @media print{body{margin:0}.sheet{border:0;border-radius:0}}
        </style>
      </head>
      <body>
        <div class="sheet">
          <div class="head">
            <div>
              <div class="sub">Nu-Cork Products (P) Ltd.</div>
              <h1>Purchase Return Note</h1>
              <div class="sub">Rejected material return against GRN / Incoming QC</div>
            </div>
            <div class="stamp">${escapeHtml(row.status || 'PENDING')}<br>${escapeHtml(row.returnNo || '-')}</div>
          </div>
          <div class="grid">
            <div class="box"><div class="label">Return No</div><div class="value">${escapeHtml(row.returnNo || '-')}</div></div>
            <div class="box"><div class="label">Return Date</div><div class="value">${escapeHtml(dateText(row.date))}</div></div>
            <div class="box"><div class="label">Status</div><div class="value">${escapeHtml(row.status || '-')}</div></div>
            <div class="box"><div class="label">GRN</div><div class="value">${escapeHtml(grn.grnNo || '-')}</div></div>
            <div class="box"><div class="label">PO</div><div class="value">${escapeHtml(grn.po?.poNo || '-')}</div></div>
            <div class="box"><div class="label">Gate Pass</div><div class="value">${escapeHtml(grn.gatePass?.gatePassNo || '-')}</div></div>
            <div class="box"><div class="label">Vendor</div><div class="value">${escapeHtml(grn.po?.vendor?.companyName || '-')}</div></div>
            <div class="box"><div class="label">Rejected Qty</div><div class="value">${escapeHtml(qty(grn.rejectedQty))}</div></div>
            <div class="box"><div class="label">Return Qty</div><div class="value">${escapeHtml(qty(row.returnQty))}</div></div>
          </div>
          <div class="box"><div class="label">Return Reason</div><div class="value">${escapeHtml(row.reason || '-')}</div></div>
          <table>
            <thead><tr><th>Item</th><th>Received</th><th>Accepted</th><th>Rejected</th><th>QC Result</th><th>Remark</th></tr></thead>
            <tbody>
              ${lines.length ? lines.map(line => `
                <tr>
                  <td><b>${escapeHtml(line.itemName)}</b><br><span class="sub">${escapeHtml(line.itemCode)} ${escapeHtml(line.unit)}</span></td>
                  <td>${escapeHtml(qty(line.receivedQty))}</td>
                  <td>${escapeHtml(qty(line.acceptedQty))}</td>
                  <td>${escapeHtml(qty(line.rejectedQty))}</td>
                  <td>${escapeHtml(line.result)}</td>
                  <td>${escapeHtml(line.remark || '-')}</td>
                </tr>
              `).join('') : '<tr><td colspan="6">Rejected line detail available nahi hai.</td></tr>'}
            </tbody>
          </table>
          <div class="total">Total Return Qty: ${escapeHtml(qty(row.returnQty))}</div>
          <div class="grid" style="margin-top:26px">
            <div class="box"><div class="label">Prepared By</div><div class="value">Store / Purchase</div></div>
            <div class="box"><div class="label">Approved By</div><div class="value">${row.approvalDate ? 'Approved' : '-'}</div></div>
            <div class="box"><div class="label">Vendor Acknowledgement</div><div class="value">&nbsp;</div></div>
          </div>
        </div>
        <script>setTimeout(() => window.print(), 300);</script>
      </body>
    </html>
  `)
  win.document.close()
}

export default function PurchaseReturns() {
  const { canDeleteSingle, canDeleteMulti } = usePermissions('purchase_returns')
  const [list, setList] = useState([])
  const [grns, setGRNs] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [viewRecord, setViewRecord] = useState(null)
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const [form, setForm] = useState({ grnId: '', returnQty: '', reason: '' })

  const load = async () => {
    setLoading(true)
    try {
      const [returnRes, grnRes] = await Promise.all([
        api.get('/purchase-returns'),
        api.get('/grn')
      ])
      setList(returnRes.data.data || [])
      setGRNs(grnRes.data.data || [])
    } catch (error) {
      toast.error(error.response?.data?.message || 'Purchase return data load nahi ho paaya')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const usedByGrn = useMemo(() => {
    const map = new Map()
    list.forEach(row => {
      if (row.status === 'REJECTED' || !row.grnId) return
      map.set(row.grnId, (map.get(row.grnId) || 0) + number(row.returnQty))
    })
    return map
  }, [list])

  const grnOptions = useMemo(() => grns
    .filter(grn => (grn.purchaseBills || []).some(bill => bill.status === 'APPROVED'))
    .map(grn => {
      const rejectedQty = number(grn.rejectedQty)
      const usedQty = usedByGrn.get(grn.id) || 0
      const balanceQty = Math.max(0, rejectedQty - usedQty)
      return {
        value: grn.id,
        label: `${grn.grnNo} - ${grn.po?.poNo || 'PO'}`,
        subLabel: `${grn.po?.vendor?.companyName || 'Vendor'} | Rejected ${qty(rejectedQty)} | Return balance ${qty(balanceQty)}`,
        rejectedQty,
        usedQty,
        balanceQty
      }
    })
    .filter(option => option.balanceQty > 0.0001), [grns, usedByGrn])

  const selectedGRN = useMemo(() => grns.find(grn => grn.id === form.grnId), [grns, form.grnId])
  const selectedOption = grnOptions.find(option => option.value === form.grnId)
  const selectedRejectedLines = rejectedLines(selectedGRN)

  const openCreate = () => {
    setForm({ grnId: '', returnQty: '', reason: '' })
    setModal(true)
  }

  const save = async () => {
    const returnQty = number(form.returnQty)
    if (!form.grnId) return toast.error('Rejected balance wala GRN select karein.')
    if (returnQty <= 0) return toast.error('Return qty valid honi chahiye.')
    if (selectedOption && returnQty > selectedOption.balanceQty + 0.0001) {
      return toast.error(`Return qty rejected balance se zyada hai. Balance: ${qty(selectedOption.balanceQty)}`)
    }
    if (!String(form.reason || '').trim()) return toast.error('Return reason required hai.')
    try {
      await api.post('/purchase-returns', {
        grnId: form.grnId,
        returnQty,
        reason: form.reason.trim()
      })
      toast.success('Purchase return created for approval')
      setModal(false)
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Purchase return save nahi ho paaya')
    }
  }

  const decide = async (row, status) => {
    try {
      await api.post(`/purchase-returns/${row.id}/approve`, { status })
      toast.success(`Purchase return ${status.toLowerCase()}`)
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Return approval update nahi ho paaya')
    }
  }

  const cancelApprovedReturn = async (row) => {
    if (row.status !== 'APPROVED') return
    const reason = window.prompt(`Approved return ${row.returnNo} cancel/reverse karne ka reason enter karein:`)?.trim()
    if (!reason) return toast.error('Cancel reason required hai')
    try {
      await api.post(`/purchase-returns/${row.id}/cancel`, { reason })
      toast.success('Approved return cancelled/reversed')
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Return cancel nahi ho paaya')
    }
  }

  const handleDelete = async (row) => {
    if (row.status === 'APPROVED') return toast.error('Approved Purchase Return delete nahi ho sakta.')
    if (!window.confirm('Delete this purchase return?')) return
    try {
      await api.delete(`/purchase-returns/${row.id}`)
      toast.success('Return deleted')
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Delete failed')
    }
  }

  const canDeleteReturn = row => row.status !== 'APPROVED'
  const filtered = list.filter(row => {
    const matchesStatus = !statusFilter || row.status === statusFilter
    const matchesExcel = recordFilterIds === null || recordFilterIds.includes(row.id)
    return matchesStatus && matchesExcel
  })
  const pagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ statusFilter, recordFilterIds }),
    pageSize: 50
  })
  const pageRecords = pagination.pageRecords
  const deletablePageRecords = pageRecords.filter(canDeleteReturn)
  const allPageSelected = deletablePageRecords.length > 0 && deletablePageRecords.every(row => selectedIds.includes(row.id))
  const toggleSelect = (row) => {
    if (!canDeleteReturn(row)) return toast.error('Approved Purchase Return select/delete nahi ho sakta.')
    setSelectedIds(current => current.includes(row.id) ? current.filter(item => item !== row.id) : [...current, row.id])
  }
  const toggleSelectAll = () => {
    if (allPageSelected) {
      setSelectedIds(current => current.filter(id => !deletablePageRecords.some(row => row.id === id)))
      return
    }
    setSelectedIds(current => [...new Set([...current, ...deletablePageRecords.map(row => row.id)])])
  }
  const deleteSelected = async () => {
    if (!selectedIds.length) return
    if (!canDeleteMulti && selectedIds.length > 1) return toast.error('Multiple purchase returns delete karne ki permission nahi hai.')
    if (!window.confirm(`${selectedIds.length} selected purchase return delete karne hain?`)) return
    try {
      await Promise.all(selectedIds.map(id => api.delete(`/purchase-returns/${id}`)))
      toast.success('Selected returns deleted')
      setSelectedIds([])
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Selected delete failed')
    }
  }

  return (
    <div className="record-page-shell">
      <PageHeader
        title="Purchase Returns"
        subtitle="Incoming QC rejected material ke against vendor return authorization."
        actions={(
          <>
            {selectedIds.length > 0 && (
              <button className="btn-danger" onClick={deleteSelected} disabled={!canDeleteSingle && !canDeleteMulti}>
                <Trash2 size={15} /> Delete Selected ({selectedIds.length})
              </button>
            )}
            <button className="btn-primary" onClick={openCreate}>+ New Return</button>
          </>
        )}
      />

      <div className="record-filter-card card grid gap-2 border-slate-200 bg-white/70 px-4 py-2.5 shadow-sm backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:grid-cols-[minmax(0,1fr)_minmax(180px,240px)_44px] md:items-end">
        <RecordSearchFilter
          label="Return Search"
          records={list}
          getLabel={row => `${row.returnNo || ''} - ${row.grn?.grnNo || ''} - ${row.grn?.po?.vendor?.companyName || ''} - ${row.reason || ''}`}
          value={recordFilterIds}
          onChange={setRecordFilterIds}
          placeholder="All Returns"
          compact
        />
        <SearchableSelect
          label="Approval Status"
          placeholder="All Status"
          options={[
            { value: '', label: 'All Status' },
            { value: 'PENDING', label: 'Pending' },
            { value: 'APPROVED', label: 'Approved' },
            { value: 'REJECTED', label: 'Rejected' }
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
        />
        <button type="button" onClick={() => { setStatusFilter(''); setRecordFilterIds(null) }} className="btn-secondary !h-9 !w-11 !p-0" title="Reset filters">
          <RotateCcw size={14} />
        </button>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card table-container">
          <table className="w-full min-w-[1180px]">
            <thead className="table-head">
              <tr>
                <th className="w-14 px-6 py-4">
                  <input type="checkbox" checked={allPageSelected} onChange={toggleSelectAll} disabled={!deletablePageRecords.length} className="h-4 w-4 rounded border-slate-300 accent-blue-600 disabled:opacity-40" />
                </th>
                {['Return No', 'GRN / Vendor', 'Rejected Qty', 'Return Qty', 'Balance After', 'Reason', 'Status', 'Date', 'Actions'].map(header => (
                  <th key={header} className="table-th">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={10}><Empty message="No purchase returns found" /></td></tr>
              ) : pageRecords.map(row => (
                <tr key={row.id} data-record-id={row.id} className="hover:bg-slate-50 dark:hover:bg-white/5">
                  <td className="table-td">
                    <input type="checkbox" checked={selectedIds.includes(row.id)} onChange={() => toggleSelect(row)} disabled={!canDeleteReturn(row)} className="h-4 w-4 rounded border-slate-300 accent-blue-600 disabled:opacity-40" />
                  </td>
                  <td className="table-td font-mono text-xs font-black text-rose-500">{row.returnNo}</td>
                  <td className="table-td">
                    <p className="text-xs font-black uppercase text-slate-950 dark:text-white">{row.grn?.grnNo}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase text-blue-500">{row.grn?.po?.poNo}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase text-slate-400">{row.grn?.po?.vendor?.companyName}</p>
                  </td>
                  <td className="table-td font-black text-rose-500">{qty(row.grn?.rejectedQty)}</td>
                  <td className="table-td font-black text-amber-500">{qty(row.returnQty)}</td>
                  <td className="table-td font-black text-cyan-500">{qty(row.returnBalanceAfterThis)}</td>
                  <td className="table-td max-w-[260px] text-xs font-bold text-slate-500">{row.reason}</td>
                  <td className="table-td"><Badge status={row.status} /></td>
                  <td className="table-td text-xs font-bold text-slate-400">{dateText(row.date)}</td>
                  <td className="table-td">
                    <div className="flex flex-wrap justify-end gap-2">
                      <button onClick={() => setViewRecord(row)} className="btn-secondary !h-9 !w-9 !p-0 text-blue-600 hover:!bg-blue-600 hover:!text-white" title="View Return"><Eye size={15} /></button>
                      <button onClick={() => printReturnPreview(row)} className="btn-secondary !h-9 !w-9 !p-0 text-slate-600 hover:!bg-slate-700 hover:!text-white" title="Print Preview"><Printer size={15} /></button>
                      {row.status === 'PENDING' && (
                        <>
                          <button onClick={() => decide(row, 'APPROVED')} className="btn-secondary !h-9 !w-9 !p-0 text-emerald-600 hover:!bg-emerald-600 hover:!text-white" title="Approve Return"><CheckCircle size={15} /></button>
                          <button onClick={() => decide(row, 'REJECTED')} className="btn-secondary !h-9 !w-9 !p-0 text-rose-600 hover:!bg-rose-600 hover:!text-white" title="Reject Return"><XCircle size={15} /></button>
                        </>
                      )}
                      {row.status === 'APPROVED' && (
                        <button onClick={() => cancelApprovedReturn(row)} className="btn-secondary !h-9 !w-9 !p-0 text-rose-600 hover:!bg-rose-600 hover:!text-white" title="Cancel / Reverse Approved Return"><XCircle size={15} /></button>
                      )}
                      {canDeleteSingle && canDeleteReturn(row) && (
                        <button onClick={() => handleDelete(row)} className="btn-danger-icon" title="Delete Return"><Trash2 size={15} /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="purchase returns" />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title="New Purchase Return" size="lg">
        <div className="space-y-5">
          <SearchableSelect
            label="GRN With Rejected Balance *"
            placeholder="Select rejected GRN..."
            options={grnOptions}
            value={form.grnId}
            onChange={value => {
              const option = grnOptions.find(item => item.value === value)
              setForm(current => ({ ...current, grnId: value, returnQty: option ? option.balanceQty : '' }))
            }}
          />
          {selectedGRN && (
            <div className="rounded-2xl border border-rose-400/20 bg-rose-400/5 p-4">
              <div className="grid gap-3 text-xs font-bold uppercase text-slate-500 dark:text-slate-400 md:grid-cols-4">
                <div><span className="block text-[10px] tracking-widest">GRN</span><b className="text-slate-950 dark:text-white">{selectedGRN.grnNo}</b></div>
                <div><span className="block text-[10px] tracking-widest">Vendor</span><b className="text-slate-950 dark:text-white">{selectedGRN.po?.vendor?.companyName}</b></div>
                <div><span className="block text-[10px] tracking-widest">Rejected Qty</span><b className="text-rose-500">{qty(selectedOption?.rejectedQty)}</b></div>
                <div><span className="block text-[10px] tracking-widest">Return Balance</span><b className="text-cyan-500">{qty(selectedOption?.balanceQty)}</b></div>
              </div>
              <div className="mt-4 overflow-hidden rounded-xl border border-white/10">
                <table className="w-full min-w-[720px]">
                  <thead className="table-head"><tr>{['Item', 'Received', 'Accepted', 'Rejected', 'QC Result'].map(header => <th key={header} className="table-th">{header}</th>)}</tr></thead>
                  <tbody>
                    {selectedRejectedLines.map(line => (
                      <tr key={`${line.itemCode}-${line.itemName}`}>
                        <td className="table-td"><p className="text-xs font-black uppercase">{line.itemName}</p><p className="text-[10px] font-bold text-cyan-400">{line.itemCode} {line.unit}</p></td>
                        <td className="table-td font-black">{qty(line.receivedQty)}</td>
                        <td className="table-td font-black text-emerald-500">{qty(line.acceptedQty)}</td>
                        <td className="table-td font-black text-rose-500">{qty(line.rejectedQty)}</td>
                        <td className="table-td font-black">{line.result}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-[220px_1fr]">
            <div>
              <label className="label">Return Quantity *</label>
              <input type="number" min="0" max={selectedOption?.balanceQty || undefined} step="0.001" className="input-field font-black" value={form.returnQty} onChange={event => setForm(current => ({ ...current, returnQty: event.target.value }))} />
            </div>
            <div>
              <label className="label">Reason *</label>
              <textarea className="input-field" rows={3} value={form.reason} onChange={event => setForm(current => ({ ...current, reason: event.target.value }))} placeholder="Damaged, rejected in QC, wrong material, vendor replacement..." />
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-danger" onClick={save}>Create Return</button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(viewRecord)} onClose={() => setViewRecord(null)} title={`Purchase Return View - ${viewRecord?.returnNo || ''}`} size="lg">
        {viewRecord && (
          <div className="space-y-5">
            <div className="grid gap-3 md:grid-cols-4">
              {[
                ['Return No', viewRecord.returnNo],
                ['GRN', viewRecord.grn?.grnNo],
                ['Vendor', viewRecord.grn?.po?.vendor?.companyName],
                ['Status', <Badge key="status" status={viewRecord.status} />],
                ['Rejected Qty', qty(viewRecord.grn?.rejectedQty)],
                ['Return Qty', qty(viewRecord.returnQty)],
                ['Balance After', qty(viewRecord.returnBalanceAfterThis)],
                ['Date', dateText(viewRecord.date)]
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/5">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</p>
                  <div className="mt-1 text-xs font-black uppercase text-slate-950 dark:text-white">{value || '-'}</div>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Reason</p>
              <p className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">{viewRecord.reason}</p>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
              <table className="w-full min-w-[760px]">
                <thead className="table-head"><tr>{['Item', 'Received', 'Accepted', 'Rejected', 'QC Result', 'Remark'].map(header => <th key={header} className="table-th">{header}</th>)}</tr></thead>
                <tbody>
                  {rejectedLines(viewRecord.grn).map(line => (
                    <tr key={`${line.itemCode}-${line.itemName}`}>
                      <td className="table-td"><p className="text-xs font-black uppercase">{line.itemName}</p><p className="text-[10px] font-bold text-cyan-400">{line.itemCode} {line.unit}</p></td>
                      <td className="table-td font-black">{qty(line.receivedQty)}</td>
                      <td className="table-td font-black text-emerald-500">{qty(line.acceptedQty)}</td>
                      <td className="table-td font-black text-rose-500">{qty(line.rejectedQty)}</td>
                      <td className="table-td font-black">{line.result}</td>
                      <td className="table-td text-xs font-bold text-slate-500">{line.remark || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-3">
              <button className="btn-secondary" onClick={() => printReturnPreview(viewRecord)}><Printer size={15} /> Print Preview</button>
              <button className="btn-primary" onClick={() => setViewRecord(null)}>Close</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
