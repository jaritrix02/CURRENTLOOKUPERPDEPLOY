import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { motion, AnimatePresence } from 'framer-motion'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, Badge, PageHeader, Spinner, Empty, SearchableSelect, ExportButton, RecordPagination, useRecordPagination, RecordSearchFilter } from '../../components/ui'
import { usePermissions } from '../../hooks/usePermissions'
import POPrintTemplate from '../../components/ui/POPrintTemplate'
import {
  ShoppingCart, Plus, RotateCcw,
  Printer, CheckCircle, Eye, Shield, Trash2, Package
} from 'lucide-react'
import { exportToCSV } from '../../utils/exportUtils'

const STATUS_CARDS = [
  {
    value: 'PENDING',
    label: 'Pending',
    active: 'bg-amber-500 text-white shadow-md shadow-amber-500/15',
    idle: 'bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300'
  },
  {
    value: 'APPROVED',
    label: 'Approved',
    active: 'bg-emerald-600 text-white shadow-md shadow-emerald-500/15',
    idle: 'bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300'
  },
  {
    value: 'REJECTED',
    label: 'Rejected',
    active: 'bg-red-600 text-white shadow-md shadow-red-500/15',
    idle: 'bg-red-500/10 text-red-700 hover:bg-red-500/15 dark:text-red-300'
  },
  {
    value: 'COMPLETED',
    label: 'Completed',
    active: 'bg-indigo-600 text-white shadow-md shadow-indigo-500/15',
    idle: 'bg-indigo-500/10 text-indigo-700 hover:bg-indigo-500/15 dark:text-indigo-300'
  },
  {
    value: 'ALL',
    label: 'All Records',
    active: 'bg-blue-600 text-white shadow-md shadow-blue-500/15',
    idle: 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
  }
]

const approvalOptions = [
  { value: 'APPROVED', label: 'Approve Request' },
  { value: 'REJECTED', label: 'Reject Request' }
]

const formatMoney = value => Number(value || 0).toLocaleString('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})

const formatQty = value => Number(value || 0).toLocaleString('en-IN', {
  maximumFractionDigits: 3
})

const splitLines = value => String(value || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean)

const receivingText = po => {
  const summary = po.receivingSummary || {}
  if (summary.fulfillmentStatus === 'FULLY_RECEIVED') return 'Fully Received'
  if (summary.fulfillmentStatus === 'PARTIAL_RECEIVED') return 'Partial Received'
  return 'Not Received'
}

export default function PurchaseOrders() {
  const { canDeleteSingle, canDeleteMulti } = usePermissions('purchase_orders')
  const { user } = useSelector(s => s.auth)
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [isPreview, setIsPreview] = useState(false)
  const [printData, setPrintData] = useState(null)
  const [detailModal, setDetailModal] = useState(false)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [search, setSearch] = useState(searchParams.get('search') || '')
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])

  const [approveModal, setApproveModal] = useState(false)
  const [selected, setSelected] = useState(null)
  const [approveData, setApproveData] = useState({ status: 'APPROVED', approvalRemark: '' })
  const printContentRef = useRef(null)

  const load = async () => {
    setLoading(true)
    try {
      const res = await api.get('/purchase-orders')
      setList(res.data.data || [])
    } catch (e) {
      toast.error('Surveillance failure: Unable to retrieve ledger')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  useEffect(() => {
    setSearch(searchParams.get('search') || '')
  }, [searchParams])

  const statusCounts = useMemo(() => list.reduce((acc, po) => {
    acc.ALL += 1
    acc[po.status] = (acc[po.status] || 0) + 1
    return acc
  }, { ALL: 0, PENDING: 0, APPROVED: 0, REJECTED: 0, COMPLETED: 0 }), [list])

  const filtered = useMemo(() => list.filter(po => {
    const s = search.toLowerCase()
    const matchesSearch = !s ||
      po.poNo?.toLowerCase().includes(s) ||
      po.vendor?.companyName?.toLowerCase().includes(s) ||
      po.indent?.indentNo?.toLowerCase().includes(s) ||
      po.indent?.requestedBy?.name?.toLowerCase().includes(s) ||
      po.department?.name?.toLowerCase().includes(s)

    const matchesStatus = statusFilter === 'ALL' || po.status === statusFilter
    const matchesRecord = recordFilterIds === null || recordFilterIds.includes(po.id)
    return matchesSearch && matchesStatus && matchesRecord
  }), [list, recordFilterIds, search, statusFilter])

  const poPagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ search, statusFilter, recordFilterIds })
  })
  const pageRecords = poPagination.pageRecords
  const allPageSelected = pageRecords.length > 0 && pageRecords.every(po => selectedIds.includes(po.id))

  const toggleSelect = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id])
  }

  const toggleSelectAll = () => {
    if (allPageSelected) {
      setSelectedIds(prev => prev.filter(id => !pageRecords.some(po => po.id === id)))
      return
    }
    setSelectedIds(prev => [...new Set([...prev, ...pageRecords.map(po => po.id)])])
  }

  const openApproval = (po, status = 'APPROVED') => {
    setSelected(po)
    setApproveData({ status, approvalRemark: po.approvalRemark || '' })
    setApproveModal(true)
  }

  const handleExport = () => {
    const headers = [
      { label: 'PO NUMBER', key: 'poNo' },
      { label: 'VENDOR', key: 'vendor.companyName' },
      { label: 'DEPARTMENT', key: 'department.name' },
      { label: 'DATE', key: 'date' },
      { label: 'TOTAL AMOUNT', key: 'totalAmount' },
      { label: 'STATUS', key: 'status' }
    ]
    exportToCSV(filtered, 'Purchase_Orders_Registry', headers)
    toast.success('Ledger Exported Successfully')
  }

  const handleApprove = async () => {
    if (!selected) return
    const tid = toast.loading('Authorizing Transaction...')
    try {
      await api.post(`/purchase-orders/${selected.id}/approve`, approveData)
      toast.success('Authorization Complete', { id: tid })
      setApproveModal(false)
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Authorization Failed', { id: tid })
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this purchase order?')) return
    const tid = toast.loading('Deleting...')
    try {
      await api.delete(`/purchase-orders/${id}`)
      toast.success('Purchase order deleted', { id: tid })
      setSelectedIds(prev => prev.filter(item => item !== id))
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Delete failed', { id: tid })
    }
  }

  const deleteSelected = async () => {
    const selectedRecords = list.filter(po => selectedIds.includes(po.id))
    if (!selectedRecords.length) return
    if (!canDeleteMulti && selectedRecords.length > 1) {
      toast.error('Multiple purchase orders delete karne ki permission nahi hai.')
      return
    }
    if (!window.confirm(`${selectedRecords.length} selected purchase order delete karne hain?`)) return
    const tid = toast.loading('Deleting selected purchase orders...')
    try {
      await Promise.all(selectedRecords.map(po => api.delete(`/purchase-orders/${po.id}`)))
      toast.success('Selected purchase orders deleted', { id: tid })
      setSelectedIds([])
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Selected delete failed', { id: tid })
    }
  }

  const handlePrintDocument = () => {
    const printContent = printContentRef.current
    if (!printContent) {
      window.print()
      return
    }

    const styleMarkup = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map(node => node.outerHTML)
      .join('\n')
    const printWindow = window.open('', '_blank', 'width=980,height=1200')

    if (!printWindow) {
      window.print()
      return
    }

    printWindow.document.write(`<!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <base href="${window.location.origin}/" />
          <title>${printData?.poNo || 'Purchase Order'}</title>
          ${styleMarkup}
          <style>
            @page { margin: 8mm; size: auto; }
            html, body {
              width: auto !important;
              height: auto !important;
              min-height: 0 !important;
              margin: 0 !important;
              padding: 0 !important;
              overflow: visible !important;
              background: #fff !important;
            }
            body {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            body *, .po-print-window, .po-print-window * {
              visibility: visible !important;
            }
            .po-print-window,
            .po-print-window > div,
            .po-print-window > div > div {
              display: block !important;
              width: 100% !important;
              max-width: none !important;
              height: auto !important;
              min-height: 0 !important;
              margin: 0 !important;
              overflow: visible !important;
              border-color: #000 !important;
              box-shadow: none !important;
            }
            .po-print-window table {
              width: 100% !important;
              table-layout: fixed !important;
              page-break-inside: auto !important;
              break-inside: auto !important;
            }
            .po-print-window thead {
              display: table-header-group !important;
            }
            .po-print-window tr {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            .po-print-window th,
            .po-print-window td {
              overflow-wrap: anywhere !important;
              word-break: normal !important;
            }
            .no-print { display: none !important; }
            @media screen { body { padding: 16px !important; } }
          </style>
        </head>
        <body>
          <main class="po-print-window">${printContent.innerHTML}</main>
          <style>@page { margin: 8mm; size: auto; }</style>
          <script>
            window.addEventListener('load', () => {
              setTimeout(() => {
                window.focus();
                window.print();
              }, 300);
            });
          </script>
        </body>
      </html>`)
    printWindow.document.close()
  }

  const poItems = Array.isArray(selected?.items) ? selected.items : []

  return (
    <div className="record-page-shell">
      <PageHeader
        title="Purchase Order Registry"
        subtitle="Approved indent aur direct purchase orders ka single approval ledger."
        icon={<ShoppingCart size={28} className="text-blue-600" />}
        actions={(
          <>
            {selectedIds.length > 0 && (
              <button className="btn-danger" onClick={deleteSelected} disabled={!canDeleteSingle && !canDeleteMulti}>
                <Trash2 size={15} /> Delete Selected ({selectedIds.length})
              </button>
            )}
            <ExportButton onClick={handleExport} />
            <button className="btn-primary" onClick={() => navigate('/purchase/orders/create')}>
              <Plus size={16} /> Create Purchase Order
            </button>
          </>
        )}
      />

        <div className="card grid gap-2 p-2 md:grid-cols-5">
        {STATUS_CARDS.map(card => {
          const selectedCard = statusFilter === card.value
          return (
            <button
              key={card.value}
              type="button"
              onClick={() => setStatusFilter(card.value)}
              className={`rounded-lg px-3 py-2 text-left transition-all ${selectedCard ? card.active : card.idle}`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-[10px] font-black uppercase tracking-widest">{card.label}</span>
                <span className="text-lg font-black">{statusCounts[card.value] || 0}</span>
              </div>
            </button>
          )
        })}
      </div>

      <div className="card grid gap-2 border-slate-200 bg-white/70 px-4 py-2.5 shadow-sm backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:grid-cols-[minmax(0,1fr)_44px] md:items-end">
        <RecordSearchFilter
          label="Purchase Order Search"
          records={list}
          getLabel={po => `${po.poNo || ''} - ${po.indent?.indentNo || 'Direct'} - ${po.vendor?.companyName || ''} - ${po.status || ''}`}
          value={recordFilterIds}
          onChange={setRecordFilterIds}
          placeholder="All PO Records"
          compact
        />
        <button
          onClick={() => { setSearch(''); setStatusFilter('ALL'); setRecordFilterIds(null) }}
          className="btn-secondary !h-9 !w-11 !p-0"
          title="Clear filters"
        >
          <RotateCcw size={15} />
        </button>
      </div>

      {loading ? <Spinner size="lg" /> : (
        <div className="record-table-card card overflow-hidden shadow-[0_40px_80px_-20px_rgba(0,0,0,0.08)] dark:shadow-none">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1280px]">
              <thead className="table-head">
                <tr>
                  <th className="w-16 px-6 py-4 text-left">
                    <input type="checkbox" checked={allPageSelected} onChange={toggleSelectAll} className="h-4 w-4 rounded border-slate-300 accent-blue-600" />
                  </th>
                  {['PO No', 'Indent / Source', 'Operational Unit', 'PO Date', 'Valuation', 'Receiving', 'State', 'Authorization', 'Actions'].map((header, index) => (
                    <th key={header} className={`table-th text-white uppercase ${index === 8 ? 'text-right' : ''}`}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                <AnimatePresence>
                  {filtered.length === 0 ? (
                    <tr><td colSpan={10}><Empty /></td></tr>
                  ) : pageRecords.map((po, idx) => (
                    <motion.tr
                      key={po.id}
                      data-record-id={po.id}
                      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.02 }}
                      className="group hover:bg-blue-50/30 dark:hover:bg-blue-600/5 transition-all duration-300"
                    >
                      <td className="px-6 py-5">
                        <input type="checkbox" checked={selectedIds.includes(po.id)} onChange={() => toggleSelect(po.id)} className="h-4 w-4 rounded border-slate-300 accent-blue-600" />
                      </td>
                      <td className="px-6 py-6 font-mono text-[11px] font-black text-blue-600 tracking-widest">{po.poNo}</td>
                      <td className="py-6">
                        <div className="flex flex-col">
                          <span className="text-[11px] font-black text-slate-900 dark:text-white uppercase leading-none">{po.indent?.indentNo || 'Direct Procurement'}</span>
                          <span className="text-[9px] font-bold text-slate-400 uppercase mt-1.5 tracking-tighter">{po.vendor?.companyName || 'Vendor not mapped'}</span>
                        </div>
                      </td>
                      <td className="py-6 text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">{po.indent?.requestedBy?.department || po.department?.name || 'GENERIC'}</td>
                      <td className="py-6 text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">{po.createdAt?.slice(0, 10)}</td>
                      <td className="py-6 font-black text-slate-900 dark:text-white text-xs tracking-tight">Rs. {formatMoney(po.totalAmount)}</td>
                      <td className="py-6">
                        <div className="min-w-[160px]">
                          <p className={`text-[10px] font-black uppercase ${po.receivingSummary?.fulfillmentStatus === 'FULLY_RECEIVED' ? 'text-indigo-500' : po.receivingSummary?.fulfillmentStatus === 'PARTIAL_RECEIVED' ? 'text-amber-500' : 'text-slate-400'}`}>
                            {receivingText(po)}
                          </p>
                          <p className="mt-1 text-[10px] font-bold text-slate-500">
                            Accepted {formatQty(po.receivingSummary?.acceptedQty)} / Ordered {formatQty(po.receivingSummary?.orderedQty)}
                          </p>
                          <p className="text-[10px] font-black text-blue-500">Pending {formatQty(po.receivingSummary?.balanceQty)}</p>
                        </div>
                      </td>
                      <td className="py-6 text-center"><Badge status={po.status} /></td>
                      <td className="py-6">
                        {po.status === 'PENDING' ? (
                          <button onClick={() => openApproval(po)} className="flex items-center gap-2 text-[10px] font-black text-emerald-600 uppercase hover:underline underline-offset-4 decoration-2">
                            <CheckCircle size={12} /> Authorize
                          </button>
                        ) : (
                          <span className="text-[9px] font-bold text-slate-400 uppercase">Verified by {po.approvedBy || user?.name || 'Authority'}</span>
                        )}
                      </td>
                      <td className="px-6 py-6 text-right">
                        <div className="flex justify-end gap-2">
                          <button title="View details" onClick={() => { setSelected(po); setDetailModal(true) }} className="btn-secondary !h-9 !w-9 !p-0 text-blue-600 hover:!bg-blue-600 hover:!text-white">
                            <Eye size={15} />
                          </button>
                          <button title="Print" onClick={() => { setPrintData(po); setIsPreview(true) }} className="btn-secondary !h-9 !w-9 !p-0 text-indigo-600 hover:!bg-indigo-600 hover:!text-white">
                            <Printer size={15} />
                          </button>
                          {canDeleteSingle && (
                            <button title="Delete" onClick={() => handleDelete(po.id)} className="btn-secondary !h-9 !w-9 !p-0 text-red-600 hover:!bg-red-600 hover:!text-white" aria-label="Delete Purchase Order">
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={poPagination.page}
            totalRecords={poPagination.totalRecords}
            pageSize={poPagination.pageSize}
            onPageChange={poPagination.setPage}
            label="purchase orders"
          />
        </div>
      )}

      <Modal open={approveModal} onClose={() => setApproveModal(false)} title="HOD Purchase Authority" size="sm">
        <div className="space-y-6">
          <div className="rounded-2xl border border-blue-500/10 bg-blue-600/5 p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
                <Shield size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-500">Transaction Identity</p>
                <h3 className="text-xl font-black tracking-tight text-slate-950 dark:text-white">{selected?.poNo || '-'}</h3>
              </div>
            </div>
            <div className="grid gap-3 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-xs font-bold uppercase text-slate-500">Vendor</span>
                <span className="text-right font-black text-slate-950 dark:text-white">{selected?.vendor?.companyName || '-'}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-xs font-bold uppercase text-slate-500">Amount</span>
                <span className="font-black text-amber-500">Rs. {formatMoney(selected?.totalAmount)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-xs font-bold uppercase text-slate-500">Source</span>
                <span className="text-right font-black text-slate-950 dark:text-white">{selected?.indent?.indentNo || 'Direct Purchase'}</span>
              </div>
            </div>
          </div>

          <div>
            <label className="label">Authorization Decision *</label>
            <SearchableSelect
              options={approvalOptions}
              value={approveData.status}
              onChange={value => setApproveData(prev => ({ ...prev, status: value || 'APPROVED' }))}
              placeholder="Select decision"
            />
          </div>
          <div>
            <label className="label">Authority Remarks</label>
            <textarea
              className="input-field min-h-[96px]"
              rows={3}
              value={approveData.approvalRemark}
              onChange={e => setApproveData(prev => ({ ...prev, approvalRemark: e.target.value }))}
              placeholder="Decision rationale for audit trail..."
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-5 dark:border-white/5">
            <button className="btn-secondary min-w-[120px]" onClick={() => setApproveModal(false)}>Discard</button>
            <button className="btn-primary min-w-[180px]" onClick={handleApprove}>Confirm Decision</button>
          </div>
        </div>
      </Modal>

      <Modal open={detailModal} onClose={() => setDetailModal(false)} title={`Purchase Order Analysis - ${selected?.poNo || ''}`} size="xl">
        {selected && (
          <div className="flex h-[70vh] flex-col">
            <div className="shrink-0 grid grid-cols-2 gap-8 border-b border-slate-200 pb-8 dark:border-white/5 md:grid-cols-6">
              {[
                { l: 'Source', v: selected.indent?.indentNo || 'Direct Purchase' },
                { l: 'Vendor', v: selected.vendor?.companyName || 'Vendor N/A' },
                { l: 'Authority State', v: <Badge status={selected.status} /> },
                { l: 'Receiving', v: `${receivingText(selected)} (${formatQty(selected.receivingSummary?.balanceQty)} pending)` },
                { l: 'Order Value', v: `Rs. ${formatMoney(selected.totalAmount)}` },
                { l: 'PO Date', v: selected.createdAt ? selected.createdAt.slice(0, 10) : '-' }
              ].map((item, index) => (
                <div key={index} className="flex flex-col">
                  <span className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{item.l}</span>
                  <span className="text-sm font-bold uppercase text-slate-900 dark:text-white">{item.v}</span>
                </div>
              ))}
            </div>

            <div className="custom-scrollbar flex-1 overflow-y-auto py-8">
              <div className="mb-6 grid gap-3 md:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-blue-500">Order Scheduling</p>
                  <p className="text-xs font-bold text-slate-500">Delivery: <span className="text-slate-900 dark:text-white">{selected.expectedDeliveryDate?.slice(0, 10) || '-'}</span></p>
                  <p className="text-xs font-bold text-slate-500">Time: <span className="text-slate-900 dark:text-white">{selected.deliveryTime || '-'}</span></p>
                  <p className="text-xs font-bold text-slate-500">Dispatch: <span className="text-slate-900 dark:text-white">{selected.modeOfDispatch || '-'}</span></p>
                  <p className="mt-2 text-xs text-slate-500">{selected.orderSchedule || 'No schedule note'}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-emerald-500">Commercial Terms</p>
                  <p className="text-xs font-bold text-slate-500">Payment: <span className="text-slate-900 dark:text-white">{selected.paymentMode || '-'} / {selected.paymentTerms || '-'}</span></p>
                  <p className="text-xs font-bold text-slate-500">Freight: <span className="text-slate-900 dark:text-white">{selected.freight || '-'}</span></p>
                  <p className="text-xs font-bold text-slate-500">Packing: <span className="text-slate-900 dark:text-white">{selected.packing || '-'}</span></p>
                  <p className="text-xs font-bold text-slate-500">Warranty: <span className="text-slate-900 dark:text-white">{selected.warranty || '-'}</span></p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-violet-500">References & Attachments</p>
                  <p className="text-xs font-bold text-slate-500">Order Ref: <span className="text-slate-900 dark:text-white">{selected.orderReferenceNo || '-'}</span></p>
                  <p className="text-xs font-bold text-slate-500">Quotation: <span className="text-slate-900 dark:text-white">{selected.quotationNo || '-'}</span></p>
                  <p className="text-xs font-bold text-slate-500">Attachment: <span className="text-slate-900 dark:text-white">{selected.attachmentRefs || '-'}</span></p>
                  <p className="mt-2 text-xs text-slate-500">{selected.remarks || 'No remarks'}</p>
                </div>
              </div>
              {selected.termsConditions && (
                <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="mb-3 text-[10px] font-black uppercase tracking-widest text-slate-500">Terms & Conditions</p>
                  <ol className="grid gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 md:grid-cols-2">
                    {splitLines(selected.termsConditions).map((line, index) => (
                      <li key={index} className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">{line.replace(/^\d+\.\s*/, '')}</li>
                    ))}
                  </ol>
                </div>
              )}
              <h4 className="mb-6 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                <Package size={16} /> Purchase Specification Breakdown
              </h4>
              <div className="card overflow-hidden border-slate-200 shadow-xl dark:border-white/5">
                <table className="w-full">
                  <thead className="table-head">
                    <tr>
                      <th className="px-6 py-4 text-xs font-bold text-white">Item Identity</th>
                      <th className="px-6 py-4 text-center text-xs font-bold text-white">Ordered</th>
                      <th className="px-6 py-4 text-center text-xs font-bold text-white">Accepted</th>
                      <th className="px-6 py-4 text-center text-xs font-bold text-white">Pending</th>
                      <th className="px-6 py-4 text-center text-xs font-bold text-white">Rate</th>
                      <th className="px-6 py-4 text-right text-xs font-bold text-white">Line Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {poItems.length === 0 ? (
                      <tr><td colSpan={6}><Empty /></td></tr>
                    ) : poItems.map((item, index) => {
                      const qty = Number(item.qty || 0)
                      const acceptedQty = Number(item.acceptedQty || 0)
                      const balanceQty = Number(item.balanceQty || 0)
                      const rate = Number(item.rate || 0)
                      const amount = Number(item.amount || qty * rate)
                      return (
                        <tr key={item.id || index} className="transition-colors hover:bg-slate-50 dark:hover:bg-white/5">
                          <td className="px-6 py-5">
                            <div className="flex flex-col">
                              <span className="text-sm font-bold uppercase text-slate-800 dark:text-slate-200">{item.item?.itemName || item.itemName || '-'}</span>
                              <span className="mt-1 text-xs font-semibold uppercase text-slate-500">CODE: {item.item?.itemCode || item.itemCode || '-'}</span>
                            </div>
                          </td>
                          <td className="bg-blue-500/5 px-6 py-5 text-center text-sm font-bold uppercase text-blue-700 dark:text-blue-400">{qty.toLocaleString('en-IN')} {item.item?.unit?.unitCode || item.unitCode || 'UNITS'}</td>
                          <td className="px-6 py-5 text-center text-sm font-black uppercase text-emerald-600 dark:text-emerald-400">{acceptedQty.toLocaleString('en-IN')} {item.item?.unit?.unitCode || item.unitCode || 'UNITS'}</td>
                          <td className="bg-amber-500/5 px-6 py-5 text-center text-sm font-black uppercase text-amber-600 dark:text-amber-400">{balanceQty.toLocaleString('en-IN')} {item.item?.unit?.unitCode || item.unitCode || 'UNITS'}</td>
                          <td className="px-6 py-5 text-center text-sm font-bold text-slate-600 dark:text-slate-400">Rs. {formatMoney(rate)}</td>
                          <td className="px-6 py-5 text-right text-sm font-black text-slate-900 dark:text-white">Rs. {formatMoney(amount)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="shrink-0 flex justify-end gap-3 border-t border-slate-200 pt-6 dark:border-white/5">
              <button className="btn-secondary px-8" onClick={() => setDetailModal(false)}>Close Analysis</button>
              <button className="btn-primary px-10" onClick={() => { setDetailModal(false); setPrintData(selected); setIsPreview(true) }}>
                <Printer size={16} /> Print Purchase Order
              </button>
            </div>
          </div>
        )}
      </Modal>

      {isPreview && printData && (
        <div className="fixed inset-0 z-[1000] overflow-y-auto bg-slate-950/95 px-4 py-6 backdrop-blur-md">
          <div className="mx-auto flex w-[210mm] max-w-full flex-col gap-4">
            <div className="no-print sticky top-0 z-10 flex items-center justify-between rounded-2xl border border-white/10 bg-slate-950/90 p-3 shadow-2xl backdrop-blur">
              <div>
                <p className="text-xs font-black uppercase tracking-widest text-slate-400">Purchase Order Preview</p>
                <h3 className="text-lg font-black text-white">{printData.poNo || 'Purchase Order'}</h3>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setIsPreview(false)} className="btn-secondary">Close</button>
                <button onClick={handlePrintDocument} className="btn-primary">
                  <Printer size={16} /> Print Document
                </button>
              </div>
            </div>
            <div ref={printContentRef} className="bg-white shadow-2xl">
              <POPrintTemplate data={printData} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
