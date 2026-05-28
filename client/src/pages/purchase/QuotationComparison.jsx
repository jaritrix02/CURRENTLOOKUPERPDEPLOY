import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ArrowLeft, CheckCircle2, Download, Eye, GitCompareArrows, RotateCcw, Search, ShieldCheck } from 'lucide-react'
import api from '../../services/api'
import { Badge, Empty, ExcelFilter, PageHeader, Spinner } from '../../components/ui'
import { exportToCSV } from '../../utils/exportUtils'

const number = value => Number(value || 0)

const formatDate = value => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const readItemCode = line => line?.item?.itemCode || line?.itemCode || line?.item?.code || ''
const readItemName = line => line?.item?.itemName || line?.item?.name || line?.itemName || line?.name || 'Item'
const readQty = line => number(line?.qty ?? line?.quantity ?? line?.orderQty)
const readRate = line => number(line?.rate ?? line?.unitRate ?? line?.price)
const readAmount = line => number(line?.amount) || readQty(line) * readRate(line)

const buildQuotationRows = purchaseOrders => {
  const rows = []
  ;(purchaseOrders || []).forEach(po => {
    ;(po.items || []).forEach((line, index) => {
      const qty = readQty(line)
      const rate = readRate(line)
      rows.push({
        id: `${po.id}-${line.id || line.itemId || index}`,
        poId: po.id,
        quotationNo: po.poNo || po.orderNo || '-',
        quotationDate: po.date || po.poDate || po.createdAt,
        vendorName: po.vendor?.companyName || po.vendor?.name || po.vendorName || '-',
        itemId: line.itemId || line.item?.id || readItemCode(line) || `${po.id}-${index}`,
        itemCode: readItemCode(line),
        itemName: readItemName(line),
        qty,
        grossAmount: readAmount(line),
        netAmount: readAmount(line),
        rate,
        status: po.status || 'PENDING',
        reason: po.approvalRemark || po.rejectionReason || po.remarks || '',
        po
      })
    })
  })
  return rows
}

export default function QuotationComparison() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [purchaseOrders, setPurchaseOrders] = useState([])
  const [vendors, setVendors] = useState([])
  const [query, setQuery] = useState('')
  const [selectedItemId, setSelectedItemId] = useState('')
  const [selectedVendorId, setSelectedVendorId] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const [ordersRes, vendorsRes] = await Promise.all([
        api.get('/purchase-orders'),
        api.get('/vendors').catch(() => ({ data: { data: [] } }))
      ])
      setPurchaseOrders(ordersRes.data.data || [])
      setVendors(vendorsRes.data.data || [])
    } catch (error) {
      toast.error(error.message || 'Quotation comparison data load nahi ho paaya')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const rows = useMemo(() => buildQuotationRows(purchaseOrders), [purchaseOrders])

  const itemOptions = useMemo(() => {
    const map = new Map()
    rows.forEach(row => {
      if (!map.has(row.itemId)) {
        map.set(row.itemId, {
          value: row.itemId,
          label: [row.itemCode, row.itemName].filter(Boolean).join(' - ') || row.itemName,
          itemCode: row.itemCode,
          itemName: row.itemName
        })
      }
    })
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label))
  }, [rows])

  const vendorOptions = useMemo(() => {
    const vendorMap = new Map()
    vendors.forEach(vendor => {
      vendorMap.set(vendor.id, {
        value: vendor.id,
        label: [vendor.vendorCode, vendor.companyName || vendor.name].filter(Boolean).join(' - ') || vendor.companyName || vendor.name,
        searchText: [vendor.vendorCode, vendor.companyName, vendor.name, vendor.gstNumber, vendor.category].filter(Boolean).join(' ')
      })
    })
    rows.forEach(row => {
      if (row.po?.vendorId && !vendorMap.has(row.po.vendorId)) {
        vendorMap.set(row.po.vendorId, { value: row.po.vendorId, label: row.vendorName, searchText: row.vendorName })
      }
    })
    return Array.from(vendorMap.values()).sort((a, b) => a.label.localeCompare(b.label))
  }, [rows, vendors])

  const visibleRows = useMemo(() => {
    const term = query.trim().toLowerCase()
    return rows.filter(row => {
      const matchesItem = !selectedItemId || row.itemId === selectedItemId
      const matchesVendor = !selectedVendorId || row.po?.vendorId === selectedVendorId
      const vendorMaster = vendors.find(vendor => vendor.id === row.po?.vendorId)
      const matchesSearch = !term || [
        row.itemCode,
        row.itemName,
        row.quotationNo,
        row.vendorName,
        vendorMaster?.vendorCode,
        vendorMaster?.companyName,
        vendorMaster?.name,
        vendorMaster?.gstNumber,
        vendorMaster?.category,
        row.status
      ].some(value => String(value || '').toLowerCase().includes(term))
      return matchesItem && matchesVendor && matchesSearch
    }).sort((a, b) => a.netAmount - b.netAmount)
  }, [query, rows, selectedItemId, selectedVendorId, vendors])

  const openRows = visibleRows.filter(row => row.status === 'PENDING')
  const acceptedRows = visibleRows.filter(row => row.status === 'APPROVED')
  const rejectedRows = visibleRows.filter(row => row.status === 'REJECTED')
  const lowestOpen = openRows[0]

  const approveLowest = async () => {
    if (!lowestOpen) {
      toast.error('Approval ke liye pending quotation nahi mila')
      return
    }
    setSaving(true)
    const tid = toast.loading('Higher authority approval save ho raha hai...')
    try {
      await api.post(`/purchase-orders/${lowestOpen.poId}/approve`, {
        status: 'APPROVED',
        approvalRemark: 'Approved from quotation comparison'
      })
      toast.success('Lowest quotation approved', { id: tid })
      await load()
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || 'Approval failed', { id: tid })
    } finally {
      setSaving(false)
    }
  }

  const handleExport = () => {
    exportToCSV(visibleRows, 'Quotation_Comparison', [
      { label: 'ITEM CODE', key: 'itemCode' },
      { label: 'ITEM NAME', key: 'itemName' },
      { label: 'QUOTATION NO', key: 'quotationNo' },
      { label: 'QUOTATION DATE', key: 'quotationDate' },
      { label: 'VENDOR', key: 'vendorName' },
      { label: 'QTY', key: 'qty' },
      { label: 'RATE', key: 'rate' },
      { label: 'GROSS AMT', key: 'grossAmount' },
      { label: 'NET AMT', key: 'netAmount' },
      { label: 'STATUS', key: 'status' },
      { label: 'REASON', key: 'reason' }
    ])
    toast.success('Quotation comparison exported')
  }

  const goToQuotation = row => navigate(`/purchase/orders?search=${encodeURIComponent(row.quotationNo)}`)

  const renderTable = (records, mode = 'open') => (
    <div className="overflow-auto custom-scrollbar">
      <table className="min-w-[860px] w-full text-left">
        <thead className="bg-slate-950 text-[10px] font-black uppercase tracking-widest text-white">
          <tr>
            <th className="px-4 py-3">{mode === 'rejected' ? 'Approval Status with Reason' : mode === 'accepted' ? 'Reason' : 'Approval Status'}</th>
            <th className="px-4 py-3">Quotation No.</th>
            <th className="px-4 py-3">Quotation Date</th>
            <th className="px-4 py-3">Vendor Name</th>
            <th className="px-4 py-3 text-right">Qty.</th>
            <th className="px-4 py-3 text-right">Gross Amt</th>
            <th className="px-4 py-3 text-right">Net Amt</th>
            <th className="px-4 py-3 text-center">View Quotation</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white dark:divide-white/5 dark:bg-slate-950/40">
          {records.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-4 py-10 text-center text-xs font-bold uppercase tracking-widest text-slate-400">No quotation found</td>
            </tr>
          ) : records.map((row, index) => (
            <tr key={row.id} className={index === 0 && mode === 'open' ? 'bg-emerald-50/70 dark:bg-emerald-500/5' : 'hover:bg-slate-50 dark:hover:bg-white/5'}>
              <td className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge status={row.status} />
                  {index === 0 && mode === 'open' && <Badge variant="emerald">Lowest</Badge>}
                  {(mode === 'accepted' || mode === 'rejected') && row.reason && (
                    <span className="max-w-[280px] truncate text-xs font-semibold text-slate-500 dark:text-slate-400">{row.reason}</span>
                  )}
                </div>
              </td>
              <td className="px-4 py-3 font-mono text-xs font-black text-slate-900 dark:text-white">{row.quotationNo}</td>
              <td className="px-4 py-3 text-xs font-bold text-slate-600 dark:text-slate-300">{formatDate(row.quotationDate)}</td>
              <td className="px-4 py-3 text-xs font-black text-slate-800 dark:text-slate-100">{row.vendorName}</td>
              <td className="px-4 py-3 text-right text-xs font-bold tabular-nums">{row.qty.toLocaleString('en-IN')}</td>
              <td className="px-4 py-3 text-right text-xs font-bold tabular-nums">Rs. {row.grossAmount.toLocaleString('en-IN')}</td>
              <td className="px-4 py-3 text-right text-xs font-black tabular-nums text-emerald-700 dark:text-emerald-300">Rs. {row.netAmount.toLocaleString('en-IN')}</td>
              <td className="px-4 py-3 text-center">
                <button onClick={() => goToQuotation(row)} className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-blue-600 transition hover:bg-blue-50 dark:border-white/10 dark:text-cyan-300 dark:hover:bg-white/10" title="View quotation">
                  <Eye size={15} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  return (
    <div className="record-page-shell">
      <PageHeader
        title="Quotation Comparison"
        subtitle="Item-wise vendor quotation comparison, lowest offer review, approval history, and rejection report."
        icon={<GitCompareArrows size={28} className="text-orange-600" />}
        actions={<>
          <button onClick={() => navigate('/purchase')} className="btn-secondary">
            <ArrowLeft size={16} /> Back
          </button>
          <button onClick={handleExport} className="btn-secondary">
            <Download size={16} /> Export
          </button>
        </>}
      />

      <div className="rounded-2xl border border-orange-200/80 bg-white shadow-sm dark:border-orange-500/20 dark:bg-slate-950/70">
        <div className="rounded-t-2xl bg-gradient-to-r from-orange-600 via-amber-500 to-rose-500 px-5 py-3">
          <h2 className="text-base font-black text-white">Quotation Comparison</h2>
        </div>
        <div className="grid gap-3 p-4 lg:grid-cols-[1fr_1fr_1fr_auto_auto] lg:items-end">
          <div>
            <ExcelFilter
              label="Item Code"
              options={itemOptions}
              value={selectedItemId}
              onChange={value => setSelectedItemId(value || '')}
              placeholder="All Items"
              multiple={false}
              compact
            />
          </div>
          <div>
            <ExcelFilter
              label="Vendor"
              options={vendorOptions}
              value={selectedVendorId}
              onChange={value => setSelectedVendorId(value || '')}
              placeholder="All Vendors"
              multiple={false}
              compact
            />
          </div>
          <label className="block">
            <span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-orange-600 dark:text-orange-300">Search</span>
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className="input-field h-9 pl-9 text-xs font-bold" value={query} onChange={event => setQuery(event.target.value)} placeholder="Quotation / Vendor master / Item" />
            </div>
          </label>
          <button onClick={approveLowest} disabled={saving || !lowestOpen} className="btn-primary h-9 bg-orange-600 px-4 text-[10px] hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50">
            <ShieldCheck size={16} /> Approved by Higher Authority
          </button>
          <button onClick={() => { setQuery(''); setSelectedItemId(''); setSelectedVendorId('') }} className="btn-secondary h-9 px-4" title="Clear filters">
            <RotateCcw size={15} />
          </button>
        </div>
      </div>

      {loading ? <Spinner size="lg" /> : rows.length === 0 ? <Empty message="Purchase order quotation data abhi available nahi hai" /> : (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-4 pb-2">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/10">
              <h3 className="text-sm font-black uppercase tracking-widest text-orange-600 dark:text-orange-300">View Quotation</h3>
              <span className="text-xs font-black text-slate-400">{openRows.length} Pending</span>
            </div>
            {renderTable(openRows, 'open')}
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/10">
              <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-300"><CheckCircle2 size={16} /> Previous Quotation Accepted</h3>
              <span className="text-xs font-black text-slate-400">{acceptedRows.length} Accepted</span>
            </div>
            {renderTable(acceptedRows, 'accepted')}
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/10">
              <h3 className="text-sm font-black uppercase tracking-widest text-rose-600 dark:text-rose-300">Previous Quotation Rejection</h3>
              <span className="text-xs font-black text-slate-400">{rejectedRows.length} Rejected</span>
            </div>
            {renderTable(rejectedRows, 'rejected')}
          </section>
        </div>
      )}
    </div>
  )
}
