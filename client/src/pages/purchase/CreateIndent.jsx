import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Activity,
  ArrowLeft,
  Clipboard,
  FilePlus,
  Info,
  Package,
  Plus,
  Send,
  Trash2
} from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { PageHeader, SearchableSelect, CalendarPicker, Spinner, LockedTodayField } from '../../components/ui'

const emptyItem = {
  itemId: '',
  stockInHand: 0,
  requestQty: 1,
  lastVendor: '',
  lastVendorCode: '',
  lastPurchaseDate: '',
  lastPrice: 0,
  lastBillNo: '',
  itemType: '',
  unitCode: '',
  remark: ''
}

const INDENT_TYPES = [
  {
    value: 'OPEN_INDENT',
    label: 'Open Indent',
    icon: Package,
    desc: 'General material demand for purchase, internal issue, or both.'
  },
  {
    value: 'AGAINST_ORDER',
    label: 'Sales Order Indent',
    icon: Clipboard,
    desc: 'Demand linked with a live customer sales order requirement.'
  },
  {
    value: 'PRODUCTION',
    label: 'Job Route Card Indent',
    icon: Activity,
    desc: 'Demand linked with production, BOM, or job route card shortage.'
  }
]

const REQUEST_MODES = [
  {
    value: 'PURCHASE_PROCESS',
    label: 'Purchase Process',
    desc: 'Full required quantity purchase desk ko jayegi.',
    activeClass: 'bg-blue-600 text-white shadow-md shadow-blue-500/25'
  },
  {
    value: 'INTERNAL_REQUESTED',
    label: 'Internal Requested',
    desc: 'Sirf store-to-store / internal stock demand. Purchase order nahi banega.',
    activeClass: 'bg-emerald-600 text-white shadow-md shadow-emerald-500/25'
  },
  {
    value: 'BOTH_LEVEL',
    label: 'Both Level',
    desc: 'Available stock issue hoga; shortage purchase process me jayegi.',
    activeClass: 'bg-amber-500 text-white shadow-md shadow-amber-500/25'
  }
]

const MATERIAL_TYPES = [
  { value: '', label: 'All Materials' },
  { value: 'RAW_MATERIAL', label: 'Raw Material' },
  { value: 'SEMI_FINISHED', label: 'Semi Finished' },
  { value: 'FINISHED', label: 'Finished Goods' },
  { value: 'CONSUMABLE', label: 'Consumable' },
  { value: 'PACKING_MATERIAL', label: 'Packing Material' },
  { value: 'TOOLS_FIXTURES', label: 'Tools & Fixtures' },
  { value: 'FIXED_ASSET', label: 'Fixed Asset' },
  { value: 'MEASUREMENT_INSTRUMENT', label: 'Measurement Instrument' },
  { value: 'SERVICE_ITEM', label: 'Service Item' },
  { value: 'REPAIR_MAINTENANCE', label: 'Repair & Maintenance' },
  { value: 'CNC_TOOLING', label: 'CNC Tooling' },
  { value: 'VMC_TOOLING', label: 'VMC Tooling' },
  { value: 'TOOLING', label: 'Tooling' },
  { value: 'WASTAGE_SCRAP', label: 'Wastage & Scrap' }
]

const normalizeLookup = (value) =>
  String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()

const resolveMaterialTypeValue = (value) => {
  const raw = String(value || '').trim()
  if (!raw) return ''
  const normalized = normalizeLookup(raw)
  const upperValue = raw.toUpperCase()
  return MATERIAL_TYPES.find(type => type.value === upperValue)?.value
    || MATERIAL_TYPES.find(type => normalizeLookup(type.value) === normalized || normalizeLookup(type.label) === normalized)?.value
    || ''
}

const formatDate = (value) => {
  if (!value) return 'Not available'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'Not available'
  return parsed.toLocaleDateString('en-IN')
}

const formatCurrency = (value) =>
  Number(value || 0).toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })

const QUANTITY_DECIMALS = 3
const QUANTITY_FACTOR = 10 ** QUANTITY_DECIMALS

const roundQuantity = (value) => {
  const parsed = Number(value || 0)
  if (!Number.isFinite(parsed)) return 0
  return Math.round(parsed * QUANTITY_FACTOR) / QUANTITY_FACTOR
}

const sanitizeQuantityInput = (value) => {
  const raw = String(value ?? '').replace(/[^\d.]/g, '')
  if (!raw) return ''
  const hasDecimal = raw.includes('.')
  const [wholeRaw, ...decimalParts] = raw.split('.')
  const whole = wholeRaw.replace(/^0+(?=\d)/, '') || (hasDecimal ? '0' : '')
  if (!hasDecimal) return whole || '0'
  return `${whole || '0'}.${decimalParts.join('').slice(0, QUANTITY_DECIMALS)}`
}

const normalizeQuantityInput = (value) => {
  const sanitized = sanitizeQuantityInput(value)
  if (!sanitized || sanitized === '0.' || sanitized === '.') return ''
  if (sanitized.endsWith('.')) return sanitized.slice(0, -1)
  return sanitized
}

const formatQuantity = (value) =>
  roundQuantity(value).toLocaleString('en-IN', { maximumFractionDigits: QUANTITY_DECIMALS })

const combineRemarks = (...remarks) => {
  const parts = remarks
    .flatMap(remark => String(remark || '').split('|'))
    .map(remark => remark.trim())
    .filter(Boolean)
  return [...new Set(parts)].join(' | ')
}

const mergeIndentRows = (rows) => {
  const merged = new Map()
  rows.forEach(row => {
    if (!row?.itemId) return
    const existing = merged.get(row.itemId)
    if (!existing) {
      merged.set(row.itemId, { ...row, requestQty: roundQuantity(row.requestQty) })
      return
    }
    existing.requestQty = roundQuantity(Number(existing.requestQty || 0) + Number(row.requestQty || 0))
    existing.remark = combineRemarks(existing.remark, row.remark)
  })
  return [...merged.values()]
}

const toDateInputValue = (value) => {
  if (!value) return ''
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toISOString().slice(0, 10)
}

export default function CreateIndent() {
  const navigate = useNavigate()
  const { user } = useSelector(s => s.auth)
  const [searchParams] = useSearchParams()
  const stockPrefillApplied = useRef(false)
  const editHydrated = useRef(false)
  const editId = searchParams.get('editId') || ''
  const isEditMode = Boolean(editId)
  const currentEmployeeId = user?.employee?.id || ''

  const [indentType, setIndentType] = useState('OPEN_INDENT')
  const [requestMode, setRequestMode] = useState('BOTH_LEVEL')
  const [materialType, setMaterialType] = useState('')
  const [employees, setEmployees] = useState([])
  const [materials, setMaterials] = useState([])
  const [salesOrders, setSalesOrders] = useState([])
  const [workOrders, setWorkOrders] = useState([])
  const [boms, setBoms] = useState([])
  const [form, setForm] = useState({
    requestedById: '',
    dueDate: '',
    remarks: '',
    orderId: '',
    workOrderId: ''
  })
  const [indentItems, setIndentItems] = useState([{ ...emptyItem }])
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [editLoading, setEditLoading] = useState(false)

  useEffect(() => {
    let isMounted = true
    setLoading(true)
    Promise.all([
      api.get('/employees?minimal=true'),
      api.get('/indents/material-options'),
      api.get('/indents/sales-order-references').catch(() => ({ data: { data: [] } })),
      api.get('/manufacturing').catch(() => ({ data: { data: [] } })),
      api.get('/bom').catch(() => ({ data: { data: [] } }))
    ]).then(([empRes, materialRes, orderRes, workOrderRes, bomRes]) => {
      if (!isMounted) return
      setEmployees(empRes.data.data || [])
      setMaterials(materialRes.data.data || [])
      setSalesOrders(orderRes.data.data || [])
      setWorkOrders(workOrderRes.data.data || [])
      setBoms(bomRes.data.data || [])
    }).catch((error) => {
      toast.error(error.response?.data?.message || 'Indent master data load nahi ho paya')
    }).finally(() => {
      if (isMounted) setLoading(false)
    })
    return () => { isMounted = false }
  }, [])

  const materialById = useMemo(() => {
    const map = new Map()
    materials.forEach(material => map.set(material.id, material))
    return map
  }, [materials])

  const filteredMaterials = useMemo(() => {
    if (!materialType) return materials
    return materials.filter(material => material.itemType === materialType)
  }, [materials, materialType])

  const itemOptions = useMemo(() => filteredMaterials.map(item => ({
    value: item.id,
    label: `${item.itemCode} - ${item.itemName}`,
    subLabel: `${item.itemTypeLabel || item.itemType || 'ITEM'} | Stock ${formatQuantity(item.currentStock)} ${item.unitCode || ''}`
  })), [filteredMaterials])

  const allItemOptions = useMemo(() => materials.map(item => ({
    value: item.id,
    label: `${item.itemCode} - ${item.itemName}`,
    subLabel: `${item.itemTypeLabel || item.itemType || 'ITEM'} | Stock ${formatQuantity(item.currentStock)} ${item.unitCode || ''}`
  })), [materials])

  const itemOptionLookup = useMemo(
    () => new Map(allItemOptions.map(option => [option.value, option])),
    [allItemOptions]
  )

  const selectedItemIds = useMemo(
    () => new Set(indentItems.map(item => item.itemId).filter(Boolean)),
    [indentItems]
  )

  const itemOptionsForRow = useCallback((rowIndex) => {
    const currentItemId = indentItems[rowIndex]?.itemId
    const options = itemOptions.filter(option => option.value === currentItemId || !selectedItemIds.has(option.value))
    if (currentItemId && !options.some(option => option.value === currentItemId)) {
      const currentOption = itemOptionLookup.get(currentItemId)
      if (currentOption) return [currentOption, ...options]
    }
    return options
  }, [indentItems, itemOptionLookup, itemOptions, selectedItemIds])

  const employeeOptions = useMemo(() => {
    const options = employees.map(employee => ({
      value: employee.id,
      label: `${employee.employeeCode} - ${employee.name}`,
      subLabel: employee.department || employee.designation || 'Employee'
    }))
    if (user?.employee?.id && !options.some(option => option.value === user.employee.id)) {
      options.unshift({
        value: user.employee.id,
        label: `${user.employee.employeeCode || 'USER'} - ${user.employee.name || user.name}`,
        subLabel: user.employee.department || user.employee.designation || user.role || 'Current User'
      })
    }
    return options
  }, [employees, user])

  useEffect(() => {
    if (!currentEmployeeId || isEditMode) return
    setForm(prev => prev.requestedById === currentEmployeeId ? prev : { ...prev, requestedById: currentEmployeeId })
  }, [currentEmployeeId, isEditMode])

  const salesOrderOptions = useMemo(() => salesOrders.map(order => ({
    value: order.id,
    label: `${order.orderNo} - ${order.customerName}`,
    subLabel: `${order.productName || 'Item'} | Qty ${Number(order.quantity || 0).toLocaleString('en-IN')} | ${order.status || 'OPEN'}`
  })), [salesOrders])

  const workOrderOptions = useMemo(() => workOrders.map(order => ({
    value: order.id,
    label: `${order.woNo} - ${order.bom?.productName || 'Formula'}`,
    subLabel: `Qty ${Number(order.plannedQty || 0).toLocaleString('en-IN')} | ${order.labStatus || order.status || 'PENDING'}`
  })), [workOrders])

  const selectedSalesOrder = useMemo(
    () => salesOrders.find(order => order.id === form.orderId || order.orderNo === form.orderId),
    [salesOrders, form.orderId]
  )

  const selectedWorkOrder = useMemo(
    () => workOrders.find(order => order.id === form.workOrderId || order.woNo === form.workOrderId),
    [workOrders, form.workOrderId]
  )

  const findBomForProduct = useCallback((productName) => {
    const target = normalizeLookup(productName)
    if (!target) return null
    return boms.find(bom => {
      const name = normalizeLookup(bom.productName)
      return target === name || target.includes(name) || name.includes(target)
    }) || null
  }, [boms])

  const applyItemDefaults = useCallback((itemId, base = {}) => {
    const material = materialById.get(itemId)
    if (!material) {
      return { ...base, itemId }
    }
    return {
      ...base,
      itemId,
      stockInHand: Number(material.currentStock || 0),
      lastVendor: material.lastVendor || '',
      lastVendorCode: material.lastVendorCode || '',
      lastPurchaseDate: material.lastPurchaseDate || '',
      lastPrice: Number(material.lastPrice || 0),
      lastBillNo: material.lastBillNo || '',
      itemType: material.itemType || '',
      unitCode: material.unitCode || material.unit?.unitCode || ''
    }
  }, [materialById])

  const buildRowsFromBom = useCallback((bom, multiplier = 1, remark = '') => {
    if (!bom?.items?.length) return []
    return mergeIndentRows(bom.items.map(line => applyItemDefaults(line.itemId, {
      ...emptyItem,
      requestQty: roundQuantity(Number(line.qty || 0) * Number(multiplier || 1)),
      remark: [remark, bom.bomCode ? `BOM ${bom.bomCode}` : ''].filter(Boolean).join(' | ')
    })))
  }, [applyItemDefaults])

  const findSingleItemForName = useCallback((name) => {
    const target = normalizeLookup(name)
    if (!target) return null
    return materials.find(item => {
      const code = normalizeLookup(item.itemCode)
      const itemName = normalizeLookup(item.itemName)
      const combined = normalizeLookup(`${item.itemCode} ${item.itemName}`)
      return target === code || target === itemName || target === combined || target.includes(itemName) || itemName.includes(target)
    }) || null
  }, [materials])

  const appendRows = (count = 1) => {
    setIndentItems(prev => {
      const selected = new Set(prev.map(item => item.itemId).filter(Boolean))
      const blankSlots = prev.filter(item => !item.itemId).length
      const availableSlots = Math.max(0, itemOptions.length - selected.size - blankSlots)
      const rowsToAdd = Math.min(Number(count) || 1, availableSlots)
      if (rowsToAdd <= 0) {
        toast.error('Selected category ke sabhi materials already add ho chuke hain.')
        return prev
      }
      return [...prev, ...Array.from({ length: rowsToAdd }, () => ({ ...emptyItem }))]
    })
  }
  const addRow = () => appendRows(1)
  const removeRow = (index) => setIndentItems(prev => prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev)

  const updateItem = (index, key, value) => {
    setIndentItems(prev => prev.map((item, idx) => {
      if (idx !== index) return item
      if (key === 'itemId') {
        if (value && prev.some((entry, entryIndex) => entryIndex !== index && entry.itemId === value)) {
          toast.error('Ye material already line me added hai. Usi line me demand qty badhayein.')
          return item
        }
        return applyItemDefaults(value, { ...item, itemId: value })
      }
      if (key === 'requestQty') return { ...item, requestQty: sanitizeQuantityInput(value) }
      return { ...item, [key]: value }
    }))
  }

  const changeIndentType = (type) => {
    setIndentType(type)
    setForm(prev => ({
      ...prev,
      orderId: type === 'AGAINST_ORDER' ? prev.orderId : '',
      workOrderId: type === 'PRODUCTION' ? prev.workOrderId : ''
    }))
  }

  const handleSalesOrderChange = (orderId) => {
    const order = salesOrders.find(entry => entry.id === orderId)
    setForm(prev => ({ ...prev, orderId: orderId || '' }))
    if (!order) return

    const bom = findBomForProduct(order.productName)
    const remark = `Sales Order ${order.orderNo || ''} - ${order.productName || ''}`.trim()
    if (bom?.items?.length) {
      setIndentItems(buildRowsFromBom(bom, roundQuantity(order.quantity || 1), remark))
      setMaterialType('')
      toast.success('Sales order ke BOM raw materials auto fetched')
      return
    }

    const matchedItem = findSingleItemForName(order.productName)
    if (!matchedItem) {
      setIndentItems([{ ...emptyItem, requestQty: roundQuantity(order.quantity || 1), remark }])
      toast.error('Sales order ka BOM ya item match nahi mila. Material manually select karein.')
      return
    }
    setIndentItems([applyItemDefaults(matchedItem.id, {
      ...emptyItem,
      requestQty: roundQuantity(order.quantity || 1),
      remark
    })])
  }

  const handleWorkOrderChange = (workOrderId) => {
    const workOrder = workOrders.find(entry => entry.id === workOrderId)
    setForm(prev => ({ ...prev, workOrderId: workOrderId || '' }))
    if (!workOrder) return

    const bom = workOrder.bom || boms.find(entry => entry.id === workOrder.bomId)
    if (!bom?.items?.length) {
      toast.error('Selected Job Route Card ka BOM material available nahi hai')
      return
    }

    setIndentItems(buildRowsFromBom(
      bom,
      roundQuantity(workOrder.plannedQty || 1),
      `Job Route Card ${workOrder.woNo || ''}`
    ))
    if (workOrder.requestedById) setForm(prev => ({ ...prev, requestedById: prev.requestedById || workOrder.requestedById }))
    setMaterialType('')
    toast.success('Job route card BOM demand auto fetched')
  }

  useEffect(() => {
    if (!isEditMode || loading || editHydrated.current) return
    editHydrated.current = true
    let isMounted = true
    setEditLoading(true)
    api.get(`/indents/${editId}`)
      .then(({ data }) => {
        if (!isMounted) return
        const indent = data.data
        if (indent.status !== 'PENDING') {
          toast.error('Approved/Rejected indent edit nahi ho sakta. Pehle approval reopen karein.')
          navigate('/purchase/indent/approvals')
          return
        }
        setIndentType(indent.indentType || 'OPEN_INDENT')
        setRequestMode(indent.requestMode || 'BOTH_LEVEL')
        setForm({
          requestedById: indent.requestedById || '',
          dueDate: toDateInputValue(indent.dueDate),
          remarks: indent.remarks || '',
          orderId: indent.orderId || (indent.sourceReferenceType === 'SALES_ORDER' ? indent.sourceReferenceId || '' : ''),
          workOrderId: indent.indentType === 'PRODUCTION'
            ? (indent.orderId || indent.sourceReferenceId || '')
            : ''
        })
        const rows = (indent.items || []).map(line => {
          const material = materialById.get(line.itemId) || line.item || {}
          return applyItemDefaults(line.itemId, {
            ...emptyItem,
            itemId: line.itemId,
            stockInHand: Number(line.stockInHand || material.currentStock || 0),
            requestQty: roundQuantity(line.requestQty || 1),
            lastVendor: line.lastVendor || material.lastVendor || '',
            lastVendorCode: material.lastVendorCode || '',
            lastPurchaseDate: line.lastPurchaseDate || material.lastPurchaseDate || '',
            lastPrice: Number(line.lastPrice ?? material.lastPrice ?? 0),
            lastBillNo: material.lastBillNo || '',
            itemType: material.itemType || '',
            unitCode: material.unitCode || material.unit?.unitCode || '',
            remark: line.remark || ''
          })
        })
        setIndentItems(rows.length ? rows : [{ ...emptyItem }])
        const firstType = rows.find(row => row.itemType)?.itemType
        if (firstType) setMaterialType(firstType)
      })
      .catch(error => {
        toast.error(error.response?.data?.message || 'Indent edit data load nahi ho paya')
        navigate('/purchase/indent')
      })
      .finally(() => {
        if (isMounted) setEditLoading(false)
      })
    return () => { isMounted = false }
  }, [applyItemDefaults, editId, isEditMode, loading, materialById, navigate])

  useEffect(() => {
    if (isEditMode) return
    if (loading || stockPrefillApplied.current) return
    const source = searchParams.get('source')
    const itemId = searchParams.get('itemId')
    if (!source || !itemId || !materialById.has(itemId)) return

    stockPrefillApplied.current = true
    const suggestedQty = Number(searchParams.get('suggestedQty') || 1)
    const indentMode = String(searchParams.get('indentType') || '').toUpperCase()
    if (indentMode === 'PRODUCTION') setIndentType('PRODUCTION')
    else if (indentMode === 'AGAINST_ORDER') setIndentType('AGAINST_ORDER')
    else setIndentType('OPEN_INDENT')

    const material = materialById.get(itemId)
    if (material?.itemType) setMaterialType(material.itemType)
    setIndentItems([
      applyItemDefaults(itemId, {
        ...emptyItem,
        requestQty: Number.isFinite(suggestedQty) && suggestedQty > 0 ? roundQuantity(suggestedQty) : 1,
        remark: `Stock based indent: ${material?.itemCode || ''} ${material?.itemName || ''}`.trim()
      })
    ])
  }, [applyItemDefaults, isEditMode, loading, materialById, searchParams])

  useEffect(() => {
    if (isEditMode) return
    if (stockPrefillApplied.current || materialType) return
    const requestedType = resolveMaterialTypeValue(
      searchParams.get('materialType')
      || searchParams.get('itemType')
      || searchParams.get('category')
      || searchParams.get('type')
    )
    if (requestedType) setMaterialType(requestedType)
  }, [isEditMode, materialType, searchParams])

  const submit = async () => {
    if (!form.requestedById) {
      toast.error('Requester portfolio select karein')
      return
    }
    if (indentType === 'AGAINST_ORDER' && !form.orderId) {
      toast.error('Sales Order reference select karein')
      return
    }
    if (indentType === 'PRODUCTION' && !form.workOrderId) {
      toast.error('Job Route Card / Work Order reference select karein')
      return
    }
    if (indentType === 'PRODUCTION' && !selectedWorkOrder) {
      toast.error('Valid Job Route Card / Work Order master se select karein')
      return
    }
    if (indentItems.some(item => !item.itemId || Number(item.requestQty || 0) <= 0)) {
      toast.error('Har line me material aur valid demand quantity honi chahiye')
      return
    }
    const selectedItems = indentItems.map(item => item.itemId).filter(Boolean)
    if (selectedItems.length !== new Set(selectedItems).size) {
      toast.error('Same material do baar add nahi ho sakta. Usi line me demand qty badhayein.')
      return
    }

    const payloadItems = indentItems.map(item => ({
      itemId: item.itemId,
      requestQty: roundQuantity(item.requestQty || 0),
      remark: item.remark || ''
    }))

    const sourceReferenceType = indentType === 'AGAINST_ORDER'
      ? 'SALES_ORDER'
      : indentType === 'PRODUCTION'
        ? 'JOB_ROUTE_CARD'
        : null
    const sourceReferenceId = indentType === 'AGAINST_ORDER'
      ? form.orderId
      : indentType === 'PRODUCTION'
        ? form.workOrderId
        : null

    setSaving(true)
    const toastId = toast.loading(isEditMode ? 'Material Indent update ho raha hai...' : 'Material Indent dispatch ho raha hai...')
    try {
      const payload = {
        requestedById: form.requestedById,
        dueDate: form.dueDate,
        remarks: form.remarks,
        orderId: sourceReferenceId,
        indentType,
        requestMode,
        sourceReferenceType,
        sourceReferenceId,
        items: payloadItems
      }
      if (isEditMode) await api.put(`/indents/${editId}`, payload)
      else await api.post('/indents', payload)
      toast.success(isEditMode ? 'Material Indent updated successfully' : 'Material Indent dispatched successfully', { id: toastId })
      navigate('/purchase/indent')
    } catch (error) {
      toast.error(error.response?.data?.message || 'Material Indent save nahi hua', { id: toastId })
    } finally {
      setSaving(false)
    }
  }

  if (loading || editLoading) {
    return <div className="h-[60vh] flex items-center justify-center"><Spinner /></div>
  }

  return (
    <div className="record-page-shell">
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pb-6 pr-1">
        <div className="mx-auto max-w-[1480px] space-y-6 px-1">
        <PageHeader
          title={isEditMode ? 'Edit Material Indent' : 'Raise Material Indent'}
          subtitle="Purchase, internal store demand, sales order shortage, aur job route shortage ko ek hi screen se control karein."
          icon={<FilePlus size={28} className="text-blue-600" />}
          actions={(
            <>
              <button className="btn-secondary" style={{ order: 5 }} onClick={() => navigate('/purchase/indent')}>
                <ArrowLeft size={14} /> Back to Ledger
              </button>
              <button className="btn-primary min-w-[210px] shadow-xl shadow-blue-500/20" style={{ order: 50 }} onClick={submit} disabled={saving}>
                <Send size={16} className={saving ? 'animate-pulse' : ''} />
                {saving ? (isEditMode ? 'Updating...' : 'Dispatching...') : (isEditMode ? 'Update Requisition' : 'Dispatch Requisition')}
              </button>
            </>
          )}
        />

        {/* Indent Type & Fulfillment Mode Segmented Controls */}
        <div className="space-y-3 rounded-2xl border border-slate-200/50 bg-white/40 p-3 backdrop-blur-md dark:border-white/5 dark:bg-slate-900/40">
          {/* Indent Type Row */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-400">Indent Type:</span>
              <div className="grid w-full grid-cols-1 gap-1.5 rounded-xl bg-slate-100/80 p-1 dark:bg-white/5 md:grid-cols-3">
                {INDENT_TYPES.map(({ value, label }) => {
                  const isSelected = indentType === value;
                  let selectedBtnStyle = 'bg-white text-slate-900 dark:bg-[#0d121b] dark:text-white shadow-sm';
                  if (isSelected) {
                    if (value === 'OPEN_INDENT') selectedBtnStyle = 'bg-indigo-500 text-white shadow-md shadow-indigo-500/25';
                    else if (value === 'AGAINST_ORDER') selectedBtnStyle = 'bg-amber-500 text-white shadow-md shadow-amber-500/25';
                    else if (value === 'PRODUCTION') selectedBtnStyle = 'bg-emerald-500 text-white shadow-md shadow-emerald-500/25';
                  }
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => changeIndentType(value)}
                      className={`w-full rounded-lg px-3 py-1.5 text-center text-[10px] font-black uppercase tracking-wider transition-all duration-200 ${
                        isSelected 
                          ? selectedBtnStyle 
                          : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
          </div>

          {/* Divider */}
          <div className="h-px bg-slate-200/50 dark:bg-white/5" />

          {/* Fulfillment Mode Row */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-400">Fulfillment Mode:</span>
              <div className="grid w-full grid-cols-1 gap-1.5 rounded-xl bg-slate-100/80 p-1 dark:bg-white/5 md:grid-cols-3">
                {REQUEST_MODES.map(mode => {
                  const isSelected = requestMode === mode.value;
                  return (
                    <button
                      key={mode.value}
                      type="button"
                      onClick={() => setRequestMode(mode.value)}
                      className={`w-full rounded-lg px-3 py-1.5 text-center text-[10px] font-black uppercase tracking-wider transition-all duration-200 ${
                        isSelected
                          ? mode.activeClass
                          : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
          </div>
        </div>

        <div className="grid min-h-0 grid-cols-1 items-stretch gap-3 xl:h-[calc(100dvh-245px)] xl:grid-cols-[310px_minmax(0,1fr)]">
          <div className="flex min-h-0">
            <div className="flex h-full w-full flex-col rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-xl backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70">
              <h3 className="mb-3 flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                <Info size={14} className="text-blue-500 animate-pulse" /> Originator Context
              </h3>
              <div className="custom-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                <SearchableSelect
                  label="Requested By Portfolio *"
                  placeholder={currentEmployeeId ? 'Auto selected from login' : 'Search name or code...'}
                  options={employeeOptions}
                  value={form.requestedById}
                  onChange={value => {
                    if (currentEmployeeId) return
                    setForm(prev => ({ ...prev, requestedById: value }))
                  }}
                  disabled={Boolean(currentEmployeeId)}
                />

                <LockedTodayField
                  label="Request Date"
                  hint="System request date auto today rahegi; user edit nahi karega."
                />

                <CalendarPicker
                  label="Required Deployment Date"
                  value={form.dueDate}
                  onChange={value => setForm(prev => ({ ...prev, dueDate: value }))}
                />

                {indentType === 'AGAINST_ORDER' && (
                  <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
                    <SearchableSelect
                      label="Sales Order Reference *"
                      placeholder="Select sales order..."
                      options={salesOrderOptions}
                      value={form.orderId}
                      onChange={handleSalesOrderChange}
                    />
                    {selectedSalesOrder && (
                      <div className="mt-3 rounded-2xl border border-amber-500/20 bg-amber-500/[0.04] p-4">
                        <p className="text-[9px] font-black uppercase tracking-[0.25em] text-amber-500">Sales Order Demand</p>
                        <p className="mt-2 text-xs font-black uppercase text-slate-900 dark:text-white">
                          {selectedSalesOrder.productName}
                        </p>
                        <p className="mt-1 text-[11px] font-bold text-slate-500">
                          Qty: <span className="font-mono text-xs font-black text-amber-500">{Number(selectedSalesOrder.quantity || 0).toLocaleString('en-IN')}</span> required
                        </p>
                      </div>
                    )}
                  </motion.div>
                )}

                {indentType === 'PRODUCTION' && (
                  <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
                    <SearchableSelect
                      label="Job Route Card / Work Order *"
                      placeholder="Select production reference..."
                      options={workOrderOptions}
                      value={form.workOrderId}
                      onChange={handleWorkOrderChange}
                      forceBelow
                    />
                    {selectedWorkOrder && (
                      <div className="mt-3 rounded-2xl border border-cyan-500/20 bg-cyan-500/[0.04] p-4">
                        <p className="text-[9px] font-black uppercase tracking-[0.25em] text-cyan-500">Production Demand</p>
                        <p className="mt-2 text-xs font-black uppercase text-slate-900 dark:text-white">
                          {selectedWorkOrder.woNo} - {selectedWorkOrder.bom?.productName || 'Formula'}
                        </p>
                        <p className="mt-1 text-[11px] font-bold text-slate-500">
                          Planned Qty: <span className="font-mono text-xs font-black text-cyan-500">{Number(selectedWorkOrder.plannedQty || 0).toLocaleString('en-IN')}</span>
                        </p>
                      </div>
                    )}
                  </motion.div>
                )}

                <div>
                  <label className="label text-[10px] font-black uppercase tracking-widest text-slate-400">Acquisition Rationale</label>
                  <textarea
                    className="input-field mt-1.5 resize-none custom-scrollbar"
                    rows={2}
                    value={form.remarks}
                    onChange={event => setForm(prev => ({ ...prev, remarks: event.target.value }))}
                    placeholder="Briefly state why this material is being requested..."
                  />
                </div>
              </div>
            </div>

          </div>

          <div className="flex min-w-0 min-h-0">
            <div className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl dark:border-white/5 dark:bg-slate-900">
              <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/60 p-4 dark:border-white/5 dark:bg-white/[0.02] md:flex-row md:items-center md:justify-between">
                <div>
                  <h3 className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                    <Package size={14} className="text-blue-500" /> Material Specification Breakdown
                  </h3>
                  <p className="mt-1 text-[11px] font-bold text-slate-400 dark:text-slate-500">
                    Specify raw material requirements, quantities, and optional internal comments below.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => appendRows(5)}
                    className="inline-flex items-center gap-2 rounded-xl border border-blue-500/20 bg-blue-600/5 px-4 py-2.5 text-[10px] font-black uppercase tracking-widest text-blue-600 transition-all hover:bg-blue-600 hover:text-white hover:shadow-lg hover:shadow-blue-500/10 active:scale-95"
                  >
                    <Plus size={12} /> Add 5 Rows
                  </button>
                  <button
                    type="button"
                    onClick={addRow}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-[10px] font-black uppercase tracking-widest text-white transition-all hover:bg-blue-500 hover:shadow-lg hover:shadow-blue-500/15 active:scale-95"
                  >
                    <Plus size={12} /> Append SKU
                  </button>
                </div>
              </div>

              <div className="grid gap-3 border-b border-slate-100 bg-slate-50/30 px-4 py-3 dark:border-white/5 dark:bg-white/[0.01] xl:grid-cols-[320px_minmax(0,1fr)] xl:items-end">
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3 px-1">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Category Filter</p>
                    <p className="text-[10px] font-bold text-slate-400">
                      Pool: <span className="font-mono font-black text-slate-700 dark:text-slate-350">{filteredMaterials.length} SKUs</span> available
                    </p>
                  </div>
                  <SearchableSelect
                    placeholder="Select material category..."
                    options={MATERIAL_TYPES.map(type => ({ value: type.value, label: type.label }))}
                    value={materialType}
                    onChange={setMaterialType}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-indigo-500/10 bg-gradient-to-br from-indigo-500/[0.03] to-blue-500/[0.03] px-4 py-3 dark:border-indigo-500/5">
                    <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Total Demand Lines</p>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-xl font-black text-indigo-600 dark:text-indigo-400">{indentItems.length}</span>
                      <span className="text-[9px] font-bold text-slate-400">SKUs Listed</span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-violet-500/10 bg-gradient-to-br from-violet-500/[0.03] to-fuchsia-500/[0.03] px-4 py-3 dark:border-violet-500/5">
                    <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Total Demand Qty</p>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-xl font-black text-violet-600 dark:text-violet-400">
                        {formatQuantity(indentItems.reduce((sum, item) => sum + Number(item.requestQty || 0), 0))}
                      </span>
                      <span className="text-[9px] font-bold text-slate-400">Units Requested</span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-amber-500/15 bg-gradient-to-br from-amber-500/[0.03] to-orange-500/[0.03] px-4 py-3 dark:border-amber-500/5">
                    <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Shortage Estimate</p>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-xl font-black text-amber-500">
                        {formatQuantity(indentItems.reduce((sum, item) => sum + Math.max(0, Number(item.requestQty || 0) - Number(item.stockInHand || 0)), 0))}
                      </span>
                      <span className="text-[9px] font-bold text-slate-400">Procure Estimate</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="custom-scrollbar min-h-0 flex-1 overflow-auto">
                <table className="w-full min-w-[1040px] table-fixed border-collapse">
                  <thead>
                    <tr className="sticky top-0 z-20 border-b border-slate-100 bg-slate-50/95 text-slate-400 backdrop-blur-xl dark:border-white/5 dark:bg-[#101620]/95">
                      <th className="w-[38%] py-3 px-4 text-left text-[9px] font-black uppercase tracking-[0.18em]">Item Portfolio</th>
                      <th className="w-[10%] py-3 px-2 text-center text-[9px] font-black uppercase tracking-[0.18em]">Stock</th>
                      <th className="w-[10%] py-3 px-2 text-center text-[9px] font-black uppercase tracking-[0.18em]">Demand</th>
                      <th className="w-[14%] py-3 px-2 text-left text-[9px] font-black uppercase tracking-[0.18em]">Last Purchase</th>
                      <th className="w-[14%] py-3 px-2 text-left text-[9px] font-black uppercase tracking-[0.18em]">Last Vendor</th>
                      <th className="w-[9%] py-3 px-2 text-right text-[9px] font-black uppercase tracking-[0.18em]">Rate</th>
                      <th className="w-[5%] py-3 px-2 text-center text-[9px] font-black uppercase tracking-[0.18em]">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    <AnimatePresence>
                      {indentItems.map((row, index) => {
                        const isStockLow = Number(row.stockInHand || 0) <= 0;
                        return (
                          <motion.tr
                            key={`${row.itemId || 'line'}-${index}`}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, x: -16 }}
                            className="group align-top transition-all duration-200 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                          >
                            <td className="py-2.5 px-4">
                              <div className="min-w-0">
                                <SearchableSelect
                                  placeholder="Identify material..."
                                  options={itemOptionsForRow(index)}
                                  value={row.itemId}
                                  onChange={value => updateItem(index, 'itemId', value)}
                                />
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <div className={`inline-flex h-10 w-[82px] flex-col items-center justify-center rounded-xl border px-2 py-1 ${
                                isStockLow 
                                  ? 'border-amber-500/25 bg-amber-500/[0.04] text-amber-500' 
                                  : 'border-cyan-500/25 bg-cyan-500/[0.04] text-cyan-500'
                              }`}>
                                <span className="text-xs font-black font-mono">{formatQuantity(row.stockInHand)}</span>
                                <span className="mt-0.5 text-[8px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">{row.unitCode || 'Units'}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <input
                                type="text"
                                inputMode="decimal"
                                className="h-10 w-[82px] rounded-xl border border-slate-200 bg-white px-2 py-1 text-center text-xs font-black text-slate-800 shadow-sm outline-none transition-all focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-white/10 dark:bg-[#0d121b] dark:text-slate-100 dark:focus:border-cyan-300/55 dark:focus:ring-cyan-300/10"
                                value={row.requestQty}
                                onChange={event => updateItem(index, 'requestQty', event.target.value)}
                                onBlur={() => updateItem(index, 'requestQty', normalizeQuantityInput(row.requestQty))}
                              />
                            </td>
                            <td className="py-2.5 px-2">
                              <p className="text-[11px] font-black uppercase text-slate-800 dark:text-slate-200">{formatDate(row.lastPurchaseDate)}</p>
                              <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-slate-400/80">{row.lastBillNo || 'No bill'}</p>
                            </td>
                            <td className="py-2.5 px-2">
                              <p className="text-[11px] font-black uppercase text-slate-800 dark:text-slate-200 truncate max-w-[140px]">{row.lastVendor || 'No vendor'}</p>
                              <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-slate-400/80">{row.lastVendorCode || 'System locked'}</p>
                            </td>
                            <td className="py-2.5 px-2 text-right">
                              <p className="text-[11px] font-black font-mono text-slate-900 dark:text-slate-100">{formatCurrency(row.lastPrice)}</p>
                              <p className="mt-1 text-[8px] font-bold uppercase tracking-wider text-slate-400/70">Read only</p>
                            </td>
                            <td className="py-2.5 px-2 text-center align-middle">
                              <button
                                type="button"
                                onClick={() => removeRow(index)}
                                disabled={indentItems.length <= 1}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-transparent text-slate-400 transition-all hover:border-rose-500/20 hover:bg-rose-500/10 hover:text-rose-500 disabled:cursor-not-allowed disabled:opacity-35 active:scale-95"
                                title="Remove item"
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </motion.tr>
                        );
                      })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  </div>
  )
}
