import { useEffect, useMemo, useState } from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import JsBarcode from 'jsbarcode'
import {
  Badge,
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
import { CheckCircle, Printer, RotateCcw, Tag, XCircle, Trash2, Wand2 } from 'lucide-react'
import { usePermissions } from '../../hooks/usePermissions'

const todayInput = () => new Date().toISOString().slice(0, 10)
const getFiscalYearDates = (referenceDate = todayInput()) => {
  const date = referenceDate ? new Date(referenceDate) : new Date()
  const year = Number.isNaN(date.getTime()) ? new Date().getFullYear() : date.getFullYear()
  const month = Number.isNaN(date.getTime()) ? new Date().getMonth() : date.getMonth()
  const startYear = month >= 3 ? year : year - 1
  return {
    mfgDate: `${startYear}-04-01`,
    expDate: `${startYear + 1}-03-31`,
    fyCode: `${String(startYear).slice(-2)}${String(startYear + 1).slice(-2)}`
  }
}

const generateBatchNo = (line, referenceDate) => {
  const { fyCode } = getFiscalYearDates(referenceDate)
  const code = String(line?.item?.itemCode || 'ITEM').replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 12) || 'ITEM'
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase()
  return `BT-${code}-${fyCode}-${stamp}`
}

const number = (value) => {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) ? parsed : 0
}

const money = (value) => `Rs. ${number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const dateText = (value) => value ? String(value).slice(0, 10) : '-'
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
const canDeleteBillRecord = bill => !(bill?.status === 'APPROVED' && (bill?.stockProducts || []).length > 0)
const billDeleteLockMessage = 'Is Purchase Bill ka stock batch available hai. Pehle linked stock batch delete karein.'
const rateMismatch = line => Math.abs(number(line.rate) - number(line.poRate ?? line.rate)) > 0.0001

const getQcRows = (inspection) => {
  if (!inspection) return []
  if (Array.isArray(inspection.qcObservations)) return inspection.qcObservations
  if (Array.isArray(inspection.qcParameters)) return inspection.qcParameters
  return []
}

const getBillQc = (bill = {}) => {
  const rows = bill.grn?.incomingInspections || []
  return rows.find(inspection => inspection.itemId === bill.itemId)
    || rows.find(inspection => !inspection.itemId)
    || rows.find(inspection => inspection.item?.itemCode === bill.item?.itemCode)
    || null
}

const createBarcodeSvg = (value) => {
  const code = String(value || '').trim()
  if (!code || typeof document === 'undefined') return ''
  try {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    JsBarcode(svg, code, {
      format: 'CODE128',
      width: 1.7,
      height: 58,
      margin: 0,
      displayValue: false
    })
    return new XMLSerializer().serializeToString(svg)
  } catch (error) {
    return ''
  }
}

const emptyForm = () => ({
  poId: '',
  grnId: '',
  invoiceNo: '',
  invoiceDate: todayInput(),
  lines: []
})

const getGrnAcceptedQtyByItem = grn => {
  if (Array.isArray(grn?.incomingInspections) && grn.incomingInspections.length) {
    const accepted = new Map()
    grn.incomingInspections.forEach(inspection => {
      if (inspection.status !== 'APPROVED' || !inspection.itemId) return
      accepted.set(inspection.itemId, (accepted.get(inspection.itemId) || 0) + number(inspection.acceptedQty))
    })
    return accepted
  }
  if (Array.isArray(grn?.lineItems) && grn.lineItems.length) {
    const accepted = new Map()
    grn.lineItems.forEach(line => {
      if (!line.itemId) return
      accepted.set(line.itemId, (accepted.get(line.itemId) || 0) + number(line.receivedQty))
    })
    return accepted
  }
  const poItems = grn?.po?.items || []
  const totalPoQty = poItems.reduce((sum, line) => sum + number(line.qty), 0)
  return new Map(poItems.map(line => [
    line.itemId,
    totalPoQty > 0 ? (number(line.qty) / totalPoQty) * number(grn.acceptedQty) : 0
  ]))
}

const getRequiredQcItems = grn => {
  const receivedByItem = new Map()
  if (Array.isArray(grn?.lineItems)) {
    grn.lineItems.forEach(line => {
      if (!line.itemId) return
      receivedByItem.set(line.itemId, (receivedByItem.get(line.itemId) || 0) + number(line.receivedQty))
    })
  }
  const poItemsById = new Map((grn?.po?.items || []).map(line => [line.itemId, line]))
  const lineNames = new Map()
  if (Array.isArray(grn?.lineItems)) {
    grn.lineItems.forEach(line => {
      if (line.itemId) lineNames.set(line.itemId, line.itemName || line.itemCode || line.itemId)
    })
  }
  return [...receivedByItem.entries()]
    .filter(([, qty]) => qty > 0.0001)
    .map(([itemId, qty]) => ({
      itemId,
      qty,
      name: poItemsById.get(itemId)?.item?.itemName || poItemsById.get(itemId)?.itemName || lineNames.get(itemId) || itemId
    }))
}

const getGrnQcGate = grn => {
  const requiredItems = getRequiredQcItems(grn)
  const inspectedQc = new Set((grn?.incomingInspections || [])
    .filter(inspection => inspection.status !== 'PENDING')
    .map(inspection => inspection.itemId || 'DIRECT'))
  const missingItems = requiredItems.filter(item => !inspectedQc.has(item.itemId || 'DIRECT'))
  return {
    complete: requiredItems.length > 0 && missingItems.length === 0,
    requiredItems,
    missingItems
  }
}

const openPrintDocument = (title, body) => {
  const win = window.open('', '_blank', 'width=980,height=760')
  if (!win) return
  win.document.write(`
    <html>
      <head>
        <title>${escapeHtml(title)}</title>
        <style>
          body{font-family:Arial,sans-serif;margin:32px;color:#111827;background:#fff}
          .sheet{max-width:900px;margin:auto;border:1px solid #d1d5db;border-radius:18px;padding:28px}
          h1{font-size:22px;margin:0;text-transform:uppercase;letter-spacing:.02em}
          .sub{margin:6px 0 22px;color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:.16em}
          .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:22px}
          .box{border:1px solid #e5e7eb;border-radius:14px;padding:12px}
          .label{font-size:10px;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:.12em}
          .value{font-size:14px;font-weight:800;margin-top:4px;text-transform:uppercase}
          table{width:100%;border-collapse:collapse;margin-top:10px}
          th,td{border-bottom:1px solid #e5e7eb;padding:12px;text-align:left;font-size:12px}
          th{background:#f8fafc;text-transform:uppercase;font-size:10px;letter-spacing:.12em;color:#475569}
          .total{text-align:right;font-size:18px;font-weight:900;margin-top:18px}
          .sticker{width:360px;border:2px solid #111827;border-radius:18px;padding:22px;margin:auto;text-align:center}
          .barcode{height:72px;margin:18px auto;display:flex;align-items:center;justify-content:center;background:#fff}
          .barcode svg{width:100%;max-width:310px;height:64px;display:block}
          .barcode-fallback{border:1px dashed #111827;padding:10px;font-family:monospace;font-weight:900;letter-spacing:2px}
          @media print{body{margin:0}.sheet{border:0;border-radius:0}}
        </style>
      </head>
      <body>${body}<script>setTimeout(() => window.print(), 300);</script></body>
    </html>
  `)
  win.document.close()
}

const printMaterialPreview = (bill = {}) => {
  const itemName = bill.item?.itemName || bill.item?.name || 'Material'
  const itemCode = bill.item?.itemCode || bill.item?.code || ''
  const qc = getBillQc(bill)
  const qcRows = getQcRows(qc)
  const labelCode = [bill.billNo, itemCode, bill.batchNo].filter(Boolean).join('-') || bill.id || 'MATERIAL-PREVIEW'
  const barcodeSvg = createBarcodeSvg(labelCode)
  openPrintDocument('Material Print Preview', `
    <div class="sheet">
      <div style="display:flex;justify-content:space-between;gap:18px;align-items:flex-start;border-bottom:2px solid #111827;padding-bottom:18px;margin-bottom:18px">
        <div>
          <div class="label">Purchase Material Preview</div>
          <h1>${escapeHtml(itemName)}</h1>
          <div class="sub">${escapeHtml(itemCode || 'NO CODE')} | ${escapeHtml(bill.item?.unit?.unitCode || '')}</div>
        </div>
        <div style="width:260px;text-align:center">
          <div class="barcode" style="height:54px;margin:0 auto 8px">${barcodeSvg || `<div class="barcode-fallback">${escapeHtml(labelCode)}</div>`}</div>
          <div class="label">${escapeHtml(labelCode)}</div>
        </div>
      </div>
      <div class="grid">
        <div class="box"><div class="label">Bill No</div><div class="value">${escapeHtml(bill.billNo || '-')}</div></div>
        <div class="box"><div class="label">Invoice No</div><div class="value">${escapeHtml(bill.invoiceNo || '-')}</div></div>
        <div class="box"><div class="label">Invoice Date</div><div class="value">${escapeHtml(dateText(bill.invoiceDate))}</div></div>
        <div class="box"><div class="label">Approval Status</div><div class="value">${escapeHtml(bill.status || '-')}</div></div>
        <div class="box"><div class="label">PO No</div><div class="value">${escapeHtml(bill.po?.poNo || '-')}</div></div>
        <div class="box"><div class="label">GRN No</div><div class="value">${escapeHtml(bill.grn?.grnNo || '-')}</div></div>
        <div class="box"><div class="label">Gate Pass</div><div class="value">${escapeHtml(bill.grn?.gatePass?.gatePassNo || '-')}</div></div>
        <div class="box"><div class="label">Vendor</div><div class="value">${escapeHtml(bill.vendor?.companyName || '-')}</div></div>
        <div class="box"><div class="label">Batch No</div><div class="value">${escapeHtml(bill.batchNo || '-')}</div></div>
        <div class="box"><div class="label">MFG / EXP</div><div class="value">${escapeHtml(dateText(bill.mfgDate))} / ${escapeHtml(dateText(bill.expDate))}</div></div>
      </div>
      <table>
        <thead><tr><th>Item</th><th>Code</th><th>Qty</th><th>Rate</th><th>Tax</th><th>Total</th></tr></thead>
        <tbody><tr>
          <td>${escapeHtml(itemName)}</td>
          <td>${escapeHtml(itemCode || '-')}</td>
          <td>${escapeHtml(bill.qty || 0)} ${escapeHtml(bill.item?.unit?.unitCode || '')}</td>
          <td>${escapeHtml(money(bill.rate))}</td>
          <td>CGST ${escapeHtml(number(bill.cgst))}% / SGST ${escapeHtml(number(bill.sgst))}% / IGST ${escapeHtml(number(bill.igst))}%</td>
          <td>${escapeHtml(money(bill.totalAmount))}</td>
        </tr></tbody>
      </table>
      <h1 style="font-size:16px;margin-top:24px">Incoming QC Details</h1>
      <div class="grid">
        <div class="box"><div class="label">QC No</div><div class="value">${escapeHtml(qc?.inspectionNo || '-')}</div></div>
        <div class="box"><div class="label">QC Date</div><div class="value">${escapeHtml(dateText(qc?.date))}</div></div>
        <div class="box"><div class="label">QC Result</div><div class="value">${escapeHtml(qc?.qcResult || '-')}</div></div>
        <div class="box"><div class="label">Inspected By</div><div class="value">${escapeHtml(qc?.inspectedBy || '-')}</div></div>
      </div>
      <table>
        <thead><tr><th>Parameter</th><th>Standard</th><th>Observed / Observation</th><th>Result</th></tr></thead>
        <tbody>
          ${qcRows.length ? qcRows.map(row => `
            <tr>
              <td>${escapeHtml(row.name || row.parameterName || '-')} ${escapeHtml(row.unit || '')}</td>
              <td>${escapeHtml(row.expectedValue || `${row.minValue ?? '-'} - ${row.maxValue ?? '-'} ${row.unit || ''}`)}</td>
              <td>${escapeHtml(row.observed || row.observation || '-')}</td>
              <td style="font-weight:900;color:${row.pass ? '#059669' : '#e11d48'}">${row.pass ? 'PASS' : 'FAIL'}</td>
            </tr>
          `).join('') : '<tr><td colspan="4">QC parameter detail available nahi hai.</td></tr>'}
        </tbody>
      </table>
      ${qc?.remark ? `<div class="box" style="margin-top:14px"><div class="label">QC Remark</div><div class="value">${escapeHtml(qc.remark)}</div></div>` : ''}
      <div class="total">Material Value: ${escapeHtml(money(bill.totalAmount))}</div>
    </div>
  `)
}

const printMaterialLabel = (bill = {}) => {
  const itemName = bill.item?.itemName || bill.item?.name || 'Material'
  const itemCode = bill.item?.itemCode || bill.item?.code || ''
  const labelCode = [bill.billNo, itemCode, bill.batchNo].filter(Boolean).join('-') || bill.id || 'MATERIAL-LABEL'
  const barcodeSvg = createBarcodeSvg(labelCode)
  openPrintDocument('Material Label', `
    <div class="sheet">
      <div class="sticker">
        <div class="label">Purchase Material Label</div>
        <h1 style="font-size:18px;margin-top:10px">${escapeHtml(itemName)}</h1>
        <div class="sub">${escapeHtml(itemCode || 'NO CODE')}</div>
        <div class="barcode">${barcodeSvg || `<div class="barcode-fallback">${escapeHtml(labelCode)}</div>`}</div>
        <div class="value">${escapeHtml(labelCode)}</div>
        <table>
          <tr><th>Batch</th><td>${escapeHtml(bill.batchNo || '-')}</td></tr>
          <tr><th>Qty</th><td>${escapeHtml(bill.qty || 0)} ${escapeHtml(bill.item?.unit?.unitCode || '')}</td></tr>
          <tr><th>Vendor</th><td>${escapeHtml(bill.vendor?.companyName || '-')}</td></tr>
          <tr><th>Mfg / Exp</th><td>${escapeHtml(dateText(bill.mfgDate))} / ${escapeHtml(dateText(bill.expDate))}</td></tr>
        </table>
      </div>
    </div>
  `)
}

export default function PurchaseBills() {
  const { canDeleteSingle, canDeleteMulti } = usePermissions('purchase_bills')
  const [list, setList] = useState([])
  const [grns, setGRNs] = useState([])
  const [stores, setStores] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(emptyForm())
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedIds, setSelectedIds] = useState([])

  const load = async () => {
    setLoading(true)
    try {
      const [billRes, grnRes, storeRes] = await Promise.all([
        api.get('/purchase-bills'),
        api.get('/grn', { params: { status: 'APPROVED' } }),
        api.get('/stores')
      ])
      setList(billRes.data.data || [])
      setGRNs(grnRes.data.data || [])
      setStores((storeRes.data.data || []).filter(store => store.isActive !== false))
    } catch (error) {
      toast.error(error.response?.data?.message || 'Purchase bill data load nahi ho paaya')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const selectedGRN = useMemo(() => grns.find(grn => grn.id === form.grnId), [grns, form.grnId])
  const selectedPO = selectedGRN?.po
  const storeOptions = useMemo(() => stores.map(store => ({
    value: store.id,
    label: `${store.storeCode} - ${store.storeName}`,
    subLabel: String(store.storeType || '').replace(/_/g, ' ')
  })), [stores])
  const defaultStoreId = storeOptions[0]?.value || ''

  const grnOptions = useMemo(() => grns
    .map(grn => {
      const qcGate = getGrnQcGate(grn)
      const acceptedByItem = getGrnAcceptedQtyByItem(grn)
      const bills = grn.purchaseBills || []
      const billableLines = (grn.po?.items || []).filter(line => {
        const billedQty = bills
          .filter(bill => bill.status !== 'REJECTED' && bill.itemId === line.itemId)
          .reduce((sum, bill) => sum + number(bill.qty), 0)
        return (acceptedByItem.get(line.itemId) || 0) - billedQty > 0.0001
      })
      return {
        value: grn.id,
        label: `${grn.grnNo} - ${grn.po?.poNo || 'PO'}`,
        subLabel: qcGate.complete
          ? `${grn.po?.vendor?.companyName || 'Vendor'} | QC PASS | Lines ${billableLines.length}`
          : `${grn.po?.vendor?.companyName || 'Vendor'} | QC pending: ${qcGate.missingItems.map(item => item.name).slice(0, 2).join(', ') || 'items'}`,
        billableLines: billableLines.length,
        qcComplete: qcGate.complete
      }
    })
    .filter(option => option.billableLines > 0 && option.qcComplete), [grns])

  const handleGRNChange = (grnId) => {
    const grn = grns.find(item => item.id === grnId)
    const qcGate = getGrnQcGate(grn)
    if (grn && !qcGate.complete) {
      toast.error(`Incoming QC pending hai: ${qcGate.missingItems.map(item => item.name).slice(0, 3).join(', ')}`)
      setForm(emptyForm())
      return
    }
    const acceptedByItem = getGrnAcceptedQtyByItem(grn)
    const grnBills = grn?.purchaseBills || []
    const lines = (grn?.po?.items || [])
      .map(line => {
        const gst = line.item?.gst || {}
        const acceptedQty = acceptedByItem.get(line.itemId) || 0
        const billedQty = grnBills
          .filter(bill => bill.status !== 'REJECTED' && bill.itemId === line.itemId)
          .reduce((sum, bill) => sum + number(bill.qty), 0)
        const balanceQty = Math.max(0, acceptedQty - billedQty)
        return {
          id: line.id,
          itemId: line.itemId,
          item: line.item,
          orderedQty: number(line.qty),
          billedQty,
          acceptedQty,
          balanceQty,
          selected: true,
          receivedQty: balanceQty,
          poRate: number(line.rate),
          rate: number(line.rate),
          cgst: number(gst.cgstRate),
          sgst: number(gst.sgstRate),
          igst: number(gst.igstRate),
          batchNo: '',
          mfgDate: '',
          expDate: '',
          receivingStoreId: defaultStoreId
        }
      })
      .filter(line => number(line.balanceQty) > 0)
    setForm({ ...emptyForm(), poId: grn?.poId || '', grnId, lines })
  }

  const updateLine = (lineId, patch) => {
    setForm(current => ({
      ...current,
      lines: current.lines.map(line => line.id === lineId ? { ...line, ...patch } : line)
    }))
  }

  const autoGenerateBatchForLine = (lineId) => {
    setForm(current => {
      const fyDates = getFiscalYearDates(current.invoiceDate)
      return {
        ...current,
        lines: current.lines.map(line => {
          if (line.id !== lineId) return line
          return {
            ...line,
            batchNo: generateBatchNo(line, current.invoiceDate),
            mfgDate: line.mfgDate || fyDates.mfgDate,
            expDate: line.expDate || fyDates.expDate
          }
        })
      }
    })
  }

  const selectedLines = form.lines.filter(line => line.selected && number(line.receivedQty) > 0)
  const totalAmount = selectedLines.reduce((sum, line) => {
    const taxable = number(line.receivedQty) * number(line.rate)
    return sum + taxable + (taxable * number(line.cgst) / 100) + (taxable * number(line.sgst) / 100) + (taxable * number(line.igst) / 100)
  }, 0)

  const save = async () => {
    if (!form.grnId) return toast.error('Approved GRN select karein.')
    if (!form.poId) return toast.error('Selected GRN ka PO reference missing hai.')
    if (!form.invoiceNo.trim()) return toast.error('Invoice number required hai.')
    if (!form.invoiceDate) return toast.error('Invoice date required hai.')
    if (!selectedLines.length) return toast.error('At least one received item select karein.')
    const invalid = selectedLines.find(line => number(line.receivedQty) > number(line.balanceQty))
    if (invalid) return toast.error(`${invalid.item?.itemName || 'Item'} ki received qty balance se zyada hai.`)
    const rateChanged = selectedLines.find(rateMismatch)
    if (rateChanged) return toast.error(`${rateChanged.item?.itemName || 'Item'} ka invoice rate PO rate se match nahi hai. PO Rate ${money(rateChanged.poRate)}, Invoice Rate ${money(rateChanged.rate)}.`)
    const missingBatch = selectedLines.find(line => line.item?.batchNumberEnabled !== false && !String(line.batchNo || '').trim())
    if (missingBatch) return toast.error(`${missingBatch.item?.itemName || 'Item'} batch-enabled item hai. Batch no required hai ya Auto Batch use karein.`)
    const missingStore = selectedLines.find(line => !line.receivingStoreId)
    if (missingStore) return toast.error(`${missingStore.item?.itemName || 'Item'} ke liye receiving store select karein.`)
    const lineDefaults = getFiscalYearDates(form.invoiceDate)

    setSaving(true)
    try {
      await api.post('/purchase-bills', {
        poId: form.poId,
        grnId: form.grnId,
        invoiceNo: form.invoiceNo.trim(),
        invoiceDate: form.invoiceDate,
        lines: selectedLines.map(line => ({
          itemId: line.itemId,
          receivedQty: number(line.receivedQty),
          rate: number(line.rate),
          poRate: number(line.poRate),
          cgst: number(line.cgst),
          sgst: number(line.sgst),
          igst: number(line.igst),
          receivingStoreId: line.receivingStoreId,
          batchNo: String(line.batchNo || '').trim().toUpperCase(),
          mfgDate: line.item?.batchNumberEnabled !== false ? (line.mfgDate || lineDefaults.mfgDate) : (line.mfgDate || undefined),
          expDate: line.item?.batchNumberEnabled !== false ? (line.expDate || lineDefaults.expDate) : (line.expDate || undefined)
        }))
      })
      toast.success('Purchase bill saved. Approval queue me bhej diya.')
      setModal(false)
      setForm(emptyForm())
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Purchase bill save nahi ho paaya')
    } finally {
      setSaving(false)
    }
  }

  const approveBill = async (bill, status) => {
    try {
      await api.post(`/purchase-bills/${bill.id}/approve`, { status })
      toast.success(`Bill ${status.toLowerCase()} ho gaya`)
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Bill approval update nahi ho paaya')
    }
  }

  const handleDelete = async (bill) => {
    if (!canDeleteBillRecord(bill)) return toast.error(billDeleteLockMessage)
    if (!window.confirm('Delete this purchase bill?')) return
    try {
      await api.delete(`/purchase-bills/${bill.id}`)
      toast.success('Purchase bill deleted')
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Delete failed')
    }
  }

  const deleteSelected = async () => {
    if (!selectedIds.length) return
    const invalid = list.filter(bill => selectedIds.includes(bill.id) && !canDeleteBillRecord(bill))
    if (invalid.length) return toast.error(billDeleteLockMessage)
    if (!canDeleteMulti && selectedIds.length > 1) return toast.error('Multiple purchase bills delete karne ki permission nahi hai.')
    if (!window.confirm(`${selectedIds.length} selected purchase bill delete karne hain?`)) return
    try {
      await Promise.all(selectedIds.map(id => api.delete(`/purchase-bills/${id}`)))
      toast.success('Selected purchase bills deleted')
      setSelectedIds([])
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Selected delete failed')
    }
  }

  const filtered = list.filter(bill => {
    const matchesStatus = !statusFilter || bill.status === statusFilter
    const matchesExcel = recordFilterIds === null || recordFilterIds.includes(bill.id)
    return matchesStatus && matchesExcel
  })
  const pagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ recordFilterIds, statusFilter }),
    pageSize: 50
  })
  const pageRecords = pagination.pageRecords
  const deletablePageRecords = pageRecords.filter(canDeleteBillRecord)
  const allPageSelected = deletablePageRecords.length > 0 && deletablePageRecords.every(bill => selectedIds.includes(bill.id))
  const toggleSelect = (bill) => {
    if (!canDeleteBillRecord(bill)) return toast.error(billDeleteLockMessage)
    setSelectedIds(current => current.includes(bill.id) ? current.filter(item => item !== bill.id) : [...current, bill.id])
  }
  const toggleSelectAll = () => {
    if (allPageSelected) {
      setSelectedIds(current => current.filter(id => !deletablePageRecords.some(bill => bill.id === id)))
      return
    }
    setSelectedIds(current => [...new Set([...current, ...deletablePageRecords.map(bill => bill.id)])])
  }

  return (
    <div className="record-page-shell">
      <PageHeader
        title="Purchase Bill Receiving"
        subtitle="Approved receipt / Incoming QC select karke supplier invoice post karein. Bill qty accepted material balance se locked rahegi."
        actions={(
          <>
            {selectedIds.length > 0 && (
              <button className="btn-danger" onClick={deleteSelected} disabled={!canDeleteSingle && !canDeleteMulti}>
                <Trash2 size={15} /> Delete Selected ({selectedIds.length})
              </button>
            )}
            <button
              className="btn-primary"
              onClick={() => {
                setForm(emptyForm())
                setModal(true)
              }}
            >
              + Add Purchase Bill
            </button>
          </>
        )}
      />

      <div className="record-filter-card card grid gap-2 border-slate-200 bg-white/70 px-4 py-2.5 shadow-sm backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:grid-cols-[minmax(0,1fr)_minmax(180px,240px)_44px] md:items-end">
        <RecordSearchFilter
          label="Purchase Bill Search"
          records={list}
          getLabel={bill => `${bill.billNo || ''} - ${bill.grn?.grnNo || ''} - ${bill.po?.poNo || ''} - ${bill.vendor?.companyName || ''} - ${bill.invoiceNo || ''}`}
          value={recordFilterIds}
          onChange={setRecordFilterIds}
          placeholder="All Bills"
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
        <button type="button" onClick={() => { setRecordFilterIds(null); setStatusFilter('') }} className="btn-secondary !h-9 !w-11 !p-0" title="Reset filters">
          <RotateCcw size={14} />
        </button>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card table-container">
          <table className="w-full min-w-[1180px]">
            <thead className="table-head">
              <tr>
                <th className="w-14 px-6 py-4"><input type="checkbox" checked={allPageSelected} onChange={toggleSelectAll} disabled={!deletablePageRecords.length} className="h-4 w-4 rounded border-slate-300 accent-blue-600 disabled:opacity-40" /></th>
                {['Bill No', 'Receipt / PO / Vendor', 'Invoice', 'Item', 'Qty', 'Rate', 'Tax', 'Total', 'Status', 'Actions'].map(header => (
                  <th key={header} className="table-th">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={11}><Empty message="No purchase bills found" /></td></tr>
              ) : pageRecords.map(bill => (
                <tr key={bill.id} data-record-id={bill.id} className="hover:bg-slate-50 dark:hover:bg-white/5">
                  <td className="table-td"><input type="checkbox" checked={selectedIds.includes(bill.id)} onChange={() => toggleSelect(bill)} disabled={!canDeleteBillRecord(bill)} title={canDeleteBillRecord(bill) ? 'Select bill' : billDeleteLockMessage} className="h-4 w-4 rounded border-slate-300 accent-blue-600 disabled:opacity-40" /></td>
                  <td className="table-td font-mono text-xs font-black text-blue-500">{bill.billNo}</td>
                  <td className="table-td">
                    <p className="text-xs font-black uppercase text-slate-950 dark:text-white">{bill.grn?.grnNo || 'Legacy Bill'}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase text-blue-500">{bill.po?.poNo}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase text-slate-400">{bill.vendor?.companyName}</p>
                  </td>
                  <td className="table-td">
                    <p className="text-xs font-black uppercase">{bill.invoiceNo}</p>
                    <p className="mt-1 text-[10px] font-bold text-slate-400">{dateText(bill.invoiceDate)}</p>
                  </td>
                  <td className="table-td">
                    <p className="text-xs font-black uppercase text-slate-950 dark:text-white">{bill.item?.itemName}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase text-cyan-400">{bill.item?.itemCode}</p>
                  </td>
                  <td className="table-td font-black">{number(bill.qty).toLocaleString('en-IN')} {bill.item?.unit?.unitCode || ''}</td>
                  <td className="table-td font-black">{money(bill.rate)}</td>
                  <td className="table-td text-[10px] font-bold uppercase text-slate-400">
                    CGST {number(bill.cgst)}% / SGST {number(bill.sgst)}% / IGST {number(bill.igst)}%
                  </td>
                  <td className="table-td font-black text-emerald-500">{money(bill.totalAmount)}</td>
                  <td className="table-td"><Badge status={bill.status} /></td>
                  <td className="table-td">
                    <div className="flex flex-wrap justify-end gap-2">
                      <button title="Material Print Preview" onClick={() => printMaterialPreview(bill)} className="rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-blue-600 hover:text-white dark:bg-white/5"><Printer size={14} /></button>
                      <button title="Material Label" onClick={() => printMaterialLabel(bill)} className="rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-emerald-600 hover:text-white dark:bg-white/5"><Tag size={14} /></button>
                      {bill.status === 'PENDING' && (
                        <>
                          <button title="Approve Bill" onClick={() => approveBill(bill, 'APPROVED')} className="rounded-xl bg-emerald-500/10 p-2 text-emerald-500 transition-all hover:bg-emerald-600 hover:text-white"><CheckCircle size={14} /></button>
                          <button title="Reject Bill" onClick={() => approveBill(bill, 'REJECTED')} className="rounded-xl bg-rose-500/10 p-2 text-rose-500 transition-all hover:bg-rose-600 hover:text-white"><XCircle size={14} /></button>
                        </>
                      )}
                      {canDeleteSingle && canDeleteBillRecord(bill) && (
                        <button title="Delete Bill" onClick={() => handleDelete(bill)} className="rounded-xl bg-red-500/10 p-2 text-red-500 transition-all hover:bg-red-600 hover:text-white" aria-label="Delete Purchase Bill"><Trash2 size={14} /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="purchase bills" />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title="Receive Purchase Bill" size="full">
        <div className="space-y-7">
          <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr_1fr]">
            <SearchableSelect
              label="Approved Receipt With Bill Balance *"
              placeholder="Select approved receipt..."
              options={grnOptions}
              value={form.grnId}
              onChange={handleGRNChange}
            />
            <div>
              <label className="label">Invoice No *</label>
              <input className="input-field" value={form.invoiceNo} onChange={event => setForm(current => ({ ...current, invoiceNo: event.target.value }))} />
            </div>
            <div>
              <label className="label">Invoice Date *</label>
              <input type="date" className="input-field" value={form.invoiceDate} onChange={event => setForm(current => ({ ...current, invoiceDate: event.target.value }))} />
            </div>
          </div>

          {selectedPO && (
            <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-4">
              <div className="grid gap-3 text-xs font-bold uppercase text-slate-500 dark:text-slate-400 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-cyan-400/10 bg-white/60 p-3 dark:bg-black/20">
                  <span className="block text-[10px] tracking-widest">Receipt / PO</span>
                  <b className="mt-1 block text-slate-950 dark:text-white">{selectedGRN?.grnNo} / {selectedPO.poNo}</b>
                </div>
                <div className="rounded-xl border border-cyan-400/10 bg-white/60 p-3 dark:bg-black/20">
                  <span className="block text-[10px] tracking-widest">Vendor</span>
                  <b className="mt-1 block text-slate-950 dark:text-white">{selectedPO.vendor?.companyName}</b>
                </div>
                <div className="rounded-xl border border-cyan-400/10 bg-white/60 p-3 dark:bg-black/20">
                  <span className="block text-[10px] tracking-widest">Gate Pass</span>
                  <b className="mt-1 block text-slate-950 dark:text-white">{selectedGRN?.gatePass?.gatePassNo || '-'}</b>
                </div>
                <div className="rounded-xl border border-cyan-400/10 bg-white/60 p-3 dark:bg-black/20">
                  <span className="block text-[10px] tracking-widest">Accepted Qty</span>
                  <b className="mt-1 block text-slate-950 dark:text-white">{number(selectedGRN?.acceptedQty).toLocaleString('en-IN')}</b>
                </div>
              </div>
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10">
            <div className="custom-scrollbar overflow-x-auto">
            <table className="w-full min-w-[1740px] table-fixed">
              <colgroup>
                <col className="w-[54px]" />
                <col className="w-[210px]" />
                <col className="w-[150px]" />
                <col className="w-[230px]" />
                <col className="w-[120px]" />
                <col className="w-[110px]" />
                <col className="w-[130px]" />
                <col className="w-[140px]" />
                <col className="w-[290px]" />
                <col className="w-[155px]" />
                <col className="w-[155px]" />
                <col className="w-[130px]" />
              </colgroup>
              <thead className="table-head">
                <tr>
                  {['Bill', 'Item', 'Accepted / Balance', 'Receiving Store', 'Bill Qty', 'PO Rate', 'Invoice Rate', 'Rate Check', 'Batch', 'Mfg', 'Expiry', 'Line Total'].map(header => (
                    <th key={header} className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {form.lines.length === 0 ? (
                  <tr><td colSpan={12}><Empty message="Receipt select karte hi billable accepted items yahan show honge" /></td></tr>
                ) : form.lines.map(line => {
                  const taxable = number(line.receivedQty) * number(line.rate)
                  const total = taxable + (taxable * number(line.cgst) / 100) + (taxable * number(line.sgst) / 100) + (taxable * number(line.igst) / 100)
                  return (
                    <tr key={line.id} className="border-b border-slate-100 align-middle last:border-0 dark:border-white/5">
                      <td className="px-4 py-3">
                        <input type="checkbox" checked={line.selected} onChange={event => updateLine(line.id, { selected: event.target.checked })} className="h-4 w-4 accent-blue-600" />
                      </td>
                      <td className="px-4 py-3">
                        <p className="line-clamp-2 text-xs font-black uppercase leading-5 text-slate-950 dark:text-white">{line.item?.itemName}</p>
                        <p className="mt-1 text-[10px] font-bold uppercase leading-4 text-cyan-400">{line.item?.itemCode} / {line.item?.unit?.unitCode}</p>
                      </td>
                      <td className="px-4 py-3 text-xs font-black">
                        {number(line.acceptedQty).toLocaleString('en-IN')} / <span className="text-emerald-500">{number(line.balanceQty).toLocaleString('en-IN')}</span>
                      </td>
                      <td className="px-4 py-3">
                        <SearchableSelect
                          placeholder="Select store..."
                          options={storeOptions}
                          value={line.receivingStoreId}
                          onChange={value => updateLine(line.id, { receivingStoreId: value })}
                          compact
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input type="number" min="0" max={line.balanceQty} className="input-field w-full text-center font-black" value={line.receivedQty} onChange={event => updateLine(line.id, { receivedQty: event.target.value })} />
                      </td>
                      <td className="px-4 py-3 text-xs font-black text-slate-500">{money(line.poRate)}</td>
                      <td className="px-4 py-3">
                        <input type="number" min="0" step="0.01" className={`input-field w-full text-right font-black ${rateMismatch(line) ? 'border-rose-500 text-rose-500 focus:border-rose-500' : ''}`} value={line.rate} onChange={event => updateLine(line.id, { rate: event.target.value })} />
                      </td>
                      <td className="px-4 py-3">
                        {rateMismatch(line) ? (
                          <span className="inline-flex rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[9px] font-black uppercase text-rose-500">
                            Mismatch {money(number(line.rate) - number(line.poRate))}
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[9px] font-black uppercase text-emerald-500">
                            Match
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <input
                            className="input-field min-w-0 flex-1 uppercase"
                            value={line.batchNo}
                            onChange={event => updateLine(line.id, { batchNo: event.target.value.toUpperCase() })}
                            placeholder={line.item?.batchNumberEnabled === false ? 'Optional' : 'Batch required'}
                            required={line.item?.batchNumberEnabled !== false}
                          />
                          {line.item?.batchNumberEnabled !== false && (
                            <button
                              type="button"
                              className="btn-secondary shrink-0 !h-10 !px-3"
                              onClick={() => autoGenerateBatchForLine(line.id)}
                              title="Auto generate batch"
                            >
                              <Wand2 size={14} /> Auto
                            </button>
                          )}
                        </div>
                        {line.item?.batchNumberEnabled !== false && (
                          <p className="mt-1.5 text-[9px] font-black uppercase tracking-wider text-amber-400">Batch mandatory</p>
                        )}
                      </td>
                      <td className="px-4 py-3"><input type="date" className="input-field w-full" value={line.mfgDate} onChange={event => updateLine(line.id, { mfgDate: event.target.value })} /></td>
                      <td className="px-4 py-3"><input type="date" className="input-field w-full" value={line.expDate} onChange={event => updateLine(line.id, { expDate: event.target.value })} /></td>
                      <td className="px-4 py-3 font-black text-emerald-500">{money(total)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-white/10 dark:bg-black/20">
            <p className="max-w-3xl text-[11px] font-bold uppercase leading-5 tracking-wider text-slate-500">
              Receipt se loaded details locked hain. Invoice rate PO rate se match hona mandatory hai. Rate change ho to pehle PO amendment/approval karein.
            </p>
            <div className="text-right">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Bill Total</p>
              <p className="text-2xl font-black text-blue-500">{money(totalAmount)}</p>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-primary min-w-[180px]" onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save Bill'}</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
