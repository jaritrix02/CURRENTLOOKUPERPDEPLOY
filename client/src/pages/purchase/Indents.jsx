import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { motion, AnimatePresence } from 'framer-motion'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, Badge, PageHeader, Spinner, Empty, FormRow, SearchableSelect, ExcelFilter, ExportButton, RecordPagination, useRecordPagination, RecordSearchFilter } from '../../components/ui'
import { socket } from '../../services/socket'
import { usePermissions } from '../../hooks/usePermissions'
import { exportToCSV } from '../../utils/exportUtils'
import ReportPrintTemplate from '../../components/ui/ReportPrintTemplate'
import { 
  FileText, Plus, Search, Filter, RotateCcw, 
  Printer, XCircle, 
  Package, User, Activity, Eye, Zap, ShoppingCart, Edit3, Trash2
} from 'lucide-react'

const REQUEST_MODE_LABELS = {
  PURCHASE_PROCESS: 'Purchase Process',
  INTERNAL_REQUESTED: 'Internal Store Issue',
  BOTH_LEVEL: 'Stock + Purchase'
}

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
    value: 'ALL',
    label: 'All Records',
    active: 'bg-blue-600 text-white shadow-md shadow-blue-500/15',
    idle: 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
  }
]

const formatQty = value => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 })

const unitLabel = row => row?.item?.unit?.unitCode || row?.item?.unitCode || row?.item?.unit?.unitName || 'UNITS'

const getProcurementNeed = (indent) => {
  const requestMode = indent?.requestMode || 'BOTH_LEVEL'
  return (indent?.items || []).reduce((sum, item) => {
    const requestQty = Number(item.requestQty || 0) - Number(item.shortQty || 0) - Number(item.closedQty || 0)
    if (requestMode === 'INTERNAL_REQUESTED') return sum
    if (requestMode === 'BOTH_LEVEL') return sum + Math.max(0, requestQty - Number(item.stockInHand || 0))
    return sum + Math.max(0, requestQty)
  }, 0)
}

export default function Indents() {
  const { user } = useSelector(s => s.auth)
  const { canWrite, canExecute, canDeleteMulti } = usePermissions('purchase_indent')
  const navigate  = useNavigate()
  const [list, setList]       = useState([])
  const [loading, setLoading] = useState(true)
  const [isPreview, setIsPreview] = useState(false)
  const [printData, setPrintData] = useState(null)
  const [typeFilter, setTypeFilter] = useState('')
  const [requestModeFilter, setRequestModeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch]   = useState('')
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])
  const printContentRef = useRef(null)
  
  const [approveModal, setApproveModal] = useState(false)
  const [detailModal, setDetailModal]   = useState(false)
  const [selected, setSelected]         = useState(null)
  const [approveData, setApproveData]   = useState({ status:'APPROVED', approvalRemark:'' })

  const load = () => {
    setLoading(true)
    api.get('/indents', { params:{ type:typeFilter||undefined, search:search||undefined } })
      .then(r => setList(r.data.data)).finally(() => setLoading(false))
  }

  useEffect(() => { 
    load()
    socket.on('indent:created', () => { toast('New Indent Created', { icon: '📝' }); load(); })
    socket.on('indent:approved', () => { toast('Indent Status Updated', { icon: '✅' }); load(); })
    return () => { socket.off('indent:created'); socket.off('indent:approved'); }
  }, [typeFilter, statusFilter])
  
  const openApprove = (indent) => { setSelected(indent); setApproveData({ status:'APPROVED', approvalRemark:'' }); setApproveModal(true) }

  const submitApproval = async () => {
    try {
      await api.put(`/indents/${selected.id}/approve`, approveData)
      toast.success(`Indent ${approveData.status}. Approved indent se Purchase Order create karein.`)
      setApproveModal(false); load()
    } catch(e) { toast.error(e.response?.data?.message||'Error') }
  }

  const handlePrint = (indent) => {
    const columns = [
      {
        header: 'Material / Item Description',
        render: r => (
          <div>
            <p className="font-black uppercase text-slate-950">{r.item?.itemName || '-'}</p>
            <p className="mt-1 text-[10px] font-semibold uppercase text-slate-500">Code: {r.item?.itemCode || '-'}</p>
          </div>
        )
      },
      { header: 'Quantity', render: r => <span className="font-black">{formatQty(r.requestQty)}</span> },
      { header: 'Unit', render: r => unitLabel(r) },
      { header: 'Required By', render: () => indent.dueDate ? new Date(indent.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Immediate' },
      { header: 'Remarks / Specification', render: r => r.remark || 'As per approved sample/specification' }
    ];
    setPrintData({
      variant: 'quotation-request',
      title: 'Request for Quotation',
      subtitle: `RFQ Ref: ${indent.indentNo}`,
      date: indent.createdAt || new Date(),
      data: indent.items || [],
      columns,
      summaryData: [
        { label: 'Reference', value: indent.indentNo },
        { label: 'Required By', value: indent.dueDate ? new Date(indent.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Immediate' },
        { label: 'Requested By', value: `${indent.requestedBy?.name || '-'}${indent.requestedBy?.department ? `, ${indent.requestedBy.department}` : ''}` },
        { label: 'Items', value: `${indent.items?.length || 0}` },
        { label: 'Status', value: indent.status || 'PENDING' },
        { label: 'Verified On', value: indent.approvalDate ? new Date(indent.approvalDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '' },
        { label: 'Verification Remark', value: indent.approvalRemark || '' }
      ],
      notes: [
        { body: 'Please quote item-wise rate, GST, freight, packing charges and delivery schedule.' },
        { body: 'Mention quotation validity and payment terms clearly.' },
        { body: 'Attach product datasheet or brand/make details wherever applicable.' }
      ],
      companyTagline: 'Procurement Department',
      footerNote: 'This RFQ is generated from Material Acquisition and is intended only for obtaining supplier quotation. Purchase order will be issued separately after approval.'
    });
    setIsPreview(true);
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
          <title>${printData?.title || 'Print Document'}</title>
          ${styleMarkup}
          <style>
            @page {
              margin: 8mm;
              size: auto;
            }
            html,
            body {
              width: auto !important;
              height: auto !important;
              min-height: 0 !important;
              margin: 0 !important;
              padding: 0 !important;
              overflow: visible !important;
              background: #fff !important;
            }
            body *,
            .rfq-print-window,
            .rfq-print-window * {
              visibility: visible !important;
            }
            body {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .rfq-print-window,
            .quotation-print-template,
            .quotation-print-template > div {
              display: block !important;
              width: 100% !important;
              max-width: none !important;
              height: auto !important;
              min-height: 0 !important;
              margin: 0 !important;
              overflow: visible !important;
              border: 0 !important;
              box-shadow: none !important;
            }
            .rfq-print-window {
              box-sizing: border-box !important;
              padding: 0 !important;
            }
            .quotation-print-template {
              padding: 0 !important;
            }
            .quotation-print-template table {
              width: 100% !important;
              table-layout: fixed !important;
            }
            .quotation-print-template th,
            .quotation-print-template td {
              overflow-wrap: anywhere !important;
              word-break: normal !important;
            }
            .rfq-items-table {
              page-break-inside: auto !important;
              break-inside: auto !important;
            }
            .rfq-items-table thead {
              display: table-header-group !important;
            }
            .rfq-items-table tr {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            .rfq-detail-block,
            .rfq-signature-block {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            .no-print {
              display: none !important;
            }
            @media screen {
              body {
                padding: 16px !important;
              }
              .rfq-print-window {
                max-width: 100% !important;
              }
            }
          </style>
        </head>
        <body>
          <main class="rfq-print-window">${printContent.innerHTML}</main>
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

  const handleExport = () => {
    if (!filtered.length) return toast.error('No indents to export')
    exportToCSV(filtered, `Material_Indents_${new Date().toISOString().slice(0, 10)}`, [
      { label: 'Indent No', key: 'indentNo' },
      { label: 'Type', key: 'type' },
      { label: 'Fulfillment Mode', render: row => REQUEST_MODE_LABELS[row.requestMode] || '' },
      { label: 'Status', key: 'status' },
      { label: 'Requested By', render: row => row.requestedBy?.name || '' },
      { label: 'Department', render: row => row.requestedBy?.department || '' },
      { label: 'Due Date', render: row => row.dueDate ? new Date(row.dueDate).toLocaleDateString() : '' },
      { label: 'Items', render: row => row.items?.length || 0 }
    ])
    toast.success('Indent registry exported')
  }

  const deleteSelected = async () => {
    const selectedRecords = list.filter(indent => selectedIds.includes(indent.id))
    const lockedRecords = selectedRecords.filter(indent => indent.status !== 'PENDING')
    if (lockedRecords.length) {
      toast.error('Approved/Rejected indent delete nahi hoga. Pehle approval reopen karein.')
      return
    }
    if (!selectedRecords.length) return
    if (!window.confirm(`${selectedRecords.length} selected pending indent delete karne hain?`)) return

    try {
      await Promise.all(selectedRecords.map(indent => api.delete(`/indents/${indent.id}`)))
      toast.success('Selected pending indents deleted')
      setSelectedIds([])
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Selected indents delete nahi hue')
    }
  }

  const canApprove = canExecute || user?.role === 'ADMIN' || user?.role === 'HOD'

  const statusCounts = list.reduce((acc, indent) => {
    acc.ALL += 1
    acc[indent.status] = (acc[indent.status] || 0) + 1
    return acc
  }, { ALL: 0, PENDING: 0, APPROVED: 0, REJECTED: 0 })

  const activeStatusCard = statusFilter || 'ALL'

  const filtered = list.filter(i => 
    (!search || i.indentNo?.toLowerCase().includes(search.toLowerCase()) || i.requestedBy?.name?.toLowerCase().includes(search.toLowerCase())) &&
    (!statusFilter || i.status === statusFilter) &&
    (!requestModeFilter || i.requestMode === requestModeFilter) &&
    (recordFilterIds === null || recordFilterIds.includes(i.id))
  )
  const indentPagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ search, typeFilter, requestModeFilter, statusFilter, recordFilterIds })
  })
  const pageRecords = indentPagination.pageRecords
  const selectablePageRecords = pageRecords.filter(indent => indent.status === 'PENDING')
  const allPageSelected = selectablePageRecords.length > 0 && selectablePageRecords.every(indent => selectedIds.includes(indent.id))

  const toggleSelect = (indent) => {
    if (indent.status !== 'PENDING') {
      toast.error('Approved/Rejected indent select-delete nahi hoga. Pehle approval reopen karein.')
      return
    }
    setSelectedIds(prev => prev.includes(indent.id) ? prev.filter(id => id !== indent.id) : [...prev, indent.id])
  }

  const toggleSelectAll = () => {
    if (allPageSelected) {
      setSelectedIds(prev => prev.filter(id => !selectablePageRecords.some(indent => indent.id === id)))
      return
    }
    setSelectedIds(prev => [...new Set([...prev, ...selectablePageRecords.map(indent => indent.id)])])
  }

  return (
    <div className="record-page-shell">
      <PageHeader
        title="Material Acquisition"
        subtitle="Internal requisitions and material forecasting for enterprise consumption."
        icon={<FileText size={28} className="text-blue-600" />}
        actions={<>
          {selectedIds.length > 0 && (
            <button className="btn-danger" onClick={deleteSelected} disabled={!canDeleteMulti}>
              <Trash2 size={15} /> Delete Selected ({selectedIds.length})
            </button>
          )}
          <ExportButton onClick={handleExport} />
          {canWrite && <button className="btn-primary" onClick={() => navigate('/purchase/indent/create')}><Plus size={16} /> Raise Indent</button>}
        </>}
      />

      <div className="card grid gap-2 p-2 md:grid-cols-4">
        {STATUS_CARDS.map(card => {
          const selectedCard = activeStatusCard === card.value
          return (
            <button
              key={card.value}
              type="button"
              onClick={() => setStatusFilter(card.value === 'ALL' ? '' : card.value)}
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

      {/* Premium Search & Filter Architecture */}
      <div className="card grid gap-2 border-slate-200 bg-white/70 px-4 py-2.5 shadow-sm backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_44px] xl:items-end">
        <div className="w-full">
          <RecordSearchFilter
            label="Material Acquisition Search"
            records={list}
            getLabel={i => `${i.indentNo || ''} - ${i.requestedBy?.name || ''} - ${i.requestedBy?.department || ''}`}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="All Indents"
            compact
          />
        </div>
        <div className="w-full">
          <label className="label mb-1 text-[10px]">Indent Type</label>
          <ExcelFilter
            placeholder="Select Indent Type"
            options={[{ label: 'Open Indent', value: 'OPEN_INDENT' }, { label: 'Against Order', value: 'AGAINST_ORDER' }, { label: 'Production', value: 'PRODUCTION' }]}
            value={typeFilter}
            onChange={v => setTypeFilter(v)}
            multiple={false}
            compact
          />
        </div>
        <div className="w-full">
          <label className="label mb-1 text-[10px]">Fulfillment Mode</label>
          <ExcelFilter
            placeholder="Select Fulfillment"
            options={[
              { label: 'Purchase Process', value: 'PURCHASE_PROCESS' },
              { label: 'Internal Requested', value: 'INTERNAL_REQUESTED' },
              { label: 'Both Level', value: 'BOTH_LEVEL' }
            ]}
            value={requestModeFilter}
            onChange={v => setRequestModeFilter(v)}
            multiple={false}
            compact
          />
        </div>
        <div className="w-full">
          <label className="label mb-1 text-[10px]">Authority State</label>
          <ExcelFilter
            placeholder="Select State"
            options={[{ label: 'Pending Auth', value: 'PENDING' }, { label: 'Approved', value: 'APPROVED' }, { label: 'Rejected', value: 'REJECTED' }]}
            value={statusFilter}
            onChange={v => setStatusFilter(v)}
            multiple={false}
            compact
          />
        </div>
        <button onClick={() => {setSearch(''); setTypeFilter(''); setRequestModeFilter(''); setStatusFilter(''); setRecordFilterIds(null)}} className="btn-secondary h-9 w-11 px-0 py-0 md:col-span-2 xl:col-span-1"><RotateCcw size={14}/></button>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1120px] border-collapse">
              <thead className="bg-slate-50/80 text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">
                <tr>
                  <th className="w-16 px-6 py-4 text-left">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={toggleSelectAll}
                      disabled={!selectablePageRecords.length}
                      className="h-4 w-4 rounded border-slate-300 accent-blue-600 disabled:opacity-40"
                    />
                  </th>
                  {['Reference','Modality','Originator Portfolio','Volume','Target Date','Authority State','Actions'].map((h, index) => (
                    <th key={h} className={`px-6 py-4 text-left text-[11px] font-bold tracking-wide ${index === 6 ? 'text-right' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                <AnimatePresence>
                  {filtered.length === 0 ? (
                    <tr><td colSpan={8}><Empty /></td></tr>
                  ) : pageRecords.map((indent, idx) => (
                    <motion.tr
                      key={indent.id}
                      data-record-id={indent.id}
                      initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }} transition={{ delay: idx * 0.02 }}
                      className="group transition-all hover:bg-slate-50/80 dark:hover:bg-white/[0.04]"
                    >
                      <td className="px-6 py-5">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(indent.id)}
                          onChange={() => toggleSelect(indent)}
                          disabled={indent.status !== 'PENDING'}
                          title={indent.status === 'PENDING' ? 'Select pending indent' : 'Approved/Rejected indent locked hai'}
                          className="h-4 w-4 rounded border-slate-300 accent-blue-600 disabled:opacity-40"
                        />
                      </td>
                      <td className="px-6 py-5 font-mono text-xs font-bold tracking-wide text-blue-600">{indent.indentNo}</td>
                      <td className="px-6 py-5">
                        <span className="px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10">
                          {indent.indentType?.replace(/_/g,' ')}
                        </span>
                      </td>
                      <td className="px-6 py-5">
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-slate-900 dark:text-white uppercase">{indent.requestedBy?.name}</span>
                          <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase mt-1">{indent.requestedBy?.department}</span>
                        </div>
                      </td>
                      <td className="px-6 py-5 text-xs font-bold uppercase text-slate-700 dark:text-slate-300">{indent.items?.length} SKUs</td>
                      <td className="px-6 py-5 text-xs font-bold uppercase text-slate-600 dark:text-slate-400">{indent.dueDate ? new Date(indent.dueDate).toLocaleDateString('en-IN', { day:'2-digit', month:'short' }) : 'IMMEDIATE'}</td>
                      <td className="px-6 py-5"><Badge status={indent.status} /></td>
                      <td className="px-6 py-5 text-right">
                        <div className="flex min-w-[156px] justify-end gap-2">
                          <button onClick={() => { setSelected(indent); setDetailModal(true) }} className="p-2.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 hover:bg-blue-600 hover:text-white transition-all" title="View details"><Eye size={16}/></button>
                          {canWrite && indent.status === 'PENDING' && (
                            <button
                              onClick={() => navigate(`/purchase/indent/create?editId=${indent.id}`)}
                              className="p-2.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 hover:bg-cyan-600 hover:text-white transition-all"
                              title="Edit indent"
                              aria-label={`Edit ${indent.indentNo}`}
                            >
                              <Edit3 size={16}/>
                            </button>
                          )}
                          <button onClick={() => handlePrint(indent)} className="p-2.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 hover:bg-indigo-600 hover:text-white transition-all" title="Print"><Printer size={16}/></button>
                          {indent.status === 'APPROVED' && (
                            <button
                              onClick={() => {
                                const poNo = indent.purchaseOrders?.[0]?.poNo
                                if (poNo) {
                                  navigate(`/purchase/orders?search=${encodeURIComponent(indent.indentNo)}`)
                                  return
                                }
                                if (getProcurementNeed(indent) > 0) {
                                  navigate(`/purchase/orders/create?indentId=${indent.id}`)
                                  return
                                }
                                toast.error('Is approved indent me purchase shortage nahi hai, isliye PO create nahi hoga.')
                              }}
                              className={`p-2.5 rounded-lg transition-all ${indent.purchaseOrders?.length || getProcurementNeed(indent) > 0 ? 'bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white dark:bg-amber-500/10' : 'bg-slate-100 text-slate-400 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-500'}`}
                              title={indent.purchaseOrders?.length ? 'Open linked Purchase Order' : getProcurementNeed(indent) > 0 ? 'Create Purchase Order' : 'No purchase shortage'}
                              aria-label={indent.purchaseOrders?.length ? `Open linked purchase order for ${indent.indentNo}` : `Purchase order action for ${indent.indentNo}`}
                            >
                              <ShoppingCart size={16}/>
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
            page={indentPagination.page}
            totalRecords={indentPagination.totalRecords}
            pageSize={indentPagination.pageSize}
            onPageChange={indentPagination.setPage}
            label="indents"
          />
        </div>
      )}

      {/* AUTHORIZATION MODAL */}
      <Modal open={approveModal} onClose={()=>setApproveModal(false)} title="HOD Acquisition Authority" size="sm">
        {selected && (
          <div className="space-y-6">
            <div className="bg-blue-600/5 rounded-2xl p-5 border border-blue-500/10">
              <div className="flex justify-between items-center mb-4">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Indent Reference</span>
                <span className="font-mono font-bold text-blue-700 dark:text-blue-400 tracking-wide text-sm">{selected.indentNo}</span>
              </div>
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Line Item Volume</span>
                <span className="font-bold text-slate-900 dark:text-white text-sm">{selected.items?.length} SKUs</span>
              </div>
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Purchase Shortage</span>
                <span className="font-bold text-amber-600 dark:text-amber-400 text-sm">{getProcurementNeed(selected).toLocaleString('en-IN')} Units</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Fulfillment</span>
                <span className="font-bold text-slate-900 dark:text-white uppercase text-sm">{REQUEST_MODE_LABELS[selected.requestMode] || 'Stock + Purchase'}</span>
              </div>
            </div>
            <div>
              <label className="label text-sm font-bold">Authorization Decision *</label>
              <SearchableSelect options={[{ label: 'APPROVE REQUEST', value: 'APPROVED' }, { label: 'REJECT REQUEST', value: 'REJECTED' }]} value={approveData.status} onChange={v => setApproveData(p => ({...p, status: v}))} />
            </div>
            <div>
              <label className="label text-sm font-bold">Authority Remarks</label>
              <textarea className="input-field text-sm" rows={3} value={approveData.approvalRemark} onChange={e=>setApproveData(p=>({...p,approvalRemark:e.target.value}))} placeholder="Decision rationale for audit trail..." />
            </div>
            <div className="flex justify-end gap-3 pt-6 border-t dark:border-white/5">
              <button className="btn-secondary px-8" onClick={()=>setApproveModal(false)}>Discard</button>
              <button className={approveData.status==='APPROVED' ? 'btn-primary px-12' : 'btn-danger px-12'} onClick={submitApproval}>Confirm Decision</button>
            </div>
          </div>
        )}
      </Modal>

      {/* ANALYSIS / DETAIL MODAL */}
      <Modal open={detailModal} onClose={()=>setDetailModal(false)} title={`Indent Analysis - ${selected?.indentNo}`} size="xl">
        {selected && (
          <div className="flex flex-col h-[70vh]">
            <div className="shrink-0 grid grid-cols-2 md:grid-cols-5 gap-8 pb-8 border-b dark:border-white/5">
              {[ { l: 'Modality', v: selected.indentType?.replace(/_/g,' ') }, { l: 'Fulfillment', v: REQUEST_MODE_LABELS[selected.requestMode] || 'Stock + Purchase' }, { l: 'Authority State', v: <Badge status={selected.status} /> }, { l: 'Originator', v: selected.requestedBy?.name }, { l: 'Target Completion', v: selected.dueDate ? new Date(selected.dueDate).toLocaleDateString() : 'IMMEDIATE' } ].map((item, i) => (
                <div key={i} className="flex flex-col">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">{item.l}</span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white uppercase">{item.v}</span>
                </div>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar py-8">
              <h4 className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wide mb-6 flex items-center gap-2"><Package size={16}/> Material Specification Breakdown</h4>
              <div className="card overflow-hidden border-slate-200 dark:border-white/5 shadow-xl">
                <table className="w-full">
                  <thead className="table-head">
                    <tr><th className="px-6 py-4 text-xs font-bold text-white">Item Identity</th><th className="px-6 py-4 text-center text-xs font-bold text-white">Inventory</th><th className="px-6 py-4 text-center text-xs font-bold text-white">Demand</th><th className="px-6 py-4 text-right text-xs font-bold text-white">Acquisition Cost</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {selected.items?.map(item => (
                      <tr key={item.id} data-record-id={item.id} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                        <td className="px-6 py-5">
                          <div className="flex flex-col">
                            <span className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase">{item.item?.itemName}</span>
                            <span className="text-xs font-semibold text-slate-500 uppercase mt-1">CODE: {item.item?.itemCode}</span>
                          </div>
                        </td>
                        <td className="px-6 py-5 text-center text-sm font-bold text-slate-600 dark:text-slate-400 uppercase">{formatQty(item.stockInHand)} {unitLabel(item)}</td>
                        <td className="px-6 py-5 text-center text-sm font-bold text-blue-700 dark:text-blue-400 uppercase bg-blue-500/5">{formatQty(item.requestQty)} {unitLabel(item)}</td>
                        <td className="px-6 py-5 text-right">
                          <div className="flex flex-col">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">{item.lastPrice ? `Rs. ${item.lastPrice}` : '-'}</span>
                            <span className="text-xs font-semibold text-slate-500 uppercase mt-1">Vendor: {item.lastVendor || 'N/A'}</span>
                            <span className="text-xs font-semibold text-slate-500 uppercase mt-1">Last Qty: {formatQty(item.lastQty)} {unitLabel(item)}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="shrink-0 flex justify-end gap-3 pt-6 border-t dark:border-white/5">
              <button className="btn-secondary px-8" onClick={()=>setDetailModal(false)}>Close Analysis</button>
            </div>
          </div>
        )}
      </Modal>

      {/* PRINT OVERLAY */}
      <AnimatePresence>
        {isPreview && printData && (
          <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }} className="indent-print-preview fixed inset-0 z-[1000] overflow-y-auto bg-slate-950/95 px-3 py-4 md:px-8 md:py-6">
            <div className="report-print-sheet mx-auto w-[210mm] max-w-full overflow-visible rounded-2xl bg-white shadow-2xl print:rounded-none print:shadow-none">
              <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white"><Printer size={18}/></div>
                  <div>
                    <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-900">Transaction Certification</h2>
                    <p className="mt-0.5 text-[10px] font-semibold text-slate-500">Print preview and document output</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setIsPreview(false)} className="rounded-xl bg-slate-100 px-5 py-2.5 text-[10px] font-black uppercase tracking-widest text-slate-700 transition-all hover:bg-slate-200">Exit</button>
                  <button onClick={handlePrintDocument} className="rounded-xl bg-blue-600 px-5 py-2.5 text-[10px] font-black uppercase tracking-widest text-white shadow-lg shadow-blue-500/20 transition-all hover:bg-blue-700">Print Document</button>
                </div>
              </div>
              <div ref={printContentRef}>
                <ReportPrintTemplate {...printData} />
              </div>
            </div>
            <style dangerouslySetInnerHTML={{ __html: `
              @media print {
                html,
                body {
                  height: auto !important;
                  min-height: auto !important;
                  overflow: visible !important;
                  background: white !important;
                }
                #root,
                #root > *,
                .record-page-shell,
                .record-page-shell > *,
                main,
                main > * {
                  position: static !important;
                  height: auto !important;
                  min-height: auto !important;
                  max-height: none !important;
                  overflow: visible !important;
                }
                body * {
                  visibility: hidden !important;
                }
                .indent-print-preview {
                  position: absolute !important;
                  inset: 0 auto auto 0 !important;
                  z-index: auto !important;
                  display: block !important;
                  width: 100% !important;
                  height: auto !important;
                  min-height: auto !important;
                  overflow: visible !important;
                  background: white !important;
                  padding: 0 !important;
                }
                .report-print-sheet,
                .report-print-sheet * {
                  visibility: visible !important;
                }
                .report-print-sheet {
                  position: static !important;
                  inset: auto !important;
                  width: 100% !important;
                  max-width: none !important;
                  margin: 0 !important;
                  height: auto !important;
                  min-height: auto !important;
                  overflow: visible !important;
                  border-radius: 0 !important;
                  box-shadow: none !important;
                }
                .report-print-sheet .no-print {
                  display: none !important;
                  visibility: hidden !important;
                }
              }
            `}} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
