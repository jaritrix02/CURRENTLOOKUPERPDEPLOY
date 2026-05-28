import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { FileText, Info, Lock, Plus, ReceiptText, Trash2, Truck, WalletCards } from 'lucide-react'
import api from '../../../services/api'
import toast from 'react-hot-toast'
import { Badge, PageHeader, SearchableSelect, Spinner } from '../../../components/ui'

const todayInput = () => new Date().toISOString().slice(0, 10)

const number = value => {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) ? parsed : 0
}

const formatQty = value => number(value).toLocaleString('en-IN', { maximumFractionDigits: 3 })

const unitLabel = item => item?.unit?.unitCode || item?.unitCode || item?.unit?.unitName || 'UNITS'

const formatDate = value => value ? String(value).slice(0, 10) : 'No purchase history'

const gstRates = item => {
  const gst = item?.gst || {}
  return {
    cgst: number(gst.cgstRate),
    sgst: number(gst.sgstRate),
    igst: number(gst.igstRate)
  }
}

const gstLabel = item => {
  const rates = gstRates(item)
  const total = rates.cgst + rates.sgst + rates.igst
  return total > 0 ? `${total}%` : '0%'
}

const totalGstRate = row => number(row.cgst) + number(row.sgst) + number(row.igst)

const requestMode = indent => String(indent?.requestMode || 'BOTH_LEVEL').toUpperCase()

const compactInputClass = 'input-field min-h-[32px] rounded-xl px-3 py-1 text-xs'
const compactReadOnlyClass = `${compactInputClass} bg-slate-100 font-black dark:bg-white/5`
const compactSelectWrapClass = '[&_input]:min-h-[32px] [&_input]:rounded-xl [&_input]:px-3 [&_input]:py-1 [&_input]:pr-10 [&_input]:text-xs'
const ratePattern = /^\d{0,3}(\.\d{0,3})?$/

const freightOptions = ['TO BE PAID', 'PAID', 'INCLUDED', 'EXTRA', 'TO PAY', 'NIL']
const paymentModes = ['CASH', 'CREDIT', 'IMMEDIATE', 'LC', 'STOCK TRANSFER', 'RTGS', 'NEFT', 'UPI']
const dispatchModes = ['BY ROAD', 'BY TRANSPORT', 'BY COURIER', 'SELF PICKUP', 'BY AIR', 'BY RAIL']
const poSteps = [
  { key: 'items', label: 'Header & Items', hint: 'Vendor aur material lines' },
  { key: 'details', label: 'Logistics & Terms', hint: 'Dispatch, payment, conditions' },
  { key: 'review', label: 'Charges & Review', hint: 'Charges aur final total' }
]

const parseTermsContent = content => {
  try {
    const parsed = JSON.parse(content)
    return Array.isArray(parsed) ? parsed : [String(content || '')]
  } catch {
    return content ? [String(content)] : []
  }
}

const purchaseQtyForIndentLine = (line, indent) => {
  const requested = number(line.requestQty) - number(line.shortQty) - number(line.closedQty)
  const mode = requestMode(indent)
  if (mode === 'INTERNAL_REQUESTED') return 0
  if (mode === 'BOTH_LEVEL') return Math.max(0, requested - number(line.stockInHand))
  return Math.max(0, requested)
}

const purchaseNeedForIndent = indent =>
  (indent?.items || []).reduce((sum, line) => sum + purchaseQtyForIndentLine(line, indent), 0)

const emptyRow = () => ({
  id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`,
  itemId: '',
  qty: 1,
  rate: '',
  cgst: '',
  sgst: '',
  igst: '',
  currentStock: 0,
  lastVendor: '',
  lastPurchaseDate: '',
  lastPrice: 0,
  lastQty: 0,
  requestQty: 0,
  purchaseQty: 0,
  stockCovered: false,
  locked: false
})

export default function CreatePurchaseOrder() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [vendors, setVendors] = useState([])
  const [transporters, setTransporters] = useState([])
  const [materialOptions, setMaterialOptions] = useState([])
  const [indents, setIndents] = useState([])
  const [termsTemplates, setTermsTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [vendorId, setVendorId] = useState('')
  const [transporterId, setTransporterId] = useState('')
  const [sourceIndentId, setSourceIndentId] = useState(searchParams.get('indentId') || '')
  const [itemType, setItemType] = useState('')
  const [deliveryDate, setDeliveryDate] = useState('')
  const [deliveryTime, setDeliveryTime] = useState('')
  const [orderReferenceNo, setOrderReferenceNo] = useState('')
  const [quotationNo, setQuotationNo] = useState('')
  const [modeOfDispatch, setModeOfDispatch] = useState('BY ROAD')
  const [paymentMode, setPaymentMode] = useState('CREDIT')
  const [deliveryTerms, setDeliveryTerms] = useState('')
  const [orderSchedule, setOrderSchedule] = useState('')
  const [termsConditions, setTermsConditions] = useState('')
  const [attachmentRefs, setAttachmentRefs] = useState('')
  const [charges, setCharges] = useState({
    discount: '',
    freightCharge: '',
    packingCharge: '',
    insuranceCharge: '',
    otherCharge: '',
    roundOff: ''
  })
  const [paymentTerms, setPaymentTerms] = useState('')
  const [validity, setValidity] = useState('')
  const [warranty, setWarranty] = useState('')
  const [freight, setFreight] = useState('')
  const [packing, setPacking] = useState('')
  const [remarks, setRemarks] = useState('')
  const [rows, setRows] = useState([emptyRow()])
  const [isExternal, setIsExternal] = useState(false)
  const [customPoNo, setCustomPoNo] = useState('')
  const [activeStep, setActiveStep] = useState('items')

  useEffect(() => {
    Promise.all([
      api.get('/vendors'),
      api.get('/transporters'),
      api.get('/indents/material-options'),
      api.get('/indents', { params: { status: 'APPROVED' } }),
      api.get('/terms').catch(() => ({ data: { data: [] } }))
    ])
      .then(([vendorRes, transporterRes, materialRes, indentRes, termsRes]) => {
        setVendors(vendorRes.data.data || [])
        setTransporters(transporterRes.data.data || [])
        setMaterialOptions(materialRes.data.data || [])
        setIndents(indentRes.data.data || [])
        setTermsTemplates(termsRes.data.data || [])
      })
      .catch(() => toast.error('PO metadata load nahi ho paaya'))
      .finally(() => setLoading(false))
  }, [])

  const selectedIndent = useMemo(
    () => indents.find(indent => indent.id === sourceIndentId),
    [indents, sourceIndentId]
  )
  const lockedFromIndent = Boolean(selectedIndent)
  const selectedTransporter = useMemo(
    () => transporters.find(transporter => transporter.id === transporterId),
    [transporters, transporterId]
  )

  const itemTypes = useMemo(() => {
    const typeMap = new Map()
    materialOptions.forEach(item => {
      if (item.itemType) typeMap.set(item.itemType, item.itemTypeLabel || item.itemType.replace(/_/g, ' '))
    })
    return Array.from(typeMap.entries()).map(([value, label]) => ({ value, label }))
  }, [materialOptions])

  const itemOptions = useMemo(() => {
    return materialOptions
      .filter(item => !itemType || item.itemType === itemType)
      .map(item => ({
        value: item.id,
        label: `${item.itemCode || ''} - ${item.itemName || ''}`,
        subLabel: `${item.itemTypeLabel || item.itemType || 'Item'} | Stock ${number(item.currentStock).toLocaleString('en-IN')} ${unitLabel(item)}`,
        record: item
      }))
  }, [materialOptions, itemType])

  const approvedIndentOptions = useMemo(() => {
    const options = indents
      .filter(indent =>
        indent.status === 'APPROVED' &&
        requestMode(indent) !== 'INTERNAL_REQUESTED' &&
        purchaseNeedForIndent(indent) > 0 &&
        !(indent.purchaseOrders || []).some(po => po.status !== 'REJECTED')
      )
      .map(indent => ({
        value: indent.id,
        label: `${indent.indentNo} - ${indent.requestedBy?.name || 'Requester'}`,
        subLabel: `${indent.indentType?.replace(/_/g, ' ')} | ${(indent.items || []).length} lines | PO need ${formatQty(purchaseNeedForIndent(indent))}`
      }))
    return [
      { value: '', label: 'None - Direct Purchase Order', subLabel: 'Indent ke bina direct PO' },
      ...options
    ]
  }, [indents])

  useEffect(() => {
    if (!sourceIndentId || loading || !indents.length) return
    const indent = indents.find(entry => entry.id === sourceIndentId)
    if (!indent) return
    if (requestMode(indent) === 'INTERNAL_REQUESTED') {
      toast.error('Internal Requested indent ke liye Purchase Order create nahi hoga. Stock issue workflow use karein.')
      navigate('/purchase/indent')
      return
    }
    if (purchaseNeedForIndent(indent) <= 0) {
      toast.error('Is indent me purchase shortage nahi hai, isliye PO create nahi hoga.')
      navigate('/purchase/indent')
    }
  }, [indents, loading, navigate, sourceIndentId])

  const buildIndentRows = indent => {
    const mapped = (indent?.items || [])
      .map((line, index) => {
        const materialMatch = materialOptions.find(option => option.id === line.itemId) || {}
        const item = line.item || materialMatch || {}
        const purchaseQty = purchaseQtyForIndentLine(line, indent)
        const requestQty = number(line.requestQty)
        const rates = gstRates(item)
        return {
          id: `${indent.id}-${line.id || index}`,
          itemId: line.itemId || item.id || '',
          item,
          qty: purchaseQty,
          rate: number(line.lastPrice ?? materialMatch.lastPrice),
          cgst: rates.cgst,
          sgst: rates.sgst,
          igst: rates.igst,
          currentStock: number(line.stockInHand ?? materialMatch.currentStock),
          lastVendor: line.lastVendor || materialMatch.lastVendor || '',
          lastPurchaseDate: line.lastPurchaseDate || materialMatch.lastPurchaseDate || '',
          lastPrice: number(line.lastPrice ?? materialMatch.lastPrice),
          lastQty: number(line.lastQty ?? materialMatch.lastQty),
          requestQty,
          purchaseQty,
          stockCovered: purchaseQty <= 0 && requestQty > 0,
          locked: true
        }
      })
      .filter(line => line.itemId)
    return mapped.length ? mapped : []
  }

  useEffect(() => {
    if (!selectedIndent) return
    setRows(buildIndentRows(selectedIndent))
  }, [selectedIndent, materialOptions])

  const handleIndentChange = value => {
    setSourceIndentId(value || '')
    if (!value) setRows([emptyRow()])
  }

  const updateRow = (rowId, patch) => {
    setRows(current => current.map(row => row.id === rowId ? { ...row, ...patch } : row))
  }

  const handleItemChange = (rowId, itemId) => {
    const option = materialOptions.find(item => item.id === itemId)
    const rates = gstRates(option)
    if (itemId && rows.some(row => row.id !== rowId && row.itemId === itemId)) {
      toast.error('Ye item already line me add hai. Quantity same line me update karein.')
      return
    }
    updateRow(rowId, {
      itemId,
      item: option,
      currentStock: number(option?.currentStock),
      lastVendor: option?.lastVendor || '',
      lastPurchaseDate: option?.lastPurchaseDate || '',
      lastPrice: number(option?.lastPrice),
      lastQty: number(option?.lastQty),
      rate: option?.lastPrice ? number(option.lastPrice) : '',
      cgst: rates.cgst || '',
      sgst: rates.sgst || '',
      igst: rates.igst || ''
    })
  }

  const handleRateChange = (rowId, value) => {
    const next = String(value || '')
    if (!ratePattern.test(next)) return
    updateRow(rowId, { rate: next })
  }

  const handleGstChange = (rowId, value) => {
    const next = String(value || '')
    if (!ratePattern.test(next)) return
    const total = number(next)
    updateRow(rowId, {
      cgst: next === '' ? '' : total / 2,
      sgst: next === '' ? '' : total / 2,
      igst: ''
    })
  }

  const addRow = () => setRows(current => [...current, emptyRow()])
  const removeRow = rowId => setRows(current => current.length > 1 ? current.filter(row => row.id !== rowId) : current)
  const updateCharge = (key, value) => setCharges(current => ({ ...current, [key]: value }))
  const applyTermsTemplate = value => {
    const template = termsTemplates.find(item => item.id === value)
    if (!template) return
    const lines = parseTermsContent(template.content)
    setTermsConditions(lines.map((line, index) => `${index + 1}. ${line}`).join('\n'))
  }

  const purchaseRows = rows.filter(row => row.itemId && number(row.qty) > 0)
  const subTotal = purchaseRows.reduce((sum, row) => sum + number(row.qty) * number(row.rate), 0)
  const gstTotal = purchaseRows.reduce((sum, row) => {
    const taxable = number(row.qty) * number(row.rate)
    return sum + taxable * totalGstRate(row) / 100
  }, 0)
  const chargesNet = number(charges.freightCharge) + number(charges.packingCharge) + number(charges.insuranceCharge) + number(charges.otherCharge) + number(charges.roundOff) - number(charges.discount)
  const grandTotal = subTotal + gstTotal + chargesNet
  const selectedIndentHasNoPurchase = lockedFromIndent && rows.length > 0 && purchaseRows.length === 0
  const submitLabel = selectedIndentHasNoPurchase 
    ? 'Mark Stock Covered' 
    : isExternal 
      ? 'Link & Approve PO' 
      : 'Submit for Approval'
  const activeStepIndex = poSteps.findIndex(step => step.key === activeStep)
  const goNext = () => {
    if (activeStep === 'items') {
      if (!vendorId) return toast.error('Vendor select karein, phir next karein.')
      if (!selectedIndentHasNoPurchase && !purchaseRows.length) return toast.error('At least one valid item line add karein.')
    }
    setActiveStep(poSteps[Math.min(activeStepIndex + 1, poSteps.length - 1)].key)
  }
  const goBack = () => setActiveStep(poSteps[Math.max(activeStepIndex - 1, 0)].key)

  const submit = async () => {
    if (lockedFromIndent && !purchaseRows.length) {
      setSaving(true)
      try {
        await api.put(`/indents/${sourceIndentId}/close`)
        toast.success('Indent stock se covered hai. Purchase Order required nahi tha.')
        navigate('/purchase/indent')
      } catch (error) {
        toast.error(error.response?.data?.message || 'Stock-covered indent close nahi ho paaya')
      } finally {
        setSaving(false)
      }
      return
    }
    if (!vendorId) return toast.error('Vendor select karein.')
    if (!lockedFromIndent && !rows.some(row => row.itemId && number(row.qty) > 0)) {
      return toast.error('Direct PO ke liye at least one item add karein.')
    }
    if (isExternal && !customPoNo.trim()) {
      return toast.error('External PO choose karne par custom PO Number enter karna mandatory hai.')
    }
    setSaving(true)
    try {
      await api.post('/purchase-orders', {
        vendorId,
        transporterId: transporterId || undefined,
        transporterName: selectedTransporter?.transporterName || selectedTransporter?.name || undefined,
        indentId: sourceIndentId || undefined,
        deliveryDate: deliveryDate || undefined,
        deliveryTime,
        orderReferenceNo,
        quotationNo,
        modeOfDispatch,
        paymentMode,
        deliveryTerms,
        orderSchedule,
        termsConditions,
        attachmentRefs,
        chargesBreakup: {
          discount: number(charges.discount),
          freightCharge: number(charges.freightCharge),
          packingCharge: number(charges.packingCharge),
          insuranceCharge: number(charges.insuranceCharge),
          otherCharge: number(charges.otherCharge),
          roundOff: number(charges.roundOff)
        },
        paymentTerms,
        validity,
        warranty,
        freight,
        packing,
        remarks,
        poNo: isExternal ? customPoNo.trim() : undefined,
        status: isExternal ? 'APPROVED' : 'PENDING',
        items: rows.map(row => ({
          itemId: row.itemId,
          qty: number(row.qty),
          rate: number(row.rate),
          cgst: number(row.cgst),
          sgst: number(row.sgst),
          igst: number(row.igst)
        }))
      })
      toast.success(isExternal ? 'External Purchase Order successfully linked and approved!' : 'Purchase Order created. Approval queue me bhej diya.')
      navigate('/purchase/orders')
    } catch (error) {
      toast.error(error.response?.data?.message || 'Purchase Order create nahi ho paaya')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="flex h-64 items-center justify-center"><Spinner /></div>

  return (
    <div className="record-page-shell animate-fade-in pb-0">
      <PageHeader
        title="Create Purchase Order"
        subtitle="Approved indent se locked PO banayein, ya direct item-wise purchase order create karein."
        icon={<FileText size={26} className="text-blue-500" />}
        actions={(
          <>
            <button className="btn-secondary" onClick={() => navigate('/purchase/orders')}>Back to PO Ledger</button>
          </>
        )}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden pb-0">
      <div className="card shrink-0 p-2">
        <div className="grid gap-2 md:grid-cols-3">
          {poSteps.map((step, index) => {
            const isActive = step.key === activeStep
            const done = index < activeStepIndex
            return (
              <button
                key={step.key}
                type="button"
                onClick={() => setActiveStep(step.key)}
                className={`rounded-xl border px-3 py-2 text-left transition hover:border-blue-400 hover:bg-blue-500/10 ${isActive ? 'border-blue-500 bg-blue-600 text-white shadow-md shadow-blue-600/20' : done ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300' : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-white/10 dark:bg-white/[0.03]'}`}
              >
                <div className="flex items-center gap-2">
                  <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-black ${isActive ? 'bg-white text-blue-600' : done ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-500 dark:bg-white/10'}`}>{index + 1}</span>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider">{step.label}</p>
                    <p className={`text-[9px] font-bold ${isActive ? 'text-blue-100' : 'text-slate-400'}`}>{step.hint}</p>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </div>
      {activeStep === 'items' && (
      <>
      <div className="card shrink-0 p-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2 dark:border-white/10">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.22em] text-cyan-400">Document Control</p>
            <h2 className="mt-0.5 text-base font-black text-slate-950 dark:text-white">Purchase Order Header</h2>
          </div>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold uppercase tracking-wider text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors">
              <input
                type="checkbox"
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-white/10 dark:bg-white/5 size-4"
                checked={isExternal}
                onChange={e => {
                  setIsExternal(e.target.checked)
                  if (!e.target.checked) setCustomPoNo('')
                }}
              />
              <span>External PO (Tally/SAP)</span>
            </label>
            {lockedFromIndent && <Badge status="Indent Locked" />}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <label className="label">{isExternal ? "External PO Number *" : "PO Number"}</label>
            {isExternal ? (
              <input
                className={`${compactInputClass} border-cyan-500/40 bg-cyan-500/5 font-mono font-black uppercase text-cyan-500 placeholder-cyan-500/30 focus:border-cyan-500`}
                value={customPoNo}
                onChange={e => setCustomPoNo(e.target.value)}
                placeholder="e.g. TALLY-4587"
                required
              />
            ) : (
              <input className={compactReadOnlyClass} value="NU/CRK/AUTO" readOnly />
            )}
          </div>
          <div>
            <label className="label">PO Date</label>
            <input type="date" className={compactReadOnlyClass} value={todayInput()} readOnly />
          </div>
          <div className={compactSelectWrapClass}>
            <SearchableSelect
              label="Approved Indent Link"
              placeholder="Direct PO or select approved indent..."
              options={approvedIndentOptions}
              value={sourceIndentId}
              onChange={handleIndentChange}
            />
          </div>
          <div className={compactSelectWrapClass}>
            <SearchableSelect
              label="Vendor / Party *"
              placeholder="Select vendor..."
              options={vendors.map(v => ({ value: v.id, label: `${v.vendorCode || ''} - ${v.companyName || v.name || ''}`, subLabel: v.gstNumber || v.category || '' }))}
              value={vendorId}
              onChange={setVendorId}
            />
          </div>
        </div>
      </div>

      {selectedIndentHasNoPurchase && (
        <div className="rounded-[22px] border border-amber-300/40 bg-amber-50/80 p-4 text-sm font-bold text-amber-800 shadow-sm dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-200">
          <div className="flex items-start gap-3">
            <Info size={18} className="mt-0.5 shrink-0" />
            <p>
              Is approved indent ke sabhi items current stock se covered hain. Neeche original indent details dikh rahi hain. Button dabane par Purchase Order create nahi hoga, indent stock-covered close ho jayega.
            </p>
          </div>
        </div>
      )}

      <div className="card flex min-h-[320px] flex-1 flex-col overflow-hidden">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 dark:border-white/10">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.22em] text-cyan-400">Material Specification</p>
            <h2 className="mt-0.5 text-base font-black text-slate-950 dark:text-white">
              {lockedFromIndent ? `Locked from ${selectedIndent?.indentNo}` : 'Direct Purchase Lines'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {!lockedFromIndent && (
              <div className="w-64">
                <SearchableSelect
                  placeholder="All item categories"
                  options={itemTypes}
                  value={itemType}
                  onChange={setItemType}
                />
              </div>
            )}
            <button className="btn-secondary h-9 px-4 text-xs" onClick={addRow} disabled={lockedFromIndent}><Plus size={15} /> Add Item</button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto custom-scrollbar">
          <table className={`${lockedFromIndent ? 'min-w-[1120px]' : 'min-w-[1040px]'} w-full table-fixed`}>
            <colgroup>
              {lockedFromIndent ? (
                <>
                  <col className="w-[27%]" />
                  <col className="w-[10%]" />
                  <col className="w-[10%]" />
                  <col className="w-[10%]" />
                  <col className="w-[18%]" />
                  <col className="w-[8%]" />
                  <col className="w-[7%]" />
                  <col className="w-[9%]" />
                  <col className="w-[7%]" />
                </>
              ) : (
                <>
                  <col className="w-[34%]" />
                  <col className="w-[12%]" />
                  <col className="w-[20%]" />
                  <col className="w-[10%]" />
                  <col className="w-[7%]" />
                  <col className="w-[7%]" />
                  <col className="w-[10%]" />
                  <col className="w-[6%]" />
                </>
              )}
            </colgroup>
            <thead className="table-head sticky top-0 z-10">
              <tr>
                {(lockedFromIndent
                  ? ['Item Portfolio', 'Indent Qty', 'Current Stock', 'Purchase Qty', 'Last Vendor / Qty / Date', 'Basic Rate', 'GST %', 'Amount', 'Action']
                  : ['Item Portfolio', 'Current Stock', 'Last Vendor / Qty / Date', 'Order Qty', 'Basic Rate', 'GST %', 'Amount', 'Action']
                ).map((header, index) => (
                  <th
                    key={header}
                    className="table-th px-4 py-2 text-[9px]"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-white/10">
              {rows.map(row => {
                const item = row.item || materialOptions.find(option => option.id === row.itemId) || {}
                const unit = unitLabel(item)
                return (
                  <tr key={row.id} data-record-id={row.id} className="align-top">
                    <td className="px-4 py-1.5 align-middle">
                      {lockedFromIndent ? (
                        <div>
                          <p className="text-[13px] font-black uppercase leading-tight text-slate-950 dark:text-white">{item.itemName || '-'}</p>
                          <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-cyan-400">{item.itemCode || ''} / {unit}</p>
                          {row.stockCovered && (
                            <p className="mt-2 inline-flex rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-1 text-[9px] font-black uppercase text-emerald-500">
                              Covered by stock
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className={compactSelectWrapClass}>
                            <SearchableSelect
                              placeholder="Identify material..."
                              options={itemOptions}
                              value={row.itemId}
                              onChange={value => handleItemChange(row.id, value)}
                            />
                          </div>
                          {row.itemId ? (
                            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
                              <span className="text-slate-800 dark:text-slate-100">{item.itemCode || 'No Code'}</span>
                              <span className="mx-2 text-slate-300">|</span>
                              <span>{item.itemTypeLabel || item.itemType || 'Item'}</span>
                              <span className="mx-2 text-slate-300">|</span>
                              <span>{unit}</span>
                            </div>
                          ) : (
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Material select karte hi stock aur last purchase record yahin show hoga.</p>
                          )}
                        </div>
                      )}
                    </td>
                    {lockedFromIndent && (
                      <td className="px-4 py-1.5 align-middle text-[13px] font-black text-blue-500">{formatQty(row.requestQty)} {unit}</td>
                    )}
                    <td className="px-4 py-1.5 align-middle text-[13px] font-black">{formatQty(row.currentStock)} {unit}</td>
                    {lockedFromIndent && (
                      <td className="px-4 py-1.5 align-middle">
                        <span className={`inline-flex min-w-[74px] justify-center rounded-xl border px-2.5 py-1 text-[10px] font-black ${number(row.qty) > 0 ? 'border-blue-400/30 bg-blue-500/10 text-blue-500' : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-500'}`}>
                          {formatQty(row.qty)}
                        </span>
                      </td>
                    )}
                    <td className="px-4 py-1.5 align-middle">
                      <p className="text-[11px] font-black uppercase text-slate-700 dark:text-slate-200">{row.lastVendor || '-'}</p>
                      <p className="mt-0.5 text-[9px] font-bold text-slate-400">Last Qty: {formatQty(row.lastQty)} {unit}</p>
                      <p className="mt-0.5 text-[9px] font-bold text-slate-400">{formatDate(row.lastPurchaseDate)}</p>
                    </td>
                    {!lockedFromIndent && (
                      <td className="px-4 py-2 align-middle">
                        <input
                          type="number"
                          className={`${compactInputClass} text-center font-black`}
                          min="0"
                          step="0.001"
                          value={row.qty}
                          readOnly={lockedFromIndent}
                          onChange={event => updateRow(row.id, { qty: event.target.value })}
                        />
                      </td>
                    )}
                    <td className="px-4 py-1.5 align-middle">
                      <input
                        type="text"
                        inputMode="decimal"
                        className={`${compactInputClass} min-w-[96px] text-right font-black`}
                        maxLength={7}
                        value={row.rate}
                        onFocus={event => event.target.select()}
                        onChange={event => handleRateChange(row.id, event.target.value)}
                      />
                    </td>
                    <td className="px-4 py-1.5 align-middle">
                      <input
                        type="text"
                        inputMode="decimal"
                        className={`${compactInputClass} min-w-[74px] text-center font-black text-cyan-500`}
                        maxLength={7}
                        value={totalGstRate(row)}
                        onFocus={event => event.target.select()}
                        onChange={event => handleGstChange(row.id, event.target.value)}
                      />
                    </td>
                    <td className="px-4 py-1.5 align-middle text-[13px] font-black">Rs. {(number(row.qty) * number(row.rate) * (1 + totalGstRate(row) / 100)).toLocaleString('en-IN')}</td>
                    <td className="px-4 py-1.5 align-middle">
                      {lockedFromIndent ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[9px] font-black uppercase text-amber-400"><Lock size={11} /> Locked</span>
                      ) : (
                        <button className="rounded-xl bg-rose-500/10 p-2 text-rose-500 hover:bg-rose-500 hover:text-white" onClick={() => removeRow(row.id)}>
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-white/10 dark:bg-black/20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
              {lockedFromIndent ? 'Indent selected hai, line item edit/delete locked rahega.' : 'Direct PO mode me item rows editable hain.'}
            </p>
            <div className="text-right">
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">Grand Total</p>
              <p className="text-[10px] font-black text-slate-500">
                Taxable Rs. {subTotal.toLocaleString('en-IN')} + GST Rs. {gstTotal.toLocaleString('en-IN')} + Charges Rs. {chargesNet.toLocaleString('en-IN')}
              </p>
              <p className="text-lg font-black text-blue-500">Rs. {grandTotal.toLocaleString('en-IN')}</p>
            </div>
          </div>
        </div>
      </div>

      </>
      )}

      {activeStep === 'details' && (
      <div className="card shrink-0 overflow-hidden p-0">
        <div className="card overflow-hidden p-0">
          <div className="border-b border-slate-200 px-4 py-3 dark:border-white/10">
            <p className="text-[9px] font-black uppercase tracking-[0.22em] text-cyan-400">Order Notes</p>
            <h2 className="mt-0.5 text-sm font-black text-slate-950 dark:text-white">Terms, schedule aur document reference</h2>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-white/10">
            <details className="group open:bg-slate-50 dark:open:bg-white/[0.03]" open>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[10px] font-black uppercase tracking-widest text-blue-500">
                <span className="flex items-center gap-2"><Truck size={14} /> Dispatch</span>
                <span className="text-[9px] text-slate-400">Delivery, transporter, schedule</span>
              </summary>
              <div className="grid grid-cols-1 gap-2 px-4 pb-4 sm:grid-cols-2 xl:grid-cols-3">
                <div>
                  <label className="label">Expected Delivery</label>
                  <input type="date" className={compactInputClass} value={deliveryDate} onChange={event => setDeliveryDate(event.target.value)} />
                </div>
                <div>
                  <label className="label">Delivery Time</label>
                  <input className={compactInputClass} value={deliveryTime} onChange={event => setDeliveryTime(event.target.value)} placeholder="7 days / urgent" />
                </div>
                <div>
                  <label className="label">Dispatch Mode</label>
                  <select className={compactInputClass} value={modeOfDispatch} onChange={event => setModeOfDispatch(event.target.value)}>
                    {dispatchModes.map(option => <option key={option} value={option}>{option}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Delivery Terms</label>
                  <input className={compactInputClass} value={deliveryTerms} onChange={event => setDeliveryTerms(event.target.value)} placeholder="Door delivery / ex-works" />
                </div>
                <div className={`sm:col-span-2 ${compactSelectWrapClass}`}>
                  <SearchableSelect
                    label="Transporter"
                    placeholder="Select transporter..."
                    options={transporters.map(t => ({
                      value: t.id,
                      label: `${t.transporterCode || ''} - ${t.transporterName || t.name || ''}`,
                      subLabel: [t.registrationNo, t.contactPerson, t.phone].filter(Boolean).join(' | ')
                    }))}
                    value={transporterId}
                    onChange={setTransporterId}
                  />
                </div>
              </div>
            </details>

            <details className="group open:bg-slate-50 dark:open:bg-white/[0.03]" open>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[10px] font-black uppercase tracking-widest text-emerald-500">
                <span className="flex items-center gap-2"><WalletCards size={14} /> Commercial</span>
                <span className="text-[9px] text-slate-400">Payment, freight, packing</span>
              </summary>
              <div className="grid grid-cols-1 gap-2 px-4 pb-4 sm:grid-cols-2 xl:grid-cols-3">
                <div>
                  <label className="label">Freight</label>
                  <select className={compactInputClass} value={freight} onChange={event => setFreight(event.target.value)}>
                    <option value="">Select freight</option>
                    {freightOptions.map(option => <option key={option} value={option}>{option}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Packing</label>
                  <input className={compactInputClass} value={packing} onChange={event => setPacking(event.target.value)} placeholder="Included / extra" />
                </div>
                <div>
                  <label className="label">Payment Mode</label>
                  <select className={compactInputClass} value={paymentMode} onChange={event => setPaymentMode(event.target.value)}>
                    {paymentModes.map(option => <option key={option} value={option}>{option}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Payment Terms</label>
                  <input className={compactInputClass} value={paymentTerms} onChange={event => setPaymentTerms(event.target.value)} placeholder="30 days" />
                </div>
                <div>
                  <label className="label">Validity</label>
                  <input className={compactInputClass} value={validity} onChange={event => setValidity(event.target.value)} placeholder="15 days" />
                </div>
                <div>
                  <label className="label">Warranty</label>
                  <input className={compactInputClass} value={warranty} onChange={event => setWarranty(event.target.value)} placeholder="12 months" />
                </div>
              </div>
            </details>

            <details className="group open:bg-slate-50 dark:open:bg-white/[0.03]" open>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[10px] font-black uppercase tracking-widest text-violet-500">
                <span className="flex items-center gap-2"><ReceiptText size={14} /> Terms</span>
                <span className="text-[9px] text-slate-400">Quotation, attachment, remarks</span>
              </summary>
              <div className="grid grid-cols-1 gap-2 px-4 pb-4 sm:grid-cols-2 xl:grid-cols-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="label">Order Ref. No</label>
                    <input className={compactInputClass} value={orderReferenceNo} onChange={event => setOrderReferenceNo(event.target.value)} placeholder="Vendor ref" />
                  </div>
                  <div>
                    <label className="label">Quotation No</label>
                    <input className={compactInputClass} value={quotationNo} onChange={event => setQuotationNo(event.target.value)} placeholder="Quote no." />
                  </div>
                </div>
                <div>
                  <label className="label">Terms Template</label>
                  <select className={compactInputClass} onChange={event => applyTermsTemplate(event.target.value)} defaultValue="">
                    <option value="">Select template</option>
                    {termsTemplates.map(template => <option key={template.id} value={template.id}>{template.title}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Attachment Ref.</label>
                  <input className={compactInputClass} value={attachmentRefs} onChange={event => setAttachmentRefs(event.target.value)} placeholder="Quote / drawing / email" />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Terms & Conditions</label>
                  <textarea className={`${compactInputClass} min-h-[82px] resize-none`} rows={3} value={termsConditions} onChange={event => setTermsConditions(event.target.value)} placeholder="Select template or type PO conditions..." />
                </div>
                <div>
                  <label className="label">PO Remarks</label>
                  <input className={compactInputClass} value={remarks} onChange={event => setRemarks(event.target.value)} placeholder="Internal note / vendor communication..." />
                </div>
              </div>
            </details>
          </div>
        </div>

      </div>
      )}

      {activeStep === 'review' && (
      <div className="grid shrink-0 gap-3 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <div className="card overflow-hidden p-0">
          <div className="border-b border-slate-200 px-4 py-3 dark:border-white/10">
            <p className="text-[9px] font-black uppercase tracking-[0.22em] text-cyan-400">Final Review</p>
            <h2 className="mt-0.5 text-sm font-black text-slate-950 dark:text-white">Submit se pehle PO summary check karein</h2>
          </div>
          <div className="grid gap-3 p-4 md:grid-cols-3">
            {[
              ['Vendor', vendors.find(v => v.id === vendorId)?.companyName || vendors.find(v => v.id === vendorId)?.name || '-'],
              ['Source', selectedIndent?.indentNo || 'Direct Purchase Order'],
              ['Items', `${purchaseRows.length} line(s)`],
              ['Delivery', deliveryDate || '-'],
              ['Payment', `${paymentMode || '-'} / ${paymentTerms || '-'}`],
              ['Freight', freight || '-']
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{label}</p>
                <p className="mt-1 text-xs font-black text-slate-900 dark:text-white">{value}</p>
              </div>
            ))}
          </div>
          <div className="border-t border-slate-200 p-4 dark:border-white/10">
            <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-slate-500">Terms / Remarks</p>
            <div className="min-h-[82px] rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
              {termsConditions || remarks || 'No terms or remarks added.'}
            </div>
          </div>
        </div>

        <div className="card p-4">
          <p className="text-[9px] font-black uppercase tracking-[0.22em] text-amber-500">Charges & Total</p>
          <div className="mt-3 space-y-2">
            {[
              ['Discount', 'discount'],
              ['Freight Charge', 'freightCharge'],
              ['Packing Charge', 'packingCharge'],
              ['Insurance', 'insuranceCharge'],
              ['Other Charge', 'otherCharge'],
              ['Round Off', 'roundOff']
            ].map(([label, key]) => (
              <div key={key} className="grid grid-cols-[1fr_120px] items-center gap-2">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">{label}</label>
                <input
                  type="number"
                  className={`${compactInputClass} text-right font-black`}
                  value={charges[key]}
                  onChange={event => updateCharge(key, event.target.value)}
                  placeholder="0.00"
                />
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-1 border-t border-slate-200 pt-3 text-right dark:border-white/10">
            <p className="text-[10px] font-black text-slate-500">Taxable Rs. {subTotal.toLocaleString('en-IN')}</p>
            <p className="text-[10px] font-black text-slate-500">GST Rs. {gstTotal.toLocaleString('en-IN')}</p>
            <p className="text-[10px] font-black text-slate-500">Charges Rs. {chargesNet.toLocaleString('en-IN')}</p>
            <p className="text-xl font-black text-blue-500">Rs. {grandTotal.toLocaleString('en-IN')}</p>
          </div>
        </div>
      </div>
      )}

      <div className="card shrink-0 p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            className={`btn-secondary min-w-[120px] ${activeStepIndex === 0 ? 'opacity-50' : ''}`}
            onClick={goBack}
            disabled={activeStepIndex === 0 || saving}
          >
            Previous
          </button>
          <div className="text-center">
            <p className="text-[9px] font-black uppercase tracking-[0.22em] text-slate-400">Current Step</p>
            <p className="text-xs font-black text-slate-900 dark:text-white">{activeStepIndex + 1} / {poSteps.length} - {poSteps[activeStepIndex]?.label}</p>
          </div>
          {activeStep !== 'review' ? (
            <button type="button" className="btn-primary min-w-[140px]" onClick={goNext} disabled={saving}>
              Next
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary min-w-[190px]"
              onClick={submit}
              disabled={saving}
              title={selectedIndentHasNoPurchase ? 'Selected indent stock se covered hai; PO create nahi hoga.' : undefined}
            >
              {saving ? 'Saving...' : submitLabel}
            </button>
          )}
        </div>
      </div>
      </div>
    </div>
  )
}
