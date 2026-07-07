import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, CheckSquare, ClipboardList, Edit3, Eye, PackageCheck, Plus, Printer, RotateCcw, ShoppingBag, Tag, Trash2, Truck, XCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import JsBarcode from 'jsbarcode'
import api from '../../services/api'
import { Badge, CalendarPicker, Empty, ExcelFilter, FormRow, Modal, PageHeader, RecordPagination, RecordSearchFilter, SearchableSelect, Spinner, useRecordPagination } from '../../components/ui'
import { socket } from '../../services/socket'

const STATUS_OPTIONS = ['OPEN', 'CONFIRMED', 'PARTIAL_SCHEDULED', 'SCHEDULED', 'IN_PRODUCTION', 'READY_TO_DISPATCH', 'PARTIAL_DISPATCHED', 'DISPATCHED', 'CLOSED', 'ON_HOLD']
const PRIORITY_OPTIONS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']
const CHANNEL_OPTIONS = ['DIRECT', 'DEALER', 'EXPORT', 'ONLINE']
const PACKING_OPTIONS = ['CARTON', 'BAG', 'PALLET', 'ROLL', 'LOOSE', 'CUSTOM']

const money = value => `Rs. ${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const qty = value => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 })
const dateText = value => value ? String(value).slice(0, 10) : '-'
const todayValue = () => new Date().toISOString().slice(0, 10)
const number = value => {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) ? parsed : 0
}
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))

const createBarcodeSvg = value => {
  const code = String(value || '').trim()
  if (!code || typeof document === 'undefined') return ''
  try {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    JsBarcode(svg, code, { format: 'CODE128', width: 1.45, height: 46, margin: 0, displayValue: false })
    return new XMLSerializer().serializeToString(svg)
  } catch {
    return ''
  }
}

const defaultCustomField = () => ({ label: '', value: '', type: 'TEXT' })
const defaultScheduleLine = () => ({ id: `SCH-${Date.now().toString(36).toUpperCase()}`, dispatchDate: todayValue(), quantity: '', dispatchedQty: 0, status: 'PLANNED', note: '' })
const defaultSplitLine = () => ({ id: `PK-${Date.now().toString(36).toUpperCase()}`, packQty: '', labels: '', note: '' })
const visibleCustomFields = fields => (Array.isArray(fields) ? fields : []).filter(field => field?.label || field?.value)
const orderQty = order => Math.max(0, number(order?.quantity))
const scheduleLines = meta => Array.isArray(meta?.schedule?.lines) ? meta.schedule.lines : []
const scheduledQty = meta => scheduleLines(meta).reduce((sum, line) => sum + number(line.quantity), 0)
const dispatchedQty = meta => scheduleLines(meta).reduce((sum, line) => sum + number(line.dispatchedQty), 0)
const activeScheduleLine = meta => scheduleLines(meta).find(line => line.id === meta?.schedule?.activeLineId) || scheduleLines(meta)[0] || null
const splitRows = (meta, section) => Array.isArray(meta?.[section]?.splitRows) ? meta[section].splitRows : []
const validSplitRows = (meta, section) => splitRows(meta, section).map((line, index) => ({
  id: line.id || `${section}-${index + 1}`,
  packQty: number(line.packQty),
  labels: Math.max(0, Math.floor(number(line.labels))),
  note: line.note || ''
})).filter(line => line.packQty > 0 && line.labels > 0)
const splitTotalQty = rows => rows.reduce((sum, line) => sum + number(line.packQty) * number(line.labels), 0)
const splitLabelCount = rows => rows.reduce((sum, line) => sum + Math.max(0, Math.floor(number(line.labels))), 0)
const activeScheduleQty = order => {
  const meta = order?.meta || parseMeta(order?.remarks)
  const line = activeScheduleLine(meta)
  return Math.max(0, number(line?.quantity) - number(line?.dispatchedQty))
}
const allowedWorkQty = order => activeScheduleQty(order) || orderQty(order)
const labelQty = order => {
  const meta = order?.meta || parseMeta(order?.remarks)
  const splitTotal = splitTotalQty(validSplitRows(meta, 'label'))
  return Math.min(allowedWorkQty(order), splitTotal || Math.max(1, number(meta.label.labelQty || meta.label.labelCopies || allowedWorkQty(order) || 1)))
}
const rawWorkTotal = (order, section) => {
  const meta = order?.meta || parseMeta(order?.remarks)
  const splitTotal = splitTotalQty(validSplitRows(meta, section))
  if (splitTotal) return splitTotal
  return section === 'label'
    ? Math.max(1, number(meta.label.labelQty || meta.label.labelCopies || allowedWorkQty(order) || 1))
    : Math.max(0, number(meta.packing.packingQty || allowedWorkQty(order)))
}
const packingQty = order => {
  const meta = order?.meta || parseMeta(order?.remarks)
  const splitTotal = splitTotalQty(validSplitRows(meta, 'packing'))
  return Math.min(allowedWorkQty(order), splitTotal || Math.max(0, number(meta.packing.packingQty || allowedWorkQty(order))))
}
const deriveSalesStatus = (order, meta, fallback = 'CONFIRMED') => {
  const total = orderQty(order)
  const planned = scheduledQty(meta)
  const done = dispatchedQty(meta)
  if (total > 0 && done >= total) return 'DISPATCHED'
  if (done > 0) return 'PARTIAL_DISPATCHED'
  if (total > 0 && planned >= total) return 'SCHEDULED'
  if (planned > 0) return 'PARTIAL_SCHEDULED'
  return fallback
}

const blankMeta = () => ({
  customerPoNo: '',
  schedule: { productionStartDate: '', dispatchDate: '', scheduleNote: '', activeLineId: '', lines: [] },
  packing: { packingType: 'CARTON', cartons: '', piecesPerCarton: '', packingQty: '', splitRows: [], netWeight: '', grossWeight: '', dimensions: '', packingRemark: '', customFields: [] },
  label: { labelQty: '', labelCopies: '1', labelSize: '120 x 90 mm', splitRows: [], labelRemark: '', customFields: [] },
  logistics: { shipTo: '', transporter: '', vehicleNo: '', ewayBillNo: '' },
  source: { soPkey: '', accountCode: '', productCode: '', productName: '', materialDepartment: '', status: '', productionDetail: '', salesUnit: '', customerPoDate: '', city: '', state: '', unitWeight: '', grossWeight: '', salesExecutiveName: '' },
  approvalNote: '',
  note: ''
})

const defaultOrderLine = () => ({
  id: `SOL-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
  productId: '',
  productItemId: '',
  productItemCode: '',
  productName: '',
  productDetail: '',
  salesUnit: '',
  productWeightKg: 0,
  grossWeight: '',
  quantity: 1,
  unitPrice: 0
})

const blankForm = () => ({
  customerId: '',
  customerName: '',
  customerCode: '',
  productId: '',
  productItemId: '',
  productItemCode: '',
  productName: '',
  productWeightKg: 0,
  totalWeightKg: 0,
  quantity: 1,
  unitPrice: 0,
  dueDate: '',
  status: 'OPEN',
  priority: 'MEDIUM',
  channel: 'DIRECT',
  assignedTo: '',
  orderLines: [defaultOrderLine()],
  meta: blankMeta()
})

const parseMeta = remarks => {
  if (!remarks) return blankMeta()
  try {
    const parsed = JSON.parse(remarks)
    if (parsed && typeof parsed === 'object' && parsed.__salesOrderMeta) {
      const base = blankMeta()
      const parsedLines = Array.isArray(parsed.schedule?.lines) ? parsed.schedule.lines : []
      return {
        ...base,
        ...parsed,
        schedule: { ...base.schedule, ...(parsed.schedule || {}), lines: parsedLines },
        packing: { ...base.packing, ...(parsed.packing || {}), splitRows: Array.isArray(parsed.packing?.splitRows) ? parsed.packing.splitRows : [], customFields: Array.isArray(parsed.packing?.customFields) ? parsed.packing.customFields : [] },
        label: { ...base.label, ...(parsed.label || {}), splitRows: Array.isArray(parsed.label?.splitRows) ? parsed.label.splitRows : [], customFields: Array.isArray(parsed.label?.customFields) ? parsed.label.customFields : [] },
        logistics: { ...base.logistics, ...(parsed.logistics || {}) },
        source: { ...base.source, ...(parsed.source || {}) }
      }
    }
  } catch {
    return { ...blankMeta(), note: remarks }
  }
  return { ...blankMeta(), note: remarks }
}

const encodeMeta = meta => JSON.stringify({ __salesOrderMeta: true, ...meta })

const normalizeScheduleMeta = (order, meta) => {
  const lines = scheduleLines(meta).map((line, index) => ({
    id: line.id || `SCH-${index + 1}-${Date.now().toString(36).toUpperCase()}`,
    dispatchDate: line.dispatchDate || '',
    quantity: number(line.quantity),
    dispatchedQty: Math.min(number(line.quantity), number(line.dispatchedQty)),
    status: line.status || 'PLANNED',
    note: line.note || ''
  })).filter(line => line.quantity > 0)
  const firstLine = lines[0]
  return {
    ...meta,
    schedule: {
      ...meta.schedule,
      lines,
      activeLineId: lines.some(line => line.id === meta.schedule?.activeLineId) ? meta.schedule.activeLineId : firstLine?.id || '',
      dispatchDate: firstLine?.dispatchDate || meta.schedule?.dispatchDate || ''
    }
  }
}

const patchMeta = (setForm, section, key, value) => {
  setForm(prev => ({
    ...prev,
    meta: section
      ? { ...prev.meta, [section]: { ...prev.meta[section], [key]: value } }
      : { ...prev.meta, [key]: value }
  }))
}

const orderPayload = (order, patch = {}, metaPatch = {}) => {
  const meta = { ...parseMeta(order.remarks), ...metaPatch }
  return {
    customerName: patch.customerName ?? order.customerName ?? '',
    customerId: patch.customerId ?? order.customerId ?? '',
    customerCode: patch.customerCode ?? order.customerCode ?? '',
    productName: patch.productName ?? order.productName ?? '',
    productItemId: patch.productItemId ?? patch.productId ?? order.productItemId ?? '',
    productItemCode: patch.productItemCode ?? order.productItemCode ?? '',
    productWeightKg: Number(patch.productWeightKg ?? order.productWeightKg ?? 0),
    totalWeightKg: Number(patch.totalWeightKg ?? ((patch.quantity ?? order.quantity ?? 0) * (patch.productWeightKg ?? order.productWeightKg ?? 0))),
    quantity: Number(patch.quantity ?? order.quantity ?? 0),
    unitPrice: Number(patch.unitPrice ?? order.unitPrice ?? 0),
    totalAmount: Number(patch.totalAmount ?? ((patch.quantity ?? order.quantity ?? 0) * (patch.unitPrice ?? order.unitPrice ?? 0))),
    dueDate: patch.dueDate ?? (dateText(order.dueDate) === '-' ? '' : dateText(order.dueDate)),
    status: patch.status ?? order.status ?? 'OPEN',
    priority: patch.priority ?? order.priority ?? 'MEDIUM',
    channel: patch.channel ?? order.channel ?? 'DIRECT',
    assignedTo: patch.assignedTo ?? order.assignedTo ?? '',
    remarks: encodeMeta(meta)
  }
}

const openPrint = (title, html, autoPrint = true) => {
  const win = window.open('', '_blank', 'width=980,height=720')
  if (!win) return toast.error('Print popup blocked hai. Browser popup allow karein.')
  win.document.write(`
    <html><head><title>${title}</title><style>
    @page{size:auto;margin:10mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;margin:24px;color:#111} h1{font-size:22px;margin:0 0 4px;text-transform:uppercase}
    h2{font-size:14px;margin:20px 0 8px;text-transform:uppercase}.muted{color:#666;font-size:11px;text-transform:uppercase}
    .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:16px}.box{border:1px solid #111;padding:10px;min-height:44px}
    table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #111;padding:8px;text-align:left;font-size:12px}
    th{background:#f1f5f9;text-transform:uppercase}.right{text-align:right}.label{break-inside:avoid;border:1.6px solid #111;display:inline-block;width:120mm;min-height:90mm;margin:4mm;padding:5mm;vertical-align:top}
    .label-brand{display:grid;grid-template-columns:18mm 1fr auto;align-items:center;gap:8px;border-bottom:1.5px solid #111;padding-bottom:6px}.label-logo{width:16mm;height:16mm;object-fit:contain}.company-name{font-size:17px;font-weight:900;text-transform:uppercase;line-height:1.05}.company-sub{font-size:8px;font-weight:800;text-transform:uppercase;color:#555;letter-spacing:.08em}.label-title{font-size:13px;font-weight:900;text-transform:uppercase;text-align:right}.label-small{font-size:9px;font-weight:800;text-transform:uppercase;color:#555}.label-product{font-size:16px;font-weight:900;line-height:1.15;margin:8px 0;text-transform:uppercase}.label-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 9px}.label-row{border-bottom:1px dotted #999;padding-bottom:4px;font-size:12px}.label-key{font-size:8px;text-transform:uppercase;color:#555;font-weight:900}.label-value{font-size:12px;font-weight:900;text-transform:uppercase;line-height:1.15}.label-value.big{font-size:18px}.label-footer{display:grid;grid-template-columns:1fr 42mm;gap:8px;align-items:end;margin-top:8px}.barcode{border-top:1px solid #111;padding-top:5px}.barcode svg{width:100%;height:42px;display:block}.barcode-text{font-family:monospace;font-size:9px;font-weight:900;letter-spacing:.08em;text-align:center}
    .toolbar{position:sticky;top:0;background:#fff;border-bottom:1px solid #ddd;padding:10px;margin:-24px -24px 18px;display:flex;justify-content:flex-end;gap:8px}
    .toolbar button{border:1px solid #111;background:#111;color:#fff;border-radius:6px;padding:8px 12px;font-weight:800;cursor:pointer}.print-page{break-inside:avoid}.page-break{break-before:page}
    @media print{.toolbar{display:none}body{margin:0}}
    </style></head><body><div class="toolbar"><button onclick="window.print()">Print</button></div>${html}${autoPrint ? '<script>window.onload=()=>setTimeout(()=>window.print(),250)</script>' : ''}</body></html>
  `)
  win.document.close()
}

const getOrderMeta = order => order?.meta || parseMeta(order?.remarks)

const hasTodaySchedule = order => {
  const today = todayValue()
  return scheduleLines(getOrderMeta(order)).some(line => line.dispatchDate === today)
}

const nextScheduleLine = meta => scheduleLines(meta).find(line => number(line.quantity) > number(line.dispatchedQty)) || activeScheduleLine(meta)

const orderBucket = (order, bucket) => {
  if (bucket === 'ALL') return true
  if (bucket === 'PENDING') return !['DISPATCHED', 'CLOSED'].includes(order.status)
  if (bucket === 'CLOSED') return ['DISPATCHED', 'CLOSED'].includes(order.status)
  if (bucket === 'TODAY') return hasTodaySchedule(order)
  return true
}

const salesOrderGroupKey = order => {
  const meta = getOrderMeta(order)
  const source = meta.source || {}
  return [
    order.customerCode || source.accountCode || order.customerName || 'CUSTOMER',
    meta.customerPoNo || source.customerPoNo || 'NO-PO',
    source.customerPoDate || 'NO-PO-DATE',
    dateText(order.orderDate)
  ].map(value => String(value || '').trim().toUpperCase()).join('|')
}

const buildSalesOrderGroups = orders => {
  const map = new Map()
  orders.forEach(order => {
    const key = salesOrderGroupKey(order)
    const meta = getOrderMeta(order)
    const source = meta.source || {}
    if (!map.has(key)) {
      map.set(key, {
        id: `group-${key}`,
        isGroup: true,
        orders: [],
        primary: order,
        customerName: order.customerName,
        customerCode: order.customerCode || source.accountCode || '',
        customerPoNo: meta.customerPoNo || '',
        customerPoDate: source.customerPoDate || '',
        orderDate: order.orderDate,
        status: order.status
      })
    }
    const group = map.get(key)
    group.orders.push(order)
    group.quantity = (group.quantity || 0) + number(order.quantity)
    group.totalAmount = (group.totalAmount || 0) + number(order.totalAmount)
    group.totalWeightKg = (group.totalWeightKg || 0) + number(order.totalWeightKg)
    group.scheduledQty = (group.scheduledQty || 0) + scheduledQty(meta)
    group.dispatchedQty = (group.dispatchedQty || 0) + dispatchedQty(meta)
    if (!['OPEN', 'CONFIRMED'].includes(order.status)) group.status = order.status
  })
  return Array.from(map.values()).map(group => ({
    ...group,
    productName: `${group.orders.length} item line${group.orders.length > 1 ? 's' : ''}`,
    orderNo: group.orders.map(order => order.orderNo).filter(Boolean).join(', '),
    lineCount: group.orders.length
  }))
}

const buildBulkOrderPrint = (title, orders = []) => {
  const totalQty = orders.reduce((sum, order) => sum + orderQty(order), 0)
  const totalScheduled = orders.reduce((sum, order) => sum + scheduledQty(getOrderMeta(order)), 0)
  const totalDispatched = orders.reduce((sum, order) => sum + dispatchedQty(getOrderMeta(order)), 0)
  const rows = orders.map(order => {
    const meta = getOrderMeta(order)
    const nextLine = scheduleLines(meta).find(line => number(line.quantity) > number(line.dispatchedQty)) || activeScheduleLine(meta)
    return `<tr><td>${escapeHtml(order.orderNo || '-')}</td><td>${escapeHtml(order.customerName || '-')}</td><td>${escapeHtml(order.productName || '-')}</td><td class="right">${qty(order.quantity)}</td><td class="right">${qty(scheduledQty(meta))}</td><td class="right">${qty(dispatchedQty(meta))}</td><td>${escapeHtml(nextLine?.dispatchDate || '-')}</td><td>${escapeHtml(String(order.status || '').replace(/_/g, ' '))}</td></tr>`
  }).join('')
  return `<h1>${escapeHtml(title)}</h1><div class="muted">Generated ${escapeHtml(new Date().toLocaleString())} | Orders ${orders.length}</div><div class="grid"><div class="box"><b>Orders</b><br/>${orders.length}</div><div class="box"><b>Total Qty</b><br/>${qty(totalQty)}</div><div class="box"><b>Scheduled</b><br/>${qty(totalScheduled)}</div><div class="box"><b>Dispatched</b><br/>${qty(totalDispatched)}</div></div><table><thead><tr><th>Order</th><th>Customer</th><th>Product</th><th class="right">Qty</th><th class="right">Scheduled</th><th class="right">Dispatched</th><th>Next Dispatch</th><th>Status</th></tr></thead><tbody>${rows || '<tr><td colspan="8">No records</td></tr>'}</tbody></table>`
}

const buildOrderPrint = order => {
  const meta = getOrderMeta(order)
  const scheduleRows = scheduleLines(meta).map((line, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(line.dispatchDate || '-')}</td><td class="right">${qty(line.quantity)}</td><td class="right">${qty(line.dispatchedQty)}</td><td>${escapeHtml(line.status || 'PLANNED')}</td><td>${escapeHtml(line.note || '-')}</td></tr>`).join('')
  return `
    <h1>Sales Order</h1><div class="muted">${order.orderNo || '-'} | ${dateText(order.orderDate)}</div>
    <div class="grid"><div class="box"><b>Customer</b><br/>${order.customerName || '-'}<br/>${order.customerCode || ''}</div><div class="box"><b>Customer PO</b><br/>${meta.customerPoNo || '-'}</div><div class="box"><b>Due / Dispatch</b><br/>${dateText(order.dueDate)} / ${meta.schedule.dispatchDate || '-'}</div><div class="box"><b>Status</b><br/>${String(order.status || '').replace(/_/g, ' ')}</div></div>
    <h2>Order Line</h2><table><thead><tr><th>Product</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Amount</th></tr></thead><tbody><tr><td>${order.productName || '-'}</td><td class="right">${qty(order.quantity)}</td><td class="right">${money(order.unitPrice)}</td><td class="right">${money(order.totalAmount)}</td></tr></tbody></table>
    <h2>Schedule</h2><div class="box">Production Start: ${meta.schedule.productionStartDate || '-'}<br/>Scheduled: ${qty(scheduledQty(meta))} | Dispatched: ${qty(dispatchedQty(meta))} | Balance: ${qty(Math.max(0, orderQty(order) - dispatchedQty(meta)))}<br/>${meta.schedule.scheduleNote || ''}</div>
    <table><thead><tr><th>#</th><th>Dispatch Date</th><th class="right">Planned Qty</th><th class="right">Dispatched Qty</th><th>Status</th><th>Note</th></tr></thead><tbody>${scheduleRows || '<tr><td colspan="6">No schedule lines</td></tr>'}</tbody></table>
  `
}

const buildPackingPrint = order => {
  const meta = getOrderMeta(order)
  const line = activeScheduleLine(meta)
  const allowedQty = orderQty(order)
  const packedQty = packingQty(order)
  const splits = validSplitRows(meta, 'packing')
  let fallbackBalance = packedQty
  const fallbackCartons = Math.max(1, number(meta.packing.cartons || 1))
  const fallbackPerPack = number(meta.packing.piecesPerCarton || Math.ceil(packedQty / fallbackCartons) || packedQty)
  const packageRows = splits.length
    ? splits.flatMap(split => Array.from({ length: split.labels }).map((_, index) => ({ qty: split.packQty, note: split.note, group: index + 1, total: split.labels })))
    : Array.from({ length: fallbackCartons }).map(() => {
      const lineQty = Math.max(0, Math.min(fallbackPerPack || fallbackBalance, fallbackBalance))
      fallbackBalance -= lineQty
      return { qty: lineQty, note: '', group: 1, total: fallbackCartons }
    })
  const rows = packageRows.map((pkg, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(meta.packing.packingType)}</td><td class="right">${qty(pkg.qty)}</td><td>${escapeHtml(meta.packing.dimensions || '-')}</td><td class="right">${escapeHtml(meta.packing.netWeight || '-')}</td><td class="right">${escapeHtml(meta.packing.grossWeight || '-')}</td><td>${escapeHtml(pkg.note || '-')}</td></tr>`).join('')
  const extraRows = visibleCustomFields(meta.packing.customFields).map(field => `<tr><th>${escapeHtml(field.label)}</th><td colspan="6">${escapeHtml(field.value)}</td></tr>`).join('')
  return `<h1>Packing List</h1><div class="muted">${escapeHtml(order.orderNo || '-')} | ${escapeHtml(order.customerName || '-')}</div><div class="grid"><div class="box"><b>Ship To</b><br/>${escapeHtml(meta.logistics.shipTo || order.customerName || '-')}</div><div class="box"><b>Transport</b><br/>${escapeHtml(meta.logistics.transporter || '-')}<br/>Vehicle: ${escapeHtml(meta.logistics.vehicleNo || '-')}</div><div class="box"><b>Sales Order Qty</b><br/>${qty(allowedQty)}<br/>Schedule: ${escapeHtml(line?.dispatchDate || '-')}</div><div class="box"><b>Packing Qty</b><br/>${qty(packedQty)}<br/>Packages: ${packageRows.length}</div></div><table><thead><tr><th>Pkg No</th><th>Type</th><th class="right">Qty</th><th>Dimensions</th><th class="right">Net Wt</th><th class="right">Gross Wt</th><th>Note</th></tr></thead><tbody>${rows}</tbody></table>${extraRows ? `<h2>Extra Fields</h2><table><tbody>${extraRows}</tbody></table>` : ''}<h2>Packing Remark</h2><div class="box">${escapeHtml(meta.packing.packingRemark || '-')}</div>`
}

const buildPackingGroupPrint = (group, pageBreak = false) => {
  const orders = group.orders || []
  const primary = group.primary || orders[0] || {}
  const primaryMeta = getOrderMeta(primary)
  const lineRows = orders.map((order, index) => {
    const meta = getOrderMeta(order)
    const source = meta.source || {}
    const packed = packingQty(order)
    const splits = validSplitRows(meta, 'packing')
    const packageCount = splits.length
      ? splitLabelCount(splits)
      : Math.max(1, number(meta.packing.cartons || 1))
    return `<tr><td>${index + 1}</td><td>${escapeHtml(source.productCode || order.productItemCode || '-')}</td><td>${escapeHtml(order.productName || '-')}<div class="muted">${escapeHtml(source.productionDetail || '')}</div></td><td class="right">${qty(order.quantity)}</td><td class="right">${qty(packed)}</td><td class="right">${packageCount}</td><td>${escapeHtml(meta.packing.packingType || primaryMeta.packing?.packingType || '-')}</td><td>${escapeHtml(source.salesUnit || 'PCS')}</td></tr>`
  }).join('')
  const totalQty = orders.reduce((sum, order) => sum + orderQty(order), 0)
  const totalPacked = orders.reduce((sum, order) => sum + packingQty(order), 0)
  const totalPackages = orders.reduce((sum, order) => {
    const meta = getOrderMeta(order)
    const splits = validSplitRows(meta, 'packing')
    return sum + (splits.length ? splitLabelCount(splits) : Math.max(1, number(meta.packing.cartons || 1)))
  }, 0)
  const transport = orders.map(order => getOrderMeta(order).logistics || {}).find(logistics => logistics.transporter || logistics.vehicleNo) || primaryMeta.logistics || {}
  return `<section class="print-page ${pageBreak ? 'page-break' : ''}"><h1>Packing List</h1><div class="muted">${escapeHtml(group.customerPoNo || primaryMeta.customerPoNo || primary.orderNo || '-')} | ${escapeHtml(primary.customerName || group.customerName || '-')}</div><div class="grid"><div class="box"><b>Customer / Ship To</b><br/>${escapeHtml(transport.shipTo || primary.customerName || group.customerName || '-')}<br/>${escapeHtml(primary.customerCode || group.customerCode || '')}</div><div class="box"><b>PO Detail</b><br/>PO No: ${escapeHtml(group.customerPoNo || primaryMeta.customerPoNo || '-')}<br/>PO Date: ${escapeHtml(group.customerPoDate || primaryMeta.source?.customerPoDate || '-')}</div><div class="box"><b>Transport</b><br/>${escapeHtml(transport.transporter || '-')}<br/>Vehicle: ${escapeHtml(transport.vehicleNo || '-')}</div><div class="box"><b>Packing Summary</b><br/>Items: ${orders.length}<br/>Qty: ${qty(totalPacked)} / ${qty(totalQty)}<br/>Packages: ${totalPackages}</div></div><table><thead><tr><th>#</th><th>Item Code</th><th>Item / Description</th><th class="right">SO Qty</th><th class="right">Pack Qty</th><th class="right">Pkgs</th><th>Packing</th><th>Unit</th></tr></thead><tbody>${lineRows || '<tr><td colspan="8">No item lines</td></tr>'}</tbody></table><h2>Remark</h2><div class="box">${escapeHtml(primaryMeta.packing?.packingRemark || '-')}</div></section>`
}

const buildPackingGroupsPrint = (title, groups = []) => (
  `<h1>${escapeHtml(title)}</h1><div class="muted">Generated ${escapeHtml(new Date().toLocaleString())} | Parties ${groups.length}</div>` +
  groups.map((group, index) => buildPackingGroupPrint(group, index > 0)).join('')
)

const buildLabelPrint = order => {
  const meta = getOrderMeta(order)
  const line = activeScheduleLine(meta)
  const source = meta.source || {}
  const splits = validSplitRows(meta, 'label')
  const copies = labelQty(order)
  const labelRows = splits.length
    ? splits.flatMap(split => Array.from({ length: split.labels }).map((_, index) => ({ qty: split.packQty, note: split.note, group: index + 1, total: split.labels })))
    : Array.from({ length: copies }).map(() => ({ qty: 1, note: '', group: 1, total: copies }))
  const customFields = visibleCustomFields(meta.label.customFields)
  const barcodeField = customFields.find(field => field.type === 'BARCODE' && field.value)
  const barcodeValue = barcodeField?.value || [order.orderNo, source.productCode || order.productItemCode].filter(Boolean).join('-')
  const barcode = createBarcodeSvg(barcodeValue)
  const description = source.productionDetail || meta.note || order.productName || '-'
  const unit = source.salesUnit || 'PCS'
  const poDate = source.customerPoDate || '-'
  const labels = labelRows.map((labelLine, index) => {
    const rows = customFields.filter(field => field !== barcodeField).map(field => {
      const value = field.type === 'DATE' ? dateText(field.value) : field.value
      return `<div class="label-row"><div class="label-key">${escapeHtml(field.label)}</div><div class="label-value ${field.type === 'BIG_TEXT' ? 'big' : ''}">${escapeHtml(value)}</div></div>`
    }).join('')
    return `<div class="label"><div class="label-brand"><img class="label-logo" src="/nucork-logo.jpeg" alt="Logo"/><div><div class="company-name">Nu-Cork Products Pvt. Ltd.</div><div class="company-sub">Dispatch Label | Quality Checked Packing</div></div><div><div class="label-title">${escapeHtml(order.orderNo || '-')}</div><div class="label-small">Label ${index + 1} of ${labelRows.length}</div><div class="label-small">${escapeHtml(line?.dispatchDate || meta.schedule.dispatchDate || dateText(order.dueDate))}</div></div></div><div class="label-product">${escapeHtml(order.productName || '-')}</div><div class="label-grid"><div class="label-row"><div class="label-key">Customer</div><div class="label-value">${escapeHtml(order.customerName || '-')}</div></div><div class="label-row"><div class="label-key">PO No</div><div class="label-value">${escapeHtml(meta.customerPoNo || '-')}</div></div><div class="label-row"><div class="label-key">PO Date</div><div class="label-value">${escapeHtml(poDate)}</div></div><div class="label-row"><div class="label-key">Pack Qty / Unit</div><div class="label-value big">${qty(labelLine.qty)} ${escapeHtml(unit)}</div></div><div class="label-row"><div class="label-key">Product Code</div><div class="label-value">${escapeHtml(source.productCode || order.productItemCode || '-')}</div></div><div class="label-row"><div class="label-key">Packing Type</div><div class="label-value">${escapeHtml(meta.packing.packingType || '-')}</div></div></div><div class="label-row" style="margin-top:7px"><div class="label-key">Description</div><div class="label-value">${escapeHtml(description)}</div></div>${labelLine.note ? `<div class="label-row" style="margin-top:6px"><div class="label-key">Pack Note</div><div class="label-value">${escapeHtml(labelLine.note)}</div></div>` : ''}${rows ? `<div class="label-grid" style="margin-top:7px">${rows}</div>` : ''}<div class="label-footer"><div>${meta.label.labelRemark ? `<div class="label-small">${escapeHtml(meta.label.labelRemark)}</div>` : '<div class="label-small">System generated dispatch label</div>'}</div><div class="barcode">${barcode || `<div class="barcode-text">${escapeHtml(barcodeValue)}</div>`}<div class="barcode-text">${escapeHtml(barcodeValue)}</div></div></div></div>`
  }).join('')
  return `<h1>Dispatch Labels</h1><div class="muted">${escapeHtml(meta.label.labelSize || '')} | Labels ${labelRows.length} | Label Qty ${qty(copies)} / SO Qty ${qty(order.quantity)}</div>${labels}`
}

const pages = {
  register: { title: 'Sales Order Register', subtitle: 'Customer sales orders ki basic entry aur order book detail.', icon: ShoppingBag, status: null, action: 'Add Sales Order' },
  approval: { title: 'Sales Order Approval', subtitle: 'Open sales orders ko approve, hold, ya reject karein.', icon: CheckSquare, status: ['OPEN'] },
  scheduling: { title: 'Order Scheduling', subtitle: 'Approved sales order ki production start, due date, aur partial dispatch plan set karein.', icon: CalendarDays, status: ['CONFIRMED', 'PARTIAL_SCHEDULED', 'SCHEDULED', 'IN_PRODUCTION', 'READY_TO_DISPATCH', 'PARTIAL_DISPATCHED'] },
  print: { title: 'Order Print Center', subtitle: 'Sales order level print yahin se niklega.', icon: Printer, status: null },
  packing: { title: 'Packing List', subtitle: 'Schedule-wise packing detail create karke packing list print karein.', icon: PackageCheck, status: ['SCHEDULED', 'IN_PRODUCTION', 'READY_TO_DISPATCH', 'PARTIAL_DISPATCHED', 'DISPATCHED'] },
  labels: { title: 'Dispatch Labels', subtitle: 'Schedule-wise labels ki copy, size aur label print manage karein.', icon: Tag, status: ['SCHEDULED', 'READY_TO_DISPATCH', 'PARTIAL_DISPATCHED', 'DISPATCHED'] },
  dispatch: { title: 'Dispatch Desk', subtitle: 'Schedule-wise dispatch, vehicle, e-way bill aur balance manage karein.', icon: Truck, status: ['SCHEDULED', 'READY_TO_DISPATCH', 'PARTIAL_DISPATCHED', 'DISPATCHED'] },
  tracking: { title: 'Sales Tracking', subtitle: 'Order status, schedule, packing aur dispatch trail ek jagah dekhein.', icon: ClipboardList, status: null }
}

export default function SalesWorkflow({ mode = 'register' }) {
  const page = pages[mode] || pages.register
  const Icon = page.icon
  const [orders, setOrders] = useState([])
  const [saleItems, setSaleItems] = useState([])
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [quickFilter, setQuickFilter] = useState('ALL')
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [modal, setModal] = useState(null)
  const [modalTab, setModalTab] = useState('details')
  const [detailOrder, setDetailOrder] = useState(null)
  const [form, setForm] = useState(blankForm())

  const loadOrders = async () => {
    setLoading(true)
    try {
      const res = await api.get('/sales-orders')
      setOrders(res.data.data || [])
    } catch {
      toast.error('Sales order records load nahi ho paaye')
    } finally {
      setLoading(false)
    }
  }

  const loadSaleItems = async () => {
    try {
      const res = await api.get('/items', { params: { type: 'FINISHED' } })
      setSaleItems(res.data.data || [])
    } catch {
      setSaleItems([])
    }
  }

  const loadCustomers = async () => {
    try {
      const res = await api.get('/customers')
      setCustomers(res.data.data || [])
    } catch {
      setCustomers([])
    }
  }

  useEffect(() => {
    loadOrders()
    loadSaleItems()
    loadCustomers()
    socket.on('sales:updated', loadOrders)
    return () => socket.off('sales:updated', loadOrders)
  }, [])

  const filteredOrders = useMemo(() => orders.filter(order => {
    const allowedByPage = !page.status || page.status.includes(order.status)
    const matchesStatus = statusFilter === 'ALL' || order.status === statusFilter
    const matchesQuick = orderBucket(order, quickFilter)
    const matchesExcel = recordFilterIds === null || recordFilterIds.includes(order.id)
    return allowedByPage && matchesStatus && matchesQuick && matchesExcel
  }), [orders, page.status, quickFilter, recordFilterIds, statusFilter])

  const groupedModes = ['packing']
  const visibleRecords = useMemo(() => (
    groupedModes.includes(mode) ? buildSalesOrderGroups(filteredOrders) : filteredOrders
  ), [filteredOrders, mode])

  const pagination = useRecordPagination(visibleRecords, {
    resetKey: JSON.stringify({ mode, quickFilter, statusFilter, recordFilterIds }),
    pageSize: 200
  })

  const pageOrders = useMemo(() => orders.filter(order => !page.status || page.status.includes(order.status)), [orders, page.status])
  const summaryCards = useMemo(() => ([
    { key: 'ALL', label: 'All Orders', value: pageOrders.length, tone: 'blue', title: 'All Sales Orders' },
    { key: 'PENDING', label: 'Pending', value: pageOrders.filter(order => orderBucket(order, 'PENDING')).length, tone: 'amber', title: 'Pending Sales Orders' },
    { key: 'TODAY', label: 'Today Scheduled', value: pageOrders.filter(order => orderBucket(order, 'TODAY')).length, tone: 'cyan', title: 'Today Scheduled Sales Orders' },
    { key: 'CLOSED', label: 'Closed', value: pageOrders.filter(order => orderBucket(order, 'CLOSED')).length, tone: 'emerald', title: 'Closed Sales Orders' }
  ]), [pageOrders])

  const printBucket = (card) => {
    const bucketOrders = pageOrders.filter(order => orderBucket(order, card.key))
    if (mode === 'packing') {
      const groups = buildSalesOrderGroups(bucketOrders)
      return openPrint(card.title, buildPackingGroupsPrint(card.title, groups), false)
    }
    openPrint(card.title, buildBulkOrderPrint(card.title, bucketOrders), false)
  }

  const openBasic = (order, tab = 'details') => {
    setModal('basic')
    setModalTab(tab)
    setForm(order ? { ...blankForm(), ...order, productId: order.productItemId || '', dueDate: dateText(order.dueDate) === '-' ? '' : dateText(order.dueDate), meta: parseMeta(order.remarks) } : blankForm())
  }

  const openWork = (kind, order) => {
    if (kind === 'schedule') return openBasic(order, 'schedule')
    setModal(kind)
    setModalTab('details')
    setForm({ ...blankForm(), ...order, dueDate: dateText(order.dueDate) === '-' ? '' : dateText(order.dueDate), meta: parseMeta(order.remarks) })
  }

  const updateOrderLine = (index, patch) => {
    setForm(prev => ({
      ...prev,
      orderLines: (prev.orderLines || []).map((line, lineIndex) => (
        lineIndex === index
          ? {
              ...line,
              ...patch,
              totalWeightKg: Number(patch.quantity ?? line.quantity ?? 0) * Number(patch.productWeightKg ?? line.productWeightKg ?? 0)
            }
          : line
      ))
    }))
  }

  const addOrderLine = () => {
    setForm(prev => ({ ...prev, orderLines: [...(prev.orderLines || []), defaultOrderLine()] }))
  }

  const removeOrderLine = index => {
    setForm(prev => {
      const nextLines = (prev.orderLines || []).filter((_, lineIndex) => lineIndex !== index)
      return { ...prev, orderLines: nextLines.length ? nextLines : [defaultOrderLine()] }
    })
  }

  const buildBasicPayload = (line = form) => {
    const lineQty = Number(line.quantity || 0)
    const lineWeight = Number(line.productWeightKg || 0)
    const lineMeta = {
      ...form.meta,
      source: {
        ...(form.meta.source || {}),
        productCode: line.productItemCode || form.meta.source?.productCode || '',
        productName: line.productName || '',
        productionDetail: line.productDetail ?? form.meta.source?.productionDetail,
        salesUnit: line.salesUnit ?? form.meta.source?.salesUnit,
        unitWeight: line.productWeightKg || form.meta.source?.unitWeight || 0,
        grossWeight: line.grossWeight || (lineQty * lineWeight)
      }
    }
    return {
      customerId: form.customerId || '',
      customerName: form.customerName,
      customerCode: form.customerCode,
      productName: line.productName,
      productId: line.productId || line.productItemId || '',
      productItemId: line.productItemId || line.productId || '',
      productItemCode: line.productItemCode || '',
      productWeightKg: lineWeight,
      totalWeightKg: lineQty * lineWeight,
      quantity: lineQty,
      unitPrice: Number(line.unitPrice || 0),
      totalAmount: lineQty * Number(line.unitPrice || 0),
      orderDate: form.orderDate || todayValue(),
      dueDate: form.dueDate,
      status: form.status,
      priority: form.priority,
      channel: form.channel,
      assignedTo: form.assignedTo,
      customerPoNo: form.meta.customerPoNo,
      cpoDate: form.meta.source?.customerPoDate,
      prodCode: line.productItemCode || '',
      prodName: line.productName,
      productDetail: line.productDetail,
      materialDepartment: form.meta.source?.materialDepartment,
      salesUnit: line.salesUnit,
      unitWeight: line.productWeightKg,
      grossWeight: line.grossWeight || (lineQty * lineWeight),
      acCity: form.meta.source?.city,
      acState: form.meta.source?.state,
      salesExecutiveName: form.meta.source?.salesExecutiveName || form.assignedTo,
      remarks: encodeMeta(lineMeta)
    }
  }

  const saveBasic = async () => {
    try {
      if (form.id) {
        await api.put(`/sales-orders/${form.id}`, buildBasicPayload(form))
        toast.success('Sales order saved')
      } else {
        const lines = (form.orderLines || []).filter(line => String(line.productName || '').trim() && Number(line.quantity || 0) > 0)
        if (!form.customerName?.trim()) return toast.error('Customer name required hai')
        if (!lines.length) return toast.error('Kam se kam ek item line add karein')
        await Promise.all(lines.map(line => api.post('/sales-orders', buildBasicPayload(line))))
        toast.success(`${lines.length} item lines sales order me saved`)
      }
      setModal(null)
      loadOrders()
      loadSaleItems()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Sales order save nahi ho paaya')
    }
  }

  const saveCurrent = async (patch = {}, metaPatch = form.meta) => {
    try {
      await api.put(`/sales-orders/${form.id}`, orderPayload(form, patch, metaPatch))
      toast.success('Sales order updated')
      setModal(null)
      loadOrders()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Update failed')
    }
  }

  const quickStatus = async (order, status, note = '') => {
    try {
      await api.put(`/sales-orders/${order.id}`, orderPayload(order, { status }, { ...parseMeta(order.remarks), approvalNote: note }))
      toast.success(`Order ${status.replace(/_/g, ' ').toLowerCase()}`)
      loadOrders()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Status update failed')
    }
  }

  const deleteOrder = async order => {
    if (!window.confirm(`${order.orderNo || 'Sales order'} delete karna hai?`)) return
    try {
      await api.delete(`/sales-orders/${order.id}`)
      toast.success('Sales order deleted')
      loadOrders()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Delete failed')
    }
  }

  const deleteOrderGroup = async group => {
    const lines = group.orders || []
    if (!lines.length) return
    if (!window.confirm(`${group.customerPoNo || group.orderNo || 'Sales order'} ki ${lines.length} item lines delete karni hain?`)) return
    const tid = toast.loading('Sales order group delete ho raha hai...')
    try {
      await Promise.all(lines.map(line => api.delete(`/sales-orders/${line.id}`)))
      toast.success(`${lines.length} sales order lines deleted`, { id: tid })
      loadOrders()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Group delete failed', { id: tid })
      loadOrders()
    }
  }

  const actions = order => {
    if (order.isGroup) {
      const groupPrintTitle = mode === 'packing' ? `Packing List ${order.customerPoNo || order.primary?.orderNo || ''}` : `Sales Order ${order.customerPoNo || order.primary?.orderNo || ''}`
      const groupPrintHtml = mode === 'packing'
        ? buildPackingGroupPrint(order)
        : buildBulkOrderPrint(`Sales Order ${order.customerPoNo || ''}`, order.orders || [])
      return (
        <>
          <button className="btn-secondary !h-9 !w-9 !p-0" title="Open Sales Order" onClick={() => setDetailOrder(order)}><Eye size={14} /></button>
          <button className="btn-secondary !h-9 !w-9 !p-0" title="Print / Preview" onClick={() => openPrint(groupPrintTitle, groupPrintHtml, false)}><Printer size={14} /></button>
          <button className="btn-danger-icon" title="Delete Sales Order" onClick={() => deleteOrderGroup(order)}><Trash2 size={14} /></button>
        </>
      )
    }
    const editKind = mode === 'packing' ? 'packing' : mode === 'labels' ? 'label' : mode === 'dispatch' ? 'dispatch' : 'basic'
    const printOrder = (kind, autoPrint = true) => {
      const section = kind === 'labels' ? 'label' : kind === 'packing' ? 'packing' : null
      if (section && rawWorkTotal(order, section) > allowedWorkQty(order)) {
        return toast.error(`${kind === 'labels' ? 'Label' : 'Packing'} split active schedule balance ${qty(allowedWorkQty(order))} se zyada hai. Pehle edit karke split sahi karein.`)
      }
      return openPrint(`${autoPrint ? 'Print' : 'Preview'} ${order.orderNo}`, kind === 'packing' ? buildPackingPrint(order) : kind === 'labels' ? buildLabelPrint(order) : buildOrderPrint(order), autoPrint)
    }
    const commonActions = (
      <>
        <button className="btn-secondary !h-9 !w-9 !p-0" title="Edit" onClick={() => editKind === 'basic' ? openBasic(order, mode === 'scheduling' ? 'schedule' : 'details') : openWork(editKind, order)}><Edit3 size={14} /></button>
        <button className="btn-secondary !h-9 !w-9 !p-0" title="Imported Detail" onClick={() => setDetailOrder(order)}><ClipboardList size={14} /></button>
        <button className="btn-secondary !h-9 !w-9 !p-0" title="Print / Preview" onClick={() => printOrder(mode, false)}><Printer size={14} /></button>
        <button className="btn-danger-icon" title="Delete" onClick={() => deleteOrder(order)}><Trash2 size={14} /></button>
      </>
    )
    if (mode === 'approval') return (
      <>
        <button className="btn-secondary !h-9 !w-9 !p-0" title="Approve" onClick={() => quickStatus(order, 'CONFIRMED', 'Approved')}><CheckSquare size={14} /></button>
        <button className="btn-danger-icon" title="Hold / Reject" onClick={() => quickStatus(order, 'ON_HOLD', 'Rejected or on hold')}><XCircle size={14} /></button>
        {commonActions}
      </>
    )
    if (['scheduling', 'packing', 'labels', 'dispatch'].includes(mode)) return commonActions
    if (mode === 'print') return (
      <>
        <button className="btn-secondary !h-9 !w-9 !p-0" title="Sales Order Preview" onClick={() => openPrint(`Sales Order ${order.orderNo}`, buildOrderPrint(order), false)}><Eye size={14} /></button>
        <button className="btn-secondary !h-9 !w-9 !p-0" title="Sales Order Print" onClick={() => openPrint(`Sales Order ${order.orderNo}`, buildOrderPrint(order))}><Printer size={14} /></button>
        <button className="btn-secondary !h-9 !w-9 !p-0" title="Packing List" onClick={() => printOrder('packing')}><PackageCheck size={14} /></button>
        <button className="btn-secondary !h-9 !w-9 !p-0" title="Dispatch Labels" onClick={() => printOrder('labels')}><Tag size={14} /></button>
        <button className="btn-danger-icon" title="Delete" onClick={() => deleteOrder(order)}><Trash2 size={14} /></button>
      </>
    )
    return commonActions
  }

  return (
    <div className="record-page-shell">
      <PageHeader
        title={page.title}
        subtitle={page.subtitle}
        icon={<Icon size={24} className="text-blue-600" />}
        actions={mode === 'register' ? <button className="btn-primary" onClick={() => openBasic(null)}><Plus size={15} /> Add Sales Order</button> : null}
      />

      <div className="grid gap-3 md:grid-cols-4">
        {summaryCards.map(card => (
          <div
            key={card.key}
            role="button"
            tabIndex={0}
            className={`rounded-xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lg ${quickFilter === card.key ? 'border-blue-500 bg-blue-500/10' : 'border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900/70'}`}
            onClick={() => setQuickFilter(card.key)}
            onKeyDown={event => { if (event.key === 'Enter') setQuickFilter(card.key) }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{card.label}</p>
                <p className={`mt-2 text-2xl font-black ${card.tone === 'amber' ? 'text-amber-500' : card.tone === 'cyan' ? 'text-cyan-500' : card.tone === 'emerald' ? 'text-emerald-500' : 'text-blue-600'}`}>{card.value}</p>
              </div>
              <button
                type="button"
                title="Print Preview"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                onClick={event => { event.stopPropagation(); printBucket(card) }}
              >
                <Eye size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="record-filter-card card grid gap-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_280px_44px] md:items-end">
        <RecordSearchFilter
          label="Sales Order Search"
          records={orders}
          getLabel={order => `${order.orderNo || ''} - ${order.customerName || ''} - ${order.productName || ''} - ${order.status || ''}`}
          value={recordFilterIds}
          onChange={setRecordFilterIds}
          placeholder="All Sales Orders"
          compact
        />
        <ExcelFilter
          label="Status"
          options={STATUS_OPTIONS.map(status => ({ label: status.replace(/_/g, ' '), value: status }))}
          value={statusFilter === 'ALL' ? '' : statusFilter}
          onChange={value => setStatusFilter(value || 'ALL')}
          placeholder="All Status"
          multiple={false}
        />
        <button className="btn-secondary !h-9 !w-11 !p-0" onClick={() => { setRecordFilterIds(null); setStatusFilter('ALL'); setQuickFilter('ALL') }}><RotateCcw size={15} /></button>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card table-container">
          <table className="w-full min-w-[1180px] text-left">
            <thead className="table-head">
              <tr>{['PO / SO Detail', 'Customer', 'Item', 'Schedule', 'Packing / Dispatch', 'Value', 'Status', 'Actions'].map(header => <th key={header} className="table-th">{header}</th>)}</tr>
            </thead>
            <tbody>
              {visibleRecords.length === 0 ? (
                <tr><td colSpan={8}><Empty message="Sales order records nahi mile" /></td></tr>
              ) : pagination.pageRecords.map(order => {
                const meta = order.isGroup ? getOrderMeta(order.primary) : parseMeta(order.remarks)
                const source = meta.source || {}
                const nextLine = order.isGroup ? null : nextScheduleLine(meta)
                return (
                  <tr key={order.id} data-record-id={order.id} className="border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50">
                    <td className="table-td">
                      <p className="font-mono text-xs font-black text-blue-600">{order.isGroup ? (order.customerPoNo || order.orderNo || '-') : (meta.customerPoNo || '-')}</p>
                      <p className="mt-1 text-[10px] font-bold uppercase text-slate-400">PO {order.isGroup ? (order.customerPoDate || '-') : (source.customerPoDate || '-')} | SO {order.isGroup ? dateText(order.orderDate) : `${order.orderNo || '-'} / ${dateText(order.orderDate)}`}</p>
                    </td>
                    <td className="table-td"><p className="text-xs font-black uppercase text-slate-950 dark:text-white">{order.customerName}</p><p className="mt-1 text-[10px] font-bold uppercase text-slate-400">{order.customerCode || '-'}</p></td>
                    <td className="table-td">
                      <button type="button" className="text-left" title="Open item full details" onClick={() => setDetailOrder(order)}>
                        <p className="text-xs font-black uppercase text-slate-950 hover:text-blue-600 dark:text-white">{order.productName}</p>
                        <p className="mt-1 text-[10px] font-bold uppercase text-cyan-500">{order.isGroup ? `${order.lineCount} item lines` : (order.productItemCode || source.productCode || '-')}</p>
                      </button>
                      <p className="mt-1 text-[10px] font-bold uppercase text-emerald-500">{qty(order.quantity)} {order.isGroup ? 'TOTAL QTY' : (source.salesUnit || 'PCS')} | {Number(order.totalWeightKg || 0).toFixed(3)} KG</p>
                    </td>
                    <td className="table-td">
                      <p className="text-xs font-black">Due {dateText(order.dueDate || order.primary?.dueDate)}</p>
                      <p className="mt-1 text-[10px] font-bold uppercase text-cyan-500">{order.isGroup ? 'Scheduled' : `Next ${nextLine?.dispatchDate || '-'}`} {qty(order.isGroup ? order.scheduledQty : scheduledQty(meta))}</p>
                      <p className="mt-1 text-[10px] font-bold uppercase text-emerald-500">Dispatched {qty(order.isGroup ? order.dispatchedQty : dispatchedQty(meta))}</p>
                    </td>
                    <td className="table-td"><p className="text-xs font-black">{order.isGroup ? `${order.lineCount} item entries` : (meta.packing.packingType || '-')}</p><p className="mt-1 text-[10px] font-bold uppercase text-slate-400">{order.isGroup ? (source.materialDepartment || '-') : (meta.logistics.vehicleNo || meta.logistics.transporter || `${meta.packing.cartons || 0} pkg`)}</p></td>
                    <td className="table-td text-xs font-black">{money(order.totalAmount)}</td>
                    <td className="table-td"><Badge status={order.status} /></td>
                    <td className="table-td"><div className="flex justify-end gap-2">{actions(order)}</div></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="sales orders" />
        </div>
      )}

      <SalesModal
        modal={modal}
        modalTab={modalTab}
        setModalTab={setModalTab}
        form={form}
        setForm={setForm}
        saleItems={saleItems}
        customers={customers}
        addOrderLine={addOrderLine}
        updateOrderLine={updateOrderLine}
        removeOrderLine={removeOrderLine}
        onClose={() => setModal(null)}
        onSaveBasic={saveBasic}
        onSaveCurrent={saveCurrent}
      />
      <SalesDetailModal order={detailOrder} onClose={() => setDetailOrder(null)} onEditLine={(line) => { setDetailOrder(null); openBasic(line, 'details') }} />
    </div>
  )
}

function SalesDetailModal({ order, onClose, onEditLine }) {
  if (!order) return null
  if (order.isGroup) {
    const primary = order.primary || order.orders?.[0] || {}
    const meta = getOrderMeta(primary)
    const source = meta.source || {}
    return (
      <Modal open={Boolean(order)} onClose={onClose} title={`Sales Order - ${order.customerPoNo || primary.orderNo || ''}`} size="full">
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            {[
              ['PO No', order.customerPoNo || '-'],
              ['PO Date', order.customerPoDate || '-'],
              ['SO / Entry Date', dateText(order.orderDate)],
              ['Customer', order.customerName],
              ['Account Code', order.customerCode || source.accountCode],
              ['City / State', [source.city, source.state].filter(Boolean).join(' / ')],
              ['Sales Executive', source.salesExecutiveName || primary.assignedTo],
              ['Total Qty / Lines', `${qty(order.quantity)} / ${order.lineCount}`]
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</p>
                <p className="mt-1 break-words text-sm font-black uppercase text-slate-950 dark:text-white">{value || '-'}</p>
              </div>
            ))}
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
            <table className="w-full min-w-[980px] text-left text-xs">
              <thead className="table-head">
                <tr><th className="table-th">SO Line</th><th className="table-th">Product</th><th className="table-th">Detail</th><th className="table-th">Qty</th><th className="table-th">Rate</th><th className="table-th">Weight</th><th className="table-th">Status</th><th className="table-th">Action</th></tr>
              </thead>
              <tbody>
                {(order.orders || []).map(line => {
                  const lineMeta = getOrderMeta(line)
                  const lineSource = lineMeta.source || {}
                  return (
                    <tr key={line.id} className="border-t border-slate-200 dark:border-white/10">
                      <td className="table-td font-mono text-blue-600">{line.orderNo}</td>
                      <td className="table-td"><p className="font-black uppercase">{line.productName}</p><p className="text-[10px] font-bold text-cyan-500">{line.productItemCode || lineSource.productCode}</p></td>
                      <td className="table-td max-w-[320px] whitespace-normal text-[11px] font-bold uppercase text-slate-500">{lineSource.productionDetail || '-'}</td>
                      <td className="table-td font-black">{qty(line.quantity)} {lineSource.salesUnit || 'PCS'}</td>
                      <td className="table-td font-black">{money(line.unitPrice)}</td>
                      <td className="table-td font-black">{qty(line.productWeightKg || lineSource.unitWeight)} / {qty(lineSource.grossWeight || line.totalWeightKg)}</td>
                      <td className="table-td"><Badge status={line.status} /></td>
                      <td className="table-td"><button className="btn-secondary !h-8 px-3" onClick={() => onEditLine?.(line)}><Edit3 size={13} /> Edit</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </Modal>
    )
  }
  const meta = parseMeta(order.remarks)
  const source = meta.source || {}
  const activeLine = activeScheduleLine(meta)
  const scheduleSummary = scheduleLines(meta)
  const fields = [
    ['Source SO Key', source.soPkey],
    ['Account Code', source.accountCode || order.customerCode],
    ['Customer', order.customerName],
    ['City / State', [order.customer?.city || source.city, order.customer?.state || source.state].filter(Boolean).join(' / ')],
    ['Customer PO No', meta.customerPoNo],
    ['Customer PO Date', source.customerPoDate],
    ['SO / Entry Date', dateText(order.orderDate)],
    ['Material Dept', source.materialDepartment],
    ['Product Code', source.productCode || order.productItemCode],
    ['Product', order.productName],
    ['Product Detail', source.productionDetail],
    ['Sales Unit', source.salesUnit],
    ['Order Qty', qty(order.quantity)],
    ['Dispatched Qty', qty(source.dispatchedQty)],
    ['Rate', money(order.unitPrice)],
    ['Unit Weight', source.unitWeight || order.productWeightKg],
    ['Discount Rate', source.discountRate],
    ['Amount 1', money(source.amount1)],
    ['Amount 2', money(source.amount2)],
    ['Amount 3', money(source.amount3)],
    ['Gross Weight', source.grossWeight],
    ['Sales Executive Code', source.salesExecutiveCode],
    ['Sales Executive', source.salesExecutiveName || order.assignedTo],
    ['RNOD', source.rnod],
    ['Zone', source.zoneName],
    ['Schedule Type', scheduleSummary.length > 1 ? 'PARTIAL / MULTI DISPATCH' : scheduleSummary.length === 1 ? 'SINGLE DISPATCH' : 'NOT SCHEDULED'],
    ['Next Dispatch Date', activeLine?.dispatchDate || meta.schedule.dispatchDate],
    ['Scheduled Qty', qty(scheduledQty(meta))],
    ['Dispatched Qty', qty(dispatchedQty(meta))],
    ['Schedule Balance', qty(Math.max(0, orderQty(order) - dispatchedQty(meta)))],
    ['Production Start', meta.schedule.productionStartDate],
    ['Packing Type', meta.packing.packingType],
    ['Packing Qty', qty(packingQty(order))],
    ['Label Qty', qty(labelQty(order))],
    ['Ship To', meta.logistics.shipTo],
    ['Transporter', meta.logistics.transporter],
    ['Vehicle No', meta.logistics.vehicleNo],
    ['E-Way Bill', meta.logistics.ewayBillNo]
  ]
  return (
    <Modal open={Boolean(order)} onClose={onClose} title={`Sales Order Detail - ${order.orderNo || ''}`} size="2xl">
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          {fields.map(([label, value]) => (
            <div key={label} className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</p>
              <p className="mt-1 break-words text-sm font-black uppercase text-slate-950 dark:text-white">{value || '-'}</p>
            </div>
          ))}
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="table-head">
              <tr><th className="table-th">Dispatch Date</th><th className="table-th">Planned Qty</th><th className="table-th">Dispatched</th><th className="table-th">Status</th><th className="table-th">Note</th></tr>
            </thead>
            <tbody>
              {scheduleSummary.length ? scheduleSummary.map((line, index) => (
                <tr key={line.id || index} className="border-t border-slate-200 dark:border-white/10">
                  <td className="table-td font-black">{line.dispatchDate || '-'}</td>
                  <td className="table-td font-black">{qty(line.quantity)}</td>
                  <td className="table-td font-black">{qty(line.dispatchedQty)}</td>
                  <td className="table-td"><Badge status={line.status || 'PLANNED'} /></td>
                  <td className="table-td max-w-[280px] whitespace-normal text-[11px] font-bold uppercase text-slate-500">{line.note || '-'}</td>
                </tr>
              )) : (
                <tr><td colSpan={5}><Empty message="Schedule lines nahi bani" /></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  )
}

function SalesModal({
  modal,
  modalTab = 'details',
  setModalTab,
  form,
  setForm,
  saleItems = [],
  customers = [],
  addOrderLine,
  updateOrderLine,
  removeOrderLine,
  onClose,
  onSaveBasic,
  onSaveCurrent
}) {
  if (!modal) return null
  const isScheduleTab = modal === 'schedule' || (modal === 'basic' && modalTab === 'schedule')
  const isDetailsTab = modal === 'basic' && modalTab === 'details'
  const maxOrderQty = orderQty(form)
  const plannedQty = scheduledQty(form.meta)
  const doneQty = dispatchedQty(form.meta)
  const activeLine = activeScheduleLine(form.meta)
  const maxWorkQty = allowedWorkQty({ ...form, remarks: encodeMeta(form.meta) })
  const currentLabelQty = Math.min(maxWorkQty || maxOrderQty || 1, number(form.meta.label.labelQty || form.meta.label.labelCopies || maxWorkQty || maxOrderQty || 1))
  const currentPackingQty = Math.min(maxWorkQty || maxOrderQty || 0, number(form.meta.packing.packingQty || maxWorkQty || maxOrderQty || 0))
  const labelSplitTotal = splitTotalQty(validSplitRows(form.meta, 'label'))
  const packingSplitTotal = splitTotalQty(validSplitRows(form.meta, 'packing'))
  const effectiveLabelQty = labelSplitTotal || currentLabelQty
  const effectivePackingQty = packingSplitTotal || currentPackingQty
  const labelSplits = validSplitRows(form.meta, 'label')
  const labelPrintCount = splitLabelCount(labelSplits) || Math.max(1, Math.floor(number(currentLabelQty || 1)))
  const labelScheduleRows = labelSplits.length ? labelSplits : [{ id: 'fallback', packQty: currentLabelQty, labels: 1, note: 'AUTO' }]
  const updateScheduleLine = (index, key, value) => {
    setForm(prev => {
      const lines = scheduleLines(prev.meta).map((line, lineIndex) => lineIndex === index ? { ...line, [key]: value } : line)
      const activeLineId = prev.meta.schedule.activeLineId || lines[0]?.id || ''
      return { ...prev, meta: { ...prev.meta, schedule: { ...prev.meta.schedule, lines, activeLineId } } }
    })
  }
  const addScheduleLine = () => {
    setForm(prev => {
      const line = defaultScheduleLine()
      const lines = [...scheduleLines(prev.meta), line]
      return { ...prev, meta: { ...prev.meta, schedule: { ...prev.meta.schedule, lines, activeLineId: prev.meta.schedule.activeLineId || line.id } } }
    })
  }
  const removeScheduleLine = index => {
    setForm(prev => {
      const lines = scheduleLines(prev.meta).filter((_, lineIndex) => lineIndex !== index)
      return { ...prev, meta: { ...prev.meta, schedule: { ...prev.meta.schedule, lines, activeLineId: lines[0]?.id || '' } } }
    })
  }
  const updateCustomField = (section, index, key, value) => {
    setForm(prev => {
      const fields = [...(prev.meta[section].customFields || [])]
      fields[index] = { ...fields[index], [key]: value }
      return { ...prev, meta: { ...prev.meta, [section]: { ...prev.meta[section], customFields: fields } } }
    })
  }
  const addCustomField = section => {
    setForm(prev => ({
      ...prev,
      meta: {
        ...prev.meta,
        [section]: { ...prev.meta[section], customFields: [...(prev.meta[section].customFields || []), defaultCustomField()] }
      }
    }))
  }
  const removeCustomField = (section, index) => {
    setForm(prev => ({
      ...prev,
      meta: {
        ...prev.meta,
        [section]: { ...prev.meta[section], customFields: (prev.meta[section].customFields || []).filter((_, fieldIndex) => fieldIndex !== index) }
      }
    }))
  }
  const updateSplitLine = (section, index, key, value) => {
    setForm(prev => {
      const rows = [...(prev.meta[section].splitRows || [])]
      rows[index] = { ...rows[index], [key]: value }
      return { ...prev, meta: { ...prev.meta, [section]: { ...prev.meta[section], splitRows: rows } } }
    })
  }
  const addSplitLine = section => {
    setForm(prev => ({
      ...prev,
      meta: {
        ...prev.meta,
        [section]: { ...prev.meta[section], splitRows: [...(prev.meta[section].splitRows || []), defaultSplitLine()] }
      }
    }))
  }
  const removeSplitLine = (section, index) => {
    setForm(prev => ({
      ...prev,
      meta: {
        ...prev.meta,
        [section]: { ...prev.meta[section], splitRows: (prev.meta[section].splitRows || []).filter((_, rowIndex) => rowIndex !== index) }
      }
    }))
  }
  const fillLabelFromSchedule = () => {
    setForm(prev => ({
      ...prev,
      meta: {
        ...prev.meta,
        label: { ...prev.meta.label, labelQty: maxWorkQty, splitRows: [{ ...defaultSplitLine(), packQty: maxWorkQty, labels: 1, note: 'ACTIVE SCHEDULE' }] }
      }
    }))
  }
  const guardedSave = () => {
    if (isScheduleTab && plannedQty > maxOrderQty) return toast.error(`Scheduled qty sales order qty ${qty(maxOrderQty)} se zyada nahi ho sakti`)
    if (modal === 'label' && number(effectiveLabelQty) > maxWorkQty) return toast.error(`Label split total active schedule balance ${qty(maxWorkQty)} se zyada nahi ho sakta`)
    if (modal === 'packing' && number(effectivePackingQty) > maxWorkQty) return toast.error(`Packing split total active schedule balance ${qty(maxWorkQty)} se zyada nahi ho sakta`)
    if (isScheduleTab) {
      const meta = normalizeScheduleMeta(form, form.meta)
      return onSaveCurrent({ dueDate: form.dueDate, status: deriveSalesStatus(form, meta, form.status) }, meta)
    }
    return modal === 'basic' ? onSaveBasic() : onSaveCurrent({ dueDate: form.dueDate, status: form.status }, form.meta)
  }
  const guardedPrint = (kind, preview = false) => {
    if (kind === 'label' && number(effectiveLabelQty) > maxWorkQty) return toast.error(`Label split total active schedule balance ${qty(maxWorkQty)} se zyada nahi ho sakta`)
    if (kind === 'packing' && number(effectivePackingQty) > maxWorkQty) return toast.error(`Packing split total active schedule balance ${qty(maxWorkQty)} se zyada nahi ho sakta`)
    return openPrint(kind === 'label' ? `Labels ${form.orderNo}` : `Packing List ${form.orderNo}`, kind === 'label' ? buildLabelPrint(form) : buildPackingPrint(form), !preview)
  }
  const markDispatched = () => {
    if (!activeLine) return toast.error('Pehle active schedule line select karein')
    const dispatchQty = number(effectivePackingQty || maxWorkQty)
    if (dispatchQty <= 0) return toast.error('Dispatch qty zero nahi ho sakti')
    if (dispatchQty > maxWorkQty) return toast.error(`Dispatch qty active schedule balance ${qty(maxWorkQty)} se zyada nahi ho sakti`)
    const lines = scheduleLines(form.meta).map(line => {
      if (line.id !== activeLine.id) return line
      const nextDone = Math.min(number(line.quantity), number(line.dispatchedQty) + dispatchQty)
      return { ...line, dispatchedQty: nextDone, status: nextDone >= number(line.quantity) ? 'DISPATCHED' : 'PARTIAL_DISPATCHED' }
    })
    const meta = normalizeScheduleMeta(form, {
      ...form.meta,
      schedule: { ...form.meta.schedule, lines },
      packing: { ...form.meta.packing, packingQty: dispatchQty }
    })
    return onSaveCurrent({ status: deriveSalesStatus(form, meta, form.status) }, meta)
  }
  const title = {
    basic: form.id ? 'Edit Sales Order' : 'Add Sales Order',
    schedule: 'Order Scheduling',
    packing: 'Packing List',
    label: 'Dispatch Labels',
    dispatch: 'Dispatch Detail'
  }[modal]

  return (
    <Modal open={Boolean(modal)} onClose={onClose} title={title} size="2xl">
      <div className="max-h-[calc(100vh-10rem)] space-y-5 overflow-y-auto pr-2">
        {modal === 'basic' && form.id && (
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-white/10 dark:bg-white/5">
            <button type="button" className={`rounded-lg px-4 py-2 text-xs font-black uppercase ${modalTab === 'details' ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-900' : 'text-slate-500'}`} onClick={() => setModalTab('details')}>Order Details</button>
            <button type="button" className={`rounded-lg px-4 py-2 text-xs font-black uppercase ${modalTab === 'schedule' ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-900' : 'text-slate-500'}`} onClick={() => setModalTab('schedule')}>Scheduling</button>
          </div>
        )}

        {isDetailsTab && (
          <>
            <FormRow cols={2}>
              <SearchableSelect
                label="Customer Name *"
                placeholder="Select customer from registry..."
                value={form.customerId || ''}
                options={customers.map(customer => ({
                  label: customer.companyName || customer.customerName || customer.name || 'Unnamed Customer',
                  value: customer.id,
                  subLabel: [customer.customerCode || customer.code, customer.city, customer.state].filter(Boolean).join(' / ')
                }))}
                onChange={(customerId) => {
                  const customer = customers.find(entry => entry.id === customerId)
                  setForm(prev => ({
                    ...prev,
                    customerId: customer?.id || '',
                    customerName: (customer?.companyName || customer?.customerName || customer?.name || prev.customerName || '').toUpperCase(),
                    customerCode: (customer?.customerCode || customer?.code || prev.customerCode || '').toUpperCase(),
                    meta: {
                      ...prev.meta,
                      source: {
                        ...(prev.meta.source || {}),
                        accountCode: customer?.customerCode || customer?.code || prev.meta.source?.accountCode || '',
                        city: customer?.city || prev.meta.source?.city || '',
                        state: customer?.state || prev.meta.source?.state || ''
                      }
                    }
                  }))
                }}
              />
              <div><label className="label">Customer Code</label><input className="input-field font-bold uppercase" value={form.customerCode || ''} onChange={event => setForm(prev => ({ ...prev, customerCode: event.target.value.toUpperCase() }))} /></div>
            </FormRow>
            <FormRow cols={1}>
              <div><label className="label">Manual Customer Name</label><input className="input-field font-bold uppercase" value={form.customerName} onChange={event => setForm(prev => ({ ...prev, customerId: '', customerName: event.target.value.toUpperCase() }))} placeholder="Dropdown me customer nahi mile to yahan type karein" /></div>
            </FormRow>
            <FormRow cols={2}>
              <div><label className="label">Customer PO No</label><input className="input-field font-bold uppercase" value={form.meta.customerPoNo} onChange={event => patchMeta(setForm, null, 'customerPoNo', event.target.value.toUpperCase())} /></div>
              <CalendarPicker label="Customer PO Date" value={form.meta.source?.customerPoDate || ''} onChange={value => patchMeta(setForm, 'source', 'customerPoDate', value)} />
            </FormRow>
            <FormRow cols={2}>
              <CalendarPicker label="SO / Entry Date" value={dateText(form.orderDate) === '-' ? todayValue() : dateText(form.orderDate)} onChange={value => setForm(prev => ({ ...prev, orderDate: value }))} />
              <div><label className="label">Material Dept (MT_DPT)</label><input className="input-field font-bold uppercase" value={form.meta.source?.materialDepartment || ''} onChange={event => patchMeta(setForm, 'source', 'materialDepartment', event.target.value.toUpperCase())} /></div>
            </FormRow>
            {!form.id ? (
              <section className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-blue-500">Order Item Lines</p>
                    <p className="mt-1 text-[11px] font-bold text-slate-500">Ek sales order me jitne item chahiye add karein. Save par sabhi lines same customer PO ke andar show hongi.</p>
                  </div>
                  <button type="button" className="btn-secondary !h-9 px-3" onClick={addOrderLine}><Plus size={14} /> Add Item</button>
                </div>
                <div className="space-y-3">
                  {(form.orderLines || []).map((line, index) => (
                    <div key={line.id || index} className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
                      <div className="grid gap-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_90px_90px_90px_90px_40px]">
                        <SearchableSelect
                          label={`Product ${index + 1}`}
                          placeholder="Select item..."
                          options={saleItems.map(item => ({
                            label: `${item.itemCode || ''} - ${item.itemName || ''}`.trim(),
                            value: item.id,
                            subLabel: `Saved Wt ${Number(item.costingWeightKg || 0).toFixed(3)} KG`
                          }))}
                          value={line.productId || line.productItemId || ''}
                          onChange={(itemId) => {
                            const item = saleItems.find(entry => entry.id === itemId)
                            updateOrderLine(index, {
                              productId: item?.id || '',
                              productItemId: item?.id || '',
                              productItemCode: item?.itemCode || '',
                              productName: (item?.itemName || '').toUpperCase(),
                              productDetail: (item?.description || line.productDetail || '').toUpperCase(),
                              productWeightKg: Number(item?.costingWeightKg || 0)
                            })
                          }}
                        />
                        <div><label className="label">Product Name *</label><input className="input-field font-bold uppercase" value={line.productName || ''} onChange={event => updateOrderLine(index, { productName: event.target.value.toUpperCase() })} /></div>
                        <div><label className="label">Item Code</label><input className="input-field font-bold uppercase" value={line.productItemCode || ''} onChange={event => updateOrderLine(index, { productItemCode: event.target.value.toUpperCase() })} /></div>
                        <div><label className="label">Qty *</label><input type="number" className="input-field font-bold" value={line.quantity || ''} onChange={event => updateOrderLine(index, { quantity: event.target.value })} /></div>
                        <div><label className="label">Rate</label><input type="number" className="input-field font-bold" value={line.unitPrice || ''} onChange={event => updateOrderLine(index, { unitPrice: event.target.value })} /></div>
                        <div><label className="label">Unit Wt</label><input type="number" step="0.001" className="input-field font-bold" value={line.productWeightKg || ''} onChange={event => updateOrderLine(index, { productWeightKg: event.target.value })} /></div>
                        <button type="button" className="btn-danger-icon self-end" title="Remove item" onClick={() => removeOrderLine(index)}><Trash2 size={14} /></button>
                      </div>
                      <div className="mt-2 grid gap-2 md:grid-cols-[120px_minmax(0,1fr)_140px]">
                        <div><label className="label">Sales Unit</label><input className="input-field font-bold uppercase" value={line.salesUnit || ''} onChange={event => updateOrderLine(index, { salesUnit: event.target.value.toUpperCase() })} /></div>
                        <div><label className="label">Product Detail / Specification</label><input className="input-field font-bold uppercase" value={line.productDetail || ''} onChange={event => updateOrderLine(index, { productDetail: event.target.value.toUpperCase() })} /></div>
                        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3"><p className="text-[10px] font-black uppercase text-slate-400">Line Amount</p><p className="text-sm font-black text-emerald-500">{money(Number(line.quantity || 0) * Number(line.unitPrice || 0))}</p></div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : (
              <>
                <FormRow cols={2}>
                  <SearchableSelect
                    label="Finished Product"
                    placeholder="Select item..."
                    options={saleItems.map(item => ({
                      label: `${item.itemCode || ''} - ${item.itemName || ''}`.trim(),
                      value: item.id,
                      subLabel: `Saved Wt ${Number(item.costingWeightKg || 0).toFixed(3)} KG`
                    }))}
                    value={form.productId || form.productItemId || ''}
                    onChange={(itemId) => {
                      const item = saleItems.find(entry => entry.id === itemId)
                      setForm(prev => ({
                        ...prev,
                        productId: item?.id || '',
                        productItemId: item?.id || '',
                        productItemCode: item?.itemCode || '',
                        productName: (item?.itemName || '').toUpperCase(),
                        productWeightKg: Number(item?.costingWeightKg || 0),
                        totalWeightKg: Number(prev.quantity || 0) * Number(item?.costingWeightKg || 0)
                      }))
                    }}
                  />
                </FormRow>
                <FormRow cols={1}>
                  <div><label className="label">Product Name *</label><input className="input-field font-bold uppercase" value={form.productName} onChange={event => setForm(prev => ({ ...prev, productName: event.target.value.toUpperCase() }))} /></div>
                </FormRow>
                <FormRow cols={2}>
                  <div><label className="label">Product Code (PROD_CODE)</label><input className="input-field font-bold uppercase" value={form.productItemCode || form.meta.source?.productCode || ''} onChange={event => setForm(prev => ({ ...prev, productItemCode: event.target.value.toUpperCase(), meta: { ...prev.meta, source: { ...prev.meta.source, productCode: event.target.value.toUpperCase() } } }))} /></div>
                  <div><label className="label">Sales Unit (SUNIT)</label><input className="input-field font-bold uppercase" value={form.meta.source?.salesUnit || ''} onChange={event => patchMeta(setForm, 'source', 'salesUnit', event.target.value.toUpperCase())} /></div>
                </FormRow>
                <FormRow cols={1}>
                  <div><label className="label">Product Detail / Specification (PROD_DETAIL)</label><textarea className="input-field min-h-[74px] font-bold uppercase" value={form.meta.source?.productionDetail || ''} onChange={event => patchMeta(setForm, 'source', 'productionDetail', event.target.value.toUpperCase())} /></div>
                </FormRow>
                <FormRow cols={4}>
                  <div><label className="label">Quantity *</label><input type="number" className="input-field font-bold" value={form.quantity} onChange={event => setForm(prev => ({ ...prev, quantity: event.target.value, totalWeightKg: Number(event.target.value || 0) * Number(prev.productWeightKg || 0) }))} /></div>
                  <div><label className="label">Unit Price *</label><input type="number" className="input-field font-bold" value={form.unitPrice} onChange={event => setForm(prev => ({ ...prev, unitPrice: event.target.value }))} /></div>
                  <div><label className="label">Unit Weight (UT_WT)</label><input type="number" step="0.001" className="input-field font-bold" value={form.productWeightKg || form.meta.source?.unitWeight || 0} onChange={event => setForm(prev => ({ ...prev, productWeightKg: event.target.value, totalWeightKg: Number(prev.quantity || 0) * Number(event.target.value || 0), meta: { ...prev.meta, source: { ...prev.meta.source, unitWeight: event.target.value } } }))} /></div>
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3"><p className="text-[10px] font-black uppercase text-slate-400">Order Weight</p><p className="text-lg font-black text-emerald-500">{(Number(form.quantity || 0) * Number(form.productWeightKg || 0)).toFixed(3)} KG</p></div>
                </FormRow>
              </>
            )}
            <FormRow cols={3}>
              <div><label className="label">Gross Weight (GR_WT)</label><input type="number" step="0.001" className="input-field font-bold" value={form.meta.source?.grossWeight || form.totalWeightKg || 0} onChange={event => patchMeta(setForm, 'source', 'grossWeight', event.target.value)} /></div>
              <div><label className="label">City (AC_CITY)</label><input className="input-field font-bold uppercase" value={form.meta.source?.city || ''} onChange={event => patchMeta(setForm, 'source', 'city', event.target.value.toUpperCase())} /></div>
              <div><label className="label">State (AC_STATE)</label><input className="input-field font-bold uppercase" value={form.meta.source?.state || ''} onChange={event => patchMeta(setForm, 'source', 'state', event.target.value.toUpperCase())} /></div>
            </FormRow>
            <FormRow cols={2}>
              <CalendarPicker label="Due Date" value={form.dueDate} onChange={value => setForm(prev => ({ ...prev, dueDate: value }))} />
              <SearchableSelect label="Priority" options={PRIORITY_OPTIONS.map(value => ({ label: value, value }))} value={form.priority} onChange={value => setForm(prev => ({ ...prev, priority: value }))} />
            </FormRow>
            <FormRow cols={3}>
              <SearchableSelect label="Status" options={STATUS_OPTIONS.map(value => ({ label: value.replace(/_/g, ' '), value }))} value={form.status} onChange={value => setForm(prev => ({ ...prev, status: value }))} />
              <SearchableSelect label="Channel" options={CHANNEL_OPTIONS.map(value => ({ label: value, value }))} value={form.channel} onChange={value => setForm(prev => ({ ...prev, channel: value }))} />
              <div><label className="label">Assigned To</label><input className="input-field font-bold uppercase" value={form.assignedTo || ''} onChange={event => setForm(prev => ({ ...prev, assignedTo: event.target.value.toUpperCase() }))} /></div>
            </FormRow>
          </>
        )}

        {isScheduleTab && (
          <>
            <div className="grid gap-3 md:grid-cols-4">
              <div className="rounded-xl border border-slate-200 p-3 dark:border-white/10"><p className="text-[10px] font-black uppercase text-slate-400">Order Qty</p><p className="text-lg font-black">{qty(maxOrderQty)}</p></div>
              <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3"><p className="text-[10px] font-black uppercase text-slate-400">Scheduled</p><p className="text-lg font-black text-cyan-500">{qty(plannedQty)}</p></div>
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3"><p className="text-[10px] font-black uppercase text-slate-400">Dispatched</p><p className="text-lg font-black text-emerald-500">{qty(doneQty)}</p></div>
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3"><p className="text-[10px] font-black uppercase text-slate-400">Balance</p><p className="text-lg font-black text-amber-500">{qty(Math.max(0, maxOrderQty - plannedQty))}</p></div>
            </div>
            <FormRow cols={3}>
              <CalendarPicker label="Due Date" value={form.dueDate} onChange={value => setForm(prev => ({ ...prev, dueDate: value }))} />
              <CalendarPicker label="Production Start" value={form.meta.schedule.productionStartDate} onChange={value => patchMeta(setForm, 'schedule', 'productionStartDate', value)} />
              <CalendarPicker label="First Dispatch Date" value={form.meta.schedule.dispatchDate} onChange={value => patchMeta(setForm, 'schedule', 'dispatchDate', value)} />
            </FormRow>
            <section className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-blue-500">Dispatch Schedule Lines</p>
                  <p className="mt-1 text-[11px] font-bold text-slate-500">Same sales order ko multiple dispatch dates me split karein. Total planned qty order qty se zyada nahi hogi.</p>
                </div>
                <button type="button" className="btn-secondary !h-9 px-3" onClick={addScheduleLine}><Plus size={14} /> Add Schedule</button>
              </div>
              <div className="space-y-3">
                {scheduleLines(form.meta).length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs font-bold uppercase text-slate-500 dark:border-white/10">No schedule line</div>
                )}
                {scheduleLines(form.meta).map((line, index) => (
                  <div key={line.id || index} className="grid gap-2 rounded-xl border border-slate-200 p-3 dark:border-white/10 md:grid-cols-[34px_minmax(0,1fr)_130px_130px_170px_minmax(0,1fr)_40px]">
                    <input type="radio" className="mt-8 h-4 w-4" checked={form.meta.schedule.activeLineId === line.id} onChange={() => patchMeta(setForm, 'schedule', 'activeLineId', line.id)} title="Active for packing/label/dispatch" />
                    <CalendarPicker label="Dispatch Date" value={line.dispatchDate || ''} onChange={value => updateScheduleLine(index, 'dispatchDate', value)} />
                    <div><label className="label">Planned Qty</label><input type="number" className="input-field font-bold" value={line.quantity || ''} onChange={event => updateScheduleLine(index, 'quantity', Math.max(0, number(event.target.value)))} /></div>
                    <div><label className="label">Dispatched</label><input type="number" className="input-field font-bold" value={line.dispatchedQty || 0} onChange={event => updateScheduleLine(index, 'dispatchedQty', Math.min(number(line.quantity), Math.max(0, number(event.target.value))))} /></div>
                    <SearchableSelect label="Line Status" value={line.status || 'PLANNED'} onChange={value => updateScheduleLine(index, 'status', value)} options={['PLANNED', 'READY', 'PARTIAL_DISPATCHED', 'DISPATCHED', 'HOLD'].map(value => ({ label: value.replace(/_/g, ' '), value }))} />
                    <div><label className="label">Note</label><input className="input-field font-bold uppercase" value={line.note || ''} onChange={event => updateScheduleLine(index, 'note', event.target.value.toUpperCase())} /></div>
                    <button type="button" className="btn-danger-icon self-end" title="Remove schedule" onClick={() => removeScheduleLine(index)}><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
            </section>
            <SearchableSelect label="Schedule Status" options={['CONFIRMED', 'PARTIAL_SCHEDULED', 'SCHEDULED', 'IN_PRODUCTION', 'READY_TO_DISPATCH'].map(value => ({ label: value.replace(/_/g, ' '), value }))} value={deriveSalesStatus(form, form.meta, form.status)} onChange={value => setForm(prev => ({ ...prev, status: value }))} />
            <textarea className="input-field min-h-[90px]" value={form.meta.schedule.scheduleNote} onChange={event => patchMeta(setForm, 'schedule', 'scheduleNote', event.target.value)} placeholder="Scheduling note..." />
          </>
        )}

        {modal === 'packing' && (
          <>
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 text-xs font-black uppercase text-cyan-500">
              Active schedule balance: {qty(maxWorkQty)}. Split total {qty(effectivePackingQty)} hai, isse zyada save/print nahi hoga.
            </div>
            <SearchableSelect label="Active Schedule" value={form.meta.schedule.activeLineId || ''} onChange={value => patchMeta(setForm, 'schedule', 'activeLineId', value)} options={scheduleLines(form.meta).map(line => ({ label: `${line.dispatchDate || 'No Date'} - ${qty(number(line.quantity) - number(line.dispatchedQty))} balance`, value: line.id, subLabel: `${qty(line.quantity)} planned | ${qty(line.dispatchedQty)} dispatched` }))} />
            <FormRow cols={2}>
              <SearchableSelect label="Packing Type" options={PACKING_OPTIONS.map(value => ({ label: value, value }))} value={form.meta.packing.packingType} onChange={value => patchMeta(setForm, 'packing', 'packingType', value)} />
              <div><label className="label">Packing Qty</label><input type="number" max={maxWorkQty} className="input-field font-bold" value={currentPackingQty} onChange={event => patchMeta(setForm, 'packing', 'packingQty', Math.min(maxWorkQty, number(event.target.value)))} /></div>
            </FormRow>
            <SplitRowsEditor
              section="packing"
              title="Packing Split"
              rows={form.meta.packing.splitRows || []}
              maxQty={maxWorkQty}
              totalQty={effectivePackingQty}
              updateSplitLine={updateSplitLine}
              addSplitLine={addSplitLine}
              removeSplitLine={removeSplitLine}
            />
            <FormRow cols={3}>
              <div><label className="label">Dimensions</label><input className="input-field font-bold uppercase" value={form.meta.packing.dimensions} onChange={event => patchMeta(setForm, 'packing', 'dimensions', event.target.value.toUpperCase())} /></div>
              <div><label className="label">Net Weight</label><input type="number" className="input-field font-bold" value={form.meta.packing.netWeight} onChange={event => patchMeta(setForm, 'packing', 'netWeight', event.target.value)} /></div>
              <div><label className="label">Gross Weight</label><input type="number" className="input-field font-bold" value={form.meta.packing.grossWeight} onChange={event => patchMeta(setForm, 'packing', 'grossWeight', event.target.value)} /></div>
            </FormRow>
            <CustomFieldsEditor section="packing" fields={form.meta.packing.customFields || []} updateCustomField={updateCustomField} addCustomField={addCustomField} removeCustomField={removeCustomField} />
            <textarea className="input-field min-h-[90px]" value={form.meta.packing.packingRemark} onChange={event => patchMeta(setForm, 'packing', 'packingRemark', event.target.value)} placeholder="Packing remark..." />
          </>
        )}

        {modal === 'label' && (
          <>
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 text-xs font-black uppercase text-cyan-500">
              Active schedule balance: {qty(maxWorkQty)}. Split total {qty(effectiveLabelQty)} hai, isse zyada save/print nahi hoga.
            </div>
            <SearchableSelect label="Active Schedule" value={form.meta.schedule.activeLineId || ''} onChange={value => patchMeta(setForm, 'schedule', 'activeLineId', value)} options={scheduleLines(form.meta).map(line => ({ label: `${line.dispatchDate || 'No Date'} - ${qty(number(line.quantity) - number(line.dispatchedQty))} balance`, value: line.id, subLabel: `${qty(line.quantity)} planned | ${qty(line.dispatchedQty)} dispatched` }))} />
            <section className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-blue-500">Schedule Wise Label Requirement</p>
                  <p className="mt-1 text-sm font-black uppercase text-slate-950 dark:text-white">
                    {activeLine?.dispatchDate || form.meta.schedule.dispatchDate || dateText(form.dueDate)} ke liye {labelPrintCount} labels, total qty {qty(effectiveLabelQty)}
                  </p>
                  <p className="mt-1 text-[11px] font-bold uppercase text-slate-500">Planned {qty(activeLine?.quantity || maxWorkQty)} | Already dispatched {qty(activeLine?.dispatchedQty || 0)} | Balance {qty(maxWorkQty)}</p>
                </div>
                <button type="button" className="btn-secondary !h-9 px-3" onClick={fillLabelFromSchedule}>Auto 1 Label From Schedule</button>
              </div>
              <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-[10px] uppercase text-slate-500 dark:bg-white/5">
                    <tr><th className="px-3 py-2">Pack Qty</th><th className="px-3 py-2">Labels</th><th className="px-3 py-2">Total Qty</th><th className="px-3 py-2">Note</th></tr>
                  </thead>
                  <tbody>
                    {labelScheduleRows.map((row, index) => (
                      <tr key={row.id || index} className="border-t border-slate-200 font-black uppercase dark:border-white/10">
                        <td className="px-3 py-2">{qty(row.packQty)}</td>
                        <td className="px-3 py-2">{qty(row.labels)}</td>
                        <td className="px-3 py-2">{qty(number(row.packQty) * number(row.labels))}</td>
                        <td className="px-3 py-2 text-slate-500">{row.note || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <FormRow cols={2}>
              <div><label className="label">Label Qty</label><input type="number" max={maxWorkQty} className="input-field font-bold" value={currentLabelQty} onChange={event => patchMeta(setForm, 'label', 'labelQty', Math.min(maxWorkQty, number(event.target.value)))} /></div>
              <div><label className="label">Label Size</label><input className="input-field font-bold uppercase" value={form.meta.label.labelSize} onChange={event => patchMeta(setForm, 'label', 'labelSize', event.target.value.toUpperCase())} /></div>
            </FormRow>
            <SplitRowsEditor
              section="label"
              title="Label Split"
              rows={form.meta.label.splitRows || []}
              maxQty={maxWorkQty}
              totalQty={effectiveLabelQty}
              updateSplitLine={updateSplitLine}
              addSplitLine={addSplitLine}
              removeSplitLine={removeSplitLine}
            />
            <CustomFieldsEditor section="label" fields={form.meta.label.customFields || []} updateCustomField={updateCustomField} addCustomField={addCustomField} removeCustomField={removeCustomField} />
            <textarea className="input-field min-h-[90px]" value={form.meta.label.labelRemark} onChange={event => patchMeta(setForm, 'label', 'labelRemark', event.target.value)} placeholder="Label remark..." />
          </>
        )}

        {modal === 'dispatch' && (
          <>
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 text-xs font-black uppercase text-cyan-500">
              Active schedule balance: {qty(maxWorkQty)}. Dispatch karne par isi schedule line ki dispatched qty update hogi.
            </div>
            <SearchableSelect label="Active Schedule" value={form.meta.schedule.activeLineId || ''} onChange={value => patchMeta(setForm, 'schedule', 'activeLineId', value)} options={scheduleLines(form.meta).map(line => ({ label: `${line.dispatchDate || 'No Date'} - ${qty(number(line.quantity) - number(line.dispatchedQty))} balance`, value: line.id, subLabel: `${qty(line.quantity)} planned | ${qty(line.dispatchedQty)} dispatched` }))} />
            <FormRow cols={2}>
              <div><label className="label">Ship To</label><input className="input-field font-bold uppercase" value={form.meta.logistics.shipTo} onChange={event => patchMeta(setForm, 'logistics', 'shipTo', event.target.value.toUpperCase())} /></div>
              <div><label className="label">Transporter</label><input className="input-field font-bold uppercase" value={form.meta.logistics.transporter} onChange={event => patchMeta(setForm, 'logistics', 'transporter', event.target.value.toUpperCase())} /></div>
            </FormRow>
            <FormRow cols={2}>
              <div><label className="label">Vehicle No</label><input className="input-field font-bold uppercase" value={form.meta.logistics.vehicleNo} onChange={event => patchMeta(setForm, 'logistics', 'vehicleNo', event.target.value.toUpperCase())} /></div>
              <div><label className="label">E-way Bill</label><input className="input-field font-bold uppercase" value={form.meta.logistics.ewayBillNo} onChange={event => patchMeta(setForm, 'logistics', 'ewayBillNo', event.target.value.toUpperCase())} /></div>
            </FormRow>
          </>
        )}

        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-5 dark:border-white/10">
          <button className="btn-secondary px-8" onClick={onClose}>Discard</button>
          {modal === 'label' && <button className="btn-secondary px-8" onClick={() => guardedPrint('label', true)}><Eye size={14} /> Preview</button>}
          {modal === 'label' && <button className="btn-secondary px-8" onClick={() => guardedPrint('label')}><Printer size={14} /> Print Labels</button>}
          {modal === 'packing' && <button className="btn-secondary px-8" onClick={() => guardedPrint('packing', true)}><Eye size={14} /> Preview</button>}
          {modal === 'packing' && <button className="btn-secondary px-8" onClick={() => guardedPrint('packing')}><Printer size={14} /> Print Packing</button>}
          {modal === 'dispatch' && <button className="btn-primary px-8" onClick={markDispatched}>Mark Dispatched</button>}
          <button className="btn-primary px-10" onClick={guardedSave}>Save</button>
        </div>
      </div>
    </Modal>
  )
}

function SplitRowsEditor({ section, title, rows, maxQty, totalQty, updateSplitLine, addSplitLine, removeSplitLine }) {
  const overLimit = number(totalQty) > number(maxQty)
  return (
    <section className={`rounded-2xl border p-4 ${overLimit ? 'border-red-500/50 bg-red-500/5' : 'border-slate-200 dark:border-white/10'}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-blue-500">{title}</p>
          <p className="mt-1 text-[11px] font-bold text-slate-500">Pack qty aur labels count ke hisab se print niklega. Total active schedule balance se upar nahi ja sakta.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-lg px-3 py-2 text-xs font-black uppercase ${overLimit ? 'bg-red-500 text-white' : 'bg-emerald-500/10 text-emerald-500'}`}>
            Total {qty(totalQty)} / {qty(maxQty)}
          </span>
          <button type="button" className="btn-secondary !h-9 px-3" onClick={() => addSplitLine(section)}><Plus size={14} /> Add Split</button>
        </div>
      </div>
      <div className="space-y-3">
        {rows.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs font-bold uppercase text-slate-500 dark:border-white/10">
            No split. Simple qty field se fallback print hoga.
          </div>
        )}
        {rows.map((row, index) => {
          const lineTotal = number(row.packQty) * Math.max(0, Math.floor(number(row.labels)))
          return (
            <div key={row.id || index} className="grid gap-2 rounded-xl border border-slate-200 p-3 dark:border-white/10 md:grid-cols-[130px_130px_130px_minmax(0,1fr)_40px]">
              <div>
                <label className="label">Pack Qty</label>
                <input type="number" min="0" className="input-field font-bold" value={row.packQty || ''} onChange={event => updateSplitLine(section, index, 'packQty', Math.max(0, number(event.target.value)))} placeholder="50" />
              </div>
              <div>
                <label className="label">Labels</label>
                <input type="number" min="0" className="input-field font-bold" value={row.labels || ''} onChange={event => updateSplitLine(section, index, 'labels', Math.max(0, Math.floor(number(event.target.value))))} placeholder="10" />
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/5">
                <p className="text-[10px] font-black uppercase text-slate-400">Line Total</p>
                <p className="text-sm font-black">{qty(lineTotal)}</p>
              </div>
              <div>
                <label className="label">Note</label>
                <input className="input-field font-bold uppercase" value={row.note || ''} onChange={event => updateSplitLine(section, index, 'note', event.target.value.toUpperCase())} placeholder="Batch / carton note" />
              </div>
              <button type="button" className="btn-danger-icon self-end" title="Remove split" onClick={() => removeSplitLine(section, index)}><Trash2 size={14} /></button>
            </div>
          )
        })}
      </div>
      {overLimit && <p className="mt-3 text-xs font-black uppercase text-red-500">Total qty active schedule balance se zyada hai. Save/print block rahega.</p>}
    </section>
  )
}

function CustomFieldsEditor({ section, fields, updateCustomField, addCustomField, removeCustomField }) {
  const title = section === 'label' ? 'Label Custom Fields' : 'Packing Custom Fields'
  return (
    <section className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-blue-500">{title}</p>
          <p className="mt-1 text-[11px] font-bold text-slate-500">Party ke hisab se specification, scanner, mfg/expiry date ya extra info add karein.</p>
        </div>
        <button type="button" className="btn-secondary !h-9 px-3" onClick={() => addCustomField(section)}><Plus size={14} /> Add Field</button>
      </div>
      <div className="space-y-3">
        {fields.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs font-bold uppercase text-slate-500 dark:border-white/10">
            No custom field
          </div>
        )}
        {fields.map((field, index) => (
          <div key={index} className="grid gap-2 rounded-xl border border-slate-200 p-3 dark:border-white/10 md:grid-cols-[minmax(0,1fr)_160px_minmax(0,1.3fr)_40px]">
            <div>
              <label className="label">Field Name</label>
              <input className="input-field font-bold uppercase" value={field.label || ''} onChange={event => updateCustomField(section, index, 'label', event.target.value.toUpperCase())} placeholder="Specification No" />
            </div>
            <SearchableSelect
              label="Field Type"
              value={field.type || 'TEXT'}
              onChange={value => updateCustomField(section, index, 'type', value)}
              options={[
                { label: 'Normal Text', value: 'TEXT' },
                { label: 'Big Text', value: 'BIG_TEXT' },
                { label: 'Date', value: 'DATE' },
                { label: 'Scanner / Barcode', value: 'BARCODE' }
              ]}
            />
            <div>
              <label className="label">Value</label>
              <input type={field.type === 'DATE' ? 'date' : 'text'} className="input-field font-bold uppercase" value={field.value || ''} onChange={event => updateCustomField(section, index, 'value', event.target.value.toUpperCase())} placeholder={field.type === 'BARCODE' ? 'Scan value / code' : 'Field value'} />
            </div>
            <button type="button" className="btn-danger-icon self-end" title="Remove field" onClick={() => removeCustomField(section, index)}><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
    </section>
  )
}
