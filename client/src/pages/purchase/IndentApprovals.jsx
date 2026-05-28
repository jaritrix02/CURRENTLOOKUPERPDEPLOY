import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import toast from 'react-hot-toast'
import { ArrowLeft, CheckCircle2, ClipboardCheck, Printer, RotateCcw, Trash2, XCircle } from 'lucide-react'
import api from '../../services/api'
import { Badge, Empty, ExcelFilter, Modal, PageHeader, RecordPagination, RecordSearchFilter, SearchableSelect, Spinner, useRecordPagination } from '../../components/ui'
import { usePermissions } from '../../hooks/usePermissions'
import ReportPrintTemplate from '../../components/ui/ReportPrintTemplate'

const statusTabs = [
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

const formatDate = (value) => {
  if (!value) return 'Immediate'
  return new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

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

const requestModeLabel = {
  PURCHASE_PROCESS: 'Purchase Process',
  INTERNAL_REQUESTED: 'Internal Requested',
  BOTH_LEVEL: 'Both Level'
}

const requestModeOptions = [
  { value: 'PURCHASE_PROCESS', label: 'Purchase Process' },
  { value: 'INTERNAL_REQUESTED', label: 'Internal Requested' },
  { value: 'BOTH_LEVEL', label: 'Both Level' }
]

export default function IndentApprovals() {
  const navigate = useNavigate()
  const { user } = useSelector(state => state.auth)
  const { canExecute, canDeleteSingle, canDeleteMulti } = usePermissions('purchase_indent_approval')
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeStatus, setActiveStatus] = useState('ALL')
  const [filters, setFilters] = useState({ type: '', mode: '' })
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [busyId, setBusyId] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const [approvalModal, setApprovalModal] = useState(false)
  const [isPreview, setIsPreview] = useState(false)
  const [printData, setPrintData] = useState(null)
  const [selectedRecord, setSelectedRecord] = useState(null)
  const [approvalData, setApprovalData] = useState({ status: 'APPROVED', approvalRemark: '' })
  const printContentRef = useRef(null)

  const load = () => {
    setLoading(true)
    api.get('/indents')
      .then(({ data }) => setRecords(data.data || []))
      .catch(error => toast.error(error.response?.data?.message || 'Approval records load nahi hue'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const counts = useMemo(() => records.reduce((acc, record) => {
    acc.ALL += 1
    acc[record.status] = (acc[record.status] || 0) + 1
    return acc
  }, { ALL: 0, PENDING: 0, APPROVED: 0, REJECTED: 0 }), [records])

  const typeOptions = useMemo(() => {
    const uniqueTypes = [...new Set(records.map(record => record.indentType).filter(Boolean))]
    return uniqueTypes.map(type => ({ value: type, label: type.replace(/_/g, ' ') }))
  }, [records])

  const filteredRecords = useMemo(() => {
    const statusRank = { PENDING: 0, APPROVED: 1, REJECTED: 2 }

    return records
      .filter(record => activeStatus === 'ALL' || record.status === activeStatus)
      .filter(record => !filters.type || record.indentType === filters.type)
      .filter(record => !filters.mode || record.requestMode === filters.mode)
      .filter(record => recordFilterIds === null || recordFilterIds.includes(record.id))
      .sort((a, b) => {
        const statusSort = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9)
        if (statusSort !== 0) return statusSort
        return new Date(b.createdAt || b.date || 0) - new Date(a.createdAt || a.date || 0)
      })
  }, [activeStatus, filters, recordFilterIds, records])

  const approvalPagination = useRecordPagination(filteredRecords, {
    resetKey: JSON.stringify({ activeStatus, filters, recordFilterIds })
  })
  const pageRecords = approvalPagination.pageRecords
  const selectablePageRecords = pageRecords.filter(record => record.status === 'PENDING')
  const allPageSelected = selectablePageRecords.length > 0 && selectablePageRecords.every(record => selectedIds.includes(record.id))

  const toggleSelect = (record) => {
    if (record.status !== 'PENDING') {
      toast.error('Approved/Rejected indent select-delete nahi hoga. Pehle approval reopen karein.')
      return
    }
    setSelectedIds(prev => prev.includes(record.id) ? prev.filter(item => item !== record.id) : [...prev, record.id])
  }

  const toggleSelectAll = () => {
    if (allPageSelected) {
      setSelectedIds(prev => prev.filter(id => !selectablePageRecords.some(record => record.id === id)))
      return
    }
    setSelectedIds(prev => [...new Set([...prev, ...selectablePageRecords.map(record => record.id)])])
  }

  const openApproval = (record, status = 'APPROVED') => {
    setSelectedRecord(record)
    setApprovalData({ status, approvalRemark: '' })
    setApprovalModal(true)
  }

  const approverName = user?.employee?.name || user?.name || 'Current User'
  const approverSub = user?.employee?.department || user?.employee?.designation || user?.role || 'Approver'
  const getApprovedByLabel = (record) => record.approvedBy?.employee?.employeeCode
    ? `${record.approvedBy.employee.employeeCode} - ${record.approvedBy.name}`
    : record.approvedBy?.name || '-'
  const getApprovedBySub = (record) => record.approvedBy?.employee?.department || record.approvedBy?.employee?.designation || record.approvedBy?.role || ''

  const submitApproval = async () => {
    if (!selectedRecord) return
    setBusyId(selectedRecord.id)
    try {
      await api.put(`/indents/${selectedRecord.id}/approve`, approvalData)
      toast.success(approvalData.status === 'APPROVED' ? 'Indent approved' : 'Indent rejected')
      setApprovalModal(false)
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Approval update nahi hua')
    } finally {
      setBusyId('')
    }
  }

  const deleteRecord = async (record) => {
    if (record.status !== 'PENDING') {
      toast.error('Approved/Rejected record delete karne ke liye pehle Reopen karein.')
      return
    }
    if (!window.confirm(`${record.indentNo} delete karna hai?`)) return
    setBusyId(record.id)
    try {
      await api.delete(`/indents/${record.id}`)
      toast.success('Indent deleted')
      setSelectedIds(prev => prev.filter(id => id !== record.id))
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Indent delete nahi hua')
    } finally {
      setBusyId('')
    }
  }

  const deleteSelected = async () => {
    const selectedRecords = records.filter(record => selectedIds.includes(record.id))
    const locked = selectedRecords.filter(record => record.status !== 'PENDING')
    if (locked.length) {
      toast.error('Selected records me Approved/Rejected record hai. Pehle unka approval Reopen karein.')
      return
    }
    if (!selectedRecords.length) return
    if (!window.confirm(`${selectedRecords.length} selected pending indent delete karne hain?`)) return
    setBusyId('bulk-delete')
    try {
      await Promise.all(selectedRecords.map(record => api.delete(`/indents/${record.id}`)))
      toast.success('Selected indents deleted')
      setSelectedIds([])
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Selected indents delete nahi hue')
    } finally {
      setBusyId('')
    }
  }

  const reopen = async (record) => {
    if (!window.confirm(`${record.indentNo} ka approval reopen karna hai? Iske baad record Pending ho jayega aur edit/delete allowed hoga.`)) return
    setBusyId(record.id)
    try {
      await api.put(`/indents/${record.id}/reopen-approval`)
      toast.success('Approval reopened. Record Pending me aa gaya.')
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Approval reopen nahi hua')
    } finally {
      setBusyId('')
    }
  }

  const handlePrint = (record) => {
    const columns = [
      {
        header: 'Material / Item Description',
        render: item => (
          <div>
            <p className="font-black uppercase text-slate-950">{item.item?.itemName || '-'}</p>
            <p className="mt-1 text-[10px] font-semibold uppercase text-slate-500">Code: {item.item?.itemCode || '-'}</p>
          </div>
        )
      },
      { header: 'Quantity', render: item => <span className="font-black">{formatQty(item.requestQty)}</span> },
      { header: 'Unit', render: item => unitLabel(item) },
      { header: 'Required By', render: () => record.dueDate ? new Date(record.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Immediate' },
      { header: 'Remarks / Specification', render: item => item.remark || 'As per approved sample/specification' }
    ]

    setPrintData({
      variant: 'quotation-request',
      title: 'Request for Quotation',
      subtitle: `RFQ Ref: ${record.indentNo}`,
      date: record.createdAt || new Date(),
      data: record.items || [],
      columns,
      summaryData: [
        { label: 'Reference', value: record.indentNo },
        { label: 'Required By', value: record.dueDate ? new Date(record.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Immediate' },
        { label: 'Requested By', value: `${record.requestedBy?.name || '-'}${record.requestedBy?.department ? `, ${record.requestedBy.department}` : ''}` },
        { label: 'Items', value: `${record.items?.length || 0}` },
        { label: 'Status', value: record.status || 'PENDING' },
        { label: 'Verified By', value: getApprovedByLabel(record) },
        { label: 'Verified On', value: record.approvalDate ? new Date(record.approvalDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '' },
        { label: 'Verification Remark', value: record.approvalRemark || '' }
      ],
      notes: [
        { body: 'Please quote item-wise rate, GST, freight, packing charges and delivery schedule.' },
        { body: 'Mention quotation validity and payment terms clearly.' },
        { body: 'Attach product datasheet or brand/make details wherever applicable.' }
      ],
      companyTagline: 'Procurement Department',
      footerNote: 'This RFQ is generated from Material Acquisition and is intended only for obtaining supplier quotation. Purchase order will be issued separately after approval.'
    })
    setIsPreview(true)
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
            body *, .rfq-print-window, .rfq-print-window * { visibility: visible !important; }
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
            .quotation-print-template table {
              width: 100% !important;
              table-layout: fixed !important;
            }
            .quotation-print-template th,
            .quotation-print-template td {
              overflow-wrap: anywhere !important;
              word-break: normal !important;
            }
            .rfq-items-table { page-break-inside: auto !important; break-inside: auto !important; }
            .rfq-items-table thead { display: table-header-group !important; }
            .rfq-items-table tr,
            .rfq-detail-block,
            .rfq-signature-block {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            .no-print { display: none !important; }
            @media screen { body { padding: 16px !important; } }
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

  return (
    <div className="record-page-shell">
      <PageHeader
        title="Material Indent Approval"
        subtitle="Pending, approved, aur rejected material acquisition records ko yahin se control karein."
        icon={<ClipboardCheck size={28} className="text-blue-600" />}
        actions={(
          <>
            {selectedIds.length > 0 && (
              <button className="btn-danger" onClick={deleteSelected} disabled={!canDeleteMulti || busyId === 'bulk-delete'}>
                <Trash2 size={15} /> Delete Selected ({selectedIds.length})
              </button>
            )}
            <button className="btn-secondary" onClick={() => navigate('/purchase/indent')}>
              <ArrowLeft size={15} /> Back to Material Acquisition
            </button>
          </>
        )}
      />

      <div className="card grid gap-2 p-2 md:grid-cols-4">
        {statusTabs.map(tab => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setActiveStatus(tab.value)}
            className={`rounded-lg px-3 py-2 text-left transition-all ${activeStatus === tab.value ? tab.active : tab.idle}`}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-[10px] font-black uppercase tracking-widest">{tab.label}</span>
              <span className="text-lg font-black">{counts[tab.value] || 0}</span>
            </div>
          </button>
        ))}
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="grid gap-2 border-b border-slate-200 p-3 dark:border-white/5 md:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_64px] xl:items-end">
            <div className="w-full">
              <RecordSearchFilter
                label="Material Indent Approval Search"
                records={records}
                getLabel={record => `${record.indentNo || ''} - ${record.requestedBy?.name || ''} - ${record.status || ''} - ${requestModeLabel[record.requestMode] || ''}`}
                value={recordFilterIds}
                onChange={setRecordFilterIds}
                placeholder="All Approval Records"
                compact
              />
            </div>
            <ExcelFilter
              options={statusTabs}
              value={activeStatus === 'ALL' ? '' : activeStatus}
              onChange={value => setActiveStatus(value || 'ALL')}
              placeholder="All Records"
              label="Records"
              multiple={false}
              compact
            />
            <ExcelFilter
              label="Indent Type"
              options={typeOptions}
              value={filters.type}
              onChange={value => setFilters(prev => ({ ...prev, type: value || '' }))}
              placeholder="Select Indent Type"
              multiple={false}
              compact
            />
            <ExcelFilter
              label="Fulfillment Mode"
              options={requestModeOptions}
              value={filters.mode}
              onChange={value => setFilters(prev => ({ ...prev, mode: value || '' }))}
              placeholder="Select Fulfillment"
              multiple={false}
              compact
            />
            <button
              type="button"
              className="btn-secondary !h-9 px-4 text-[10px] md:col-span-2 xl:col-span-1"
              onClick={() => {
                setActiveStatus('ALL')
                setFilters({ type: '', mode: '' })
                setRecordFilterIds(null)
              }}
            >
              Clear
            </button>
          </div>
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1280px] border-collapse">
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
                  {['Reference', 'Requester', 'Type', 'Items', 'Target Date', 'Status', 'Approved By', 'Approval Remark', 'Actions'].map((header, index) => (
                    <th key={header} className={`px-6 py-4 text-left text-[11px] font-bold uppercase tracking-wide ${index === 8 ? 'text-right' : ''}`}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filteredRecords.length === 0 ? (
                  <tr><td colSpan={10}><Empty /></td></tr>
                ) : pageRecords.map(record => (
                  <tr key={record.id} className="transition-all hover:bg-slate-50/80 dark:hover:bg-white/[0.04]">
                    <td className="px-6 py-5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(record.id)}
                        onChange={() => toggleSelect(record)}
                        disabled={record.status !== 'PENDING'}
                        title={record.status === 'PENDING' ? 'Select pending indent' : 'Approved/Rejected indent locked hai'}
                        className="h-4 w-4 rounded border-slate-300 accent-blue-600 disabled:opacity-40"
                      />
                    </td>
                    <td className="px-6 py-5 font-mono text-xs font-bold tracking-wide text-blue-600">{record.indentNo}</td>
                    <td className="px-6 py-5">
                      <p className="text-xs font-black uppercase text-slate-900 dark:text-white">{record.requestedBy?.name || '-'}</p>
                      <p className="mt-1 text-[10px] font-bold uppercase text-blue-500">{record.requestedBy?.department || 'General'}</p>
                    </td>
                    <td className="px-6 py-5 text-xs font-bold uppercase text-slate-700 dark:text-slate-300">{record.indentType?.replace(/_/g, ' ')}</td>
                    <td className="px-6 py-5 text-xs font-bold uppercase text-slate-700 dark:text-slate-300">{record.items?.length || 0} SKUs</td>
                    <td className="px-6 py-5 text-xs font-bold uppercase text-slate-600 dark:text-slate-400">{formatDate(record.dueDate)}</td>
                    <td className="px-6 py-5"><Badge status={record.status} /></td>
                    <td className="px-6 py-5">
                      <p className="text-xs font-black uppercase text-slate-900 dark:text-white">{getApprovedByLabel(record)}</p>
                      {getApprovedBySub(record) && <p className="mt-1 text-[10px] font-bold uppercase text-emerald-500">{getApprovedBySub(record)}</p>}
                    </td>
                    <td className="max-w-[260px] px-6 py-5 text-xs font-semibold text-slate-500 dark:text-slate-400">{record.approvalRemark || '-'}</td>
                    <td className="px-6 py-5 text-right">
                      <div className="flex justify-end gap-2">
                        {record.status === 'PENDING' && (
                          <>
                            <button disabled={!canExecute || busyId === record.id} onClick={() => openApproval(record, 'APPROVED')} className="btn-secondary !h-9 !w-9 !p-0 text-emerald-600 hover:!bg-emerald-600 hover:!text-white" title="Approve">
                              <CheckCircle2 size={15} />
                            </button>
                            <button disabled={!canExecute || busyId === record.id} onClick={() => openApproval(record, 'REJECTED')} className="btn-secondary !h-9 !w-9 !p-0 text-red-600 hover:!bg-red-600 hover:!text-white" title="Reject">
                              <XCircle size={15} />
                            </button>
                          </>
                        )}
                        {record.status !== 'PENDING' && (
                          <button disabled={!canExecute || busyId === record.id} onClick={() => reopen(record)} className="btn-secondary !h-9 !w-9 !p-0" title="Reopen approval" aria-label="Reopen approval">
                            <RotateCcw size={15} />
                          </button>
                        )}
                        <button onClick={() => handlePrint(record)} className="btn-secondary !h-9 !w-9 !p-0 text-indigo-600 hover:!bg-indigo-600 hover:!text-white" title="Print">
                          <Printer size={15} />
                        </button>
                        <button disabled={record.status !== 'PENDING' || !canDeleteSingle || busyId === record.id} onClick={() => deleteRecord(record)} className="btn-secondary !h-9 !w-9 !p-0 text-red-600 hover:!bg-red-600 hover:!text-white disabled:opacity-40" title={record.status === 'PENDING' ? 'Delete record' : 'Reopen approval before delete'}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={approvalPagination.page}
            totalRecords={approvalPagination.totalRecords}
            pageSize={approvalPagination.pageSize}
            onPageChange={approvalPagination.setPage}
            label="approval records"
          />
        </div>
      )}

      <Modal open={approvalModal} onClose={() => setApprovalModal(false)} title="HOD Acquisition Authority" size="sm">
        {selectedRecord && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-blue-500/10 bg-blue-600/5 p-5">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Indent Reference</span>
                <span className="font-mono text-sm font-bold tracking-wide text-blue-700 dark:text-blue-400">{selectedRecord.indentNo}</span>
              </div>
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Line Item Volume</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white">{selectedRecord.items?.length || 0} SKUs</span>
              </div>
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Purchase Shortage</span>
                <span className="text-sm font-bold text-amber-600 dark:text-amber-400">{getProcurementNeed(selectedRecord).toLocaleString('en-IN')} Units</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Fulfillment</span>
                <span className="text-sm font-bold uppercase text-slate-900 dark:text-white">{requestModeLabel[selectedRecord.requestMode] || 'Both Level'}</span>
              </div>
            </div>
            <div className="rounded-2xl border border-emerald-500/15 bg-emerald-500/[0.04] p-4">
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-emerald-500">Approval By</p>
              <p className="mt-2 text-sm font-black uppercase text-slate-900 dark:text-white">{approverName}</p>
              <p className="mt-1 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">{approverSub}</p>
            </div>
            <div>
              <label className="label text-sm font-bold">Authorization Decision *</label>
              <SearchableSelect
                options={[{ label: 'APPROVE REQUEST', value: 'APPROVED' }, { label: 'REJECT REQUEST', value: 'REJECTED' }]}
                value={approvalData.status}
                onChange={value => setApprovalData(prev => ({ ...prev, status: value }))}
              />
            </div>
            <div>
              <label className="label text-sm font-bold">Authority Remarks</label>
              <textarea
                className="input-field text-sm"
                rows={3}
                value={approvalData.approvalRemark}
                onChange={event => setApprovalData(prev => ({ ...prev, approvalRemark: event.target.value }))}
                placeholder="Decision rationale for audit trail..."
              />
            </div>
            <div className="flex justify-end gap-3 border-t pt-6 dark:border-white/5">
              <button className="btn-secondary px-8" onClick={() => setApprovalModal(false)}>Discard</button>
              <button className={approvalData.status === 'APPROVED' ? 'btn-primary px-12' : 'btn-danger px-12'} onClick={submitApproval} disabled={busyId === selectedRecord.id}>
                Confirm Decision
              </button>
            </div>
          </div>
        )}
      </Modal>

      {isPreview && printData && (
        <div className="fixed inset-0 z-[1000] overflow-y-auto bg-slate-950/95 px-3 py-4 md:px-8 md:py-6">
          <div className="mx-auto w-[210mm] max-w-full overflow-visible rounded-2xl bg-white shadow-2xl">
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
        </div>
      )}
    </div>
  )
}
