export const MATERIAL_PRESETS = [
  { name: 'NITRILE', density: 1.5 },
  { name: 'FVMQ', density: 1.65 },
  { name: 'FKM', density: 2.0 },
  { name: 'VITON', density: 2.0 },
  { name: 'SILICONE', density: 1.5 },
  { name: 'EPDM', density: 0.8 },
  { name: 'NBR/NEOPRENE', density: 1.25 },
  { name: 'CORK', density: 0.95 },
  { name: 'AIRCELL', density: 0.08 },
]

export const FORMULA_OPTIONS = [
  { value: 'C_OIL_GAUGE', label: 'Sheet / Rectangle', hint: 'L x W x thickness' },
  { value: 'B_OD_OD', label: 'Square Sheet', hint: 'Side x Side x thickness' },
  { value: 'A_OD_ID', label: 'Round Gasket / Washer', hint: 'pi/4 x (OD2 - ID2) x thickness' },
  { value: 'D_FRAME', label: 'Rectangle Frame', hint: 'Outer area - inner area, using border width' },
  { value: 'E_CORD', label: 'Cord / Tube', hint: 'pi/4 x (OD2 - ID2) x length' },
  { value: 'F_ORING', label: 'O-Ring', hint: 'cross-section area x centre-line circumference' },
  { value: 'G_MANUAL', label: 'Manual Area', hint: 'Area x thickness' },
]

export const FORMULA_FIELD_CONFIG = {
  C_OIL_GAUGE: { title: 'Sheet / Rectangle', fields: [
    { key: 'dim1', label: 'Length', suffix: 'mm', placeholder: '900' },
    { key: 'dim2', label: 'Width', suffix: 'mm', placeholder: '900' },
    { key: 'thickness', label: 'Thickness', suffix: 'mm', placeholder: '6' },
    { key: 'qty', label: 'Qty', suffix: 'pcs', placeholder: '1' },
  ] },
  B_OD_OD: { title: 'Square Sheet', fields: [
    { key: 'dim1', label: 'Side', suffix: 'mm', placeholder: '900' },
    { key: 'thickness', label: 'Thickness', suffix: 'mm', placeholder: '6' },
    { key: 'qty', label: 'Qty', suffix: 'pcs', placeholder: '1' },
  ] },
  A_OD_ID: { title: 'Round Gasket / Washer', fields: [
    { key: 'dim1', label: 'OD', suffix: 'mm', placeholder: '120' },
    { key: 'dim2', label: 'ID', suffix: 'mm', placeholder: '60' },
    { key: 'thickness', label: 'Thickness', suffix: 'mm', placeholder: '3' },
    { key: 'qty', label: 'Qty', suffix: 'pcs', placeholder: '1' },
  ] },
  D_FRAME: { title: 'Rectangle Frame', fields: [
    { key: 'dim1', label: 'Outer Length', suffix: 'mm', placeholder: '900' },
    { key: 'dim2', label: 'Outer Width', suffix: 'mm', placeholder: '600' },
    { key: 'dim3', label: 'Border Width', suffix: 'mm', placeholder: '25' },
    { key: 'thickness', label: 'Thickness', suffix: 'mm', placeholder: '6' },
    { key: 'qty', label: 'Qty', suffix: 'pcs', placeholder: '1' },
  ] },
  E_CORD: { title: 'Cord / Tube', fields: [
    { key: 'dim1', label: 'OD', suffix: 'mm', placeholder: '12' },
    { key: 'dim2', label: 'ID', suffix: 'mm', placeholder: '0 for solid' },
    { key: 'length', label: 'Length', suffix: 'mm', placeholder: '1000' },
    { key: 'qty', label: 'Qty', suffix: 'pcs', placeholder: '1' },
  ] },
  F_ORING: { title: 'O-Ring', fields: [
    { key: 'dim1', label: 'Inner Dia', suffix: 'mm', placeholder: '100' },
    { key: 'dim2', label: 'Section Dia', suffix: 'mm', placeholder: '5' },
    { key: 'qty', label: 'Qty', suffix: 'pcs', placeholder: '1' },
  ] },
  G_MANUAL: { title: 'Manual Area', fields: [
    { key: 'dim1', label: 'Area', suffix: 'mm2', placeholder: '810000' },
    { key: 'thickness', label: 'Thickness', suffix: 'mm', placeholder: '6' },
    { key: 'qty', label: 'Qty', suffix: 'pcs', placeholder: '1' },
  ] },
}

export const DEPARTMENT_CONFIG = {
  RUBBER: {
    label: 'Rubber Department',
    defaultMaterial: 'NITRILE',
    materials: ['NITRILE', 'FVMQ', 'FKM', 'VITON', 'SILICONE', 'EPDM', 'NBR/NEOPRENE'],
    formulas: ['C_OIL_GAUGE', 'B_OD_OD', 'A_OD_ID', 'D_FRAME', 'E_CORD', 'F_ORING', 'G_MANUAL'],
    description: 'Rubber gasket, cord, O-ring, frame, and washer weight calculations',
  },
  CORK: {
    label: 'Cork Department',
    defaultMaterial: 'CORK',
    materials: ['CORK'],
    formulas: ['C_OIL_GAUGE', 'B_OD_OD', 'A_OD_ID', 'D_FRAME', 'G_MANUAL'],
    description: 'Cork sheet and gasket weight plus set costing',
  },
  AIRCELL: {
    label: 'Aircell Department',
    defaultMaterial: 'AIRCELL',
    materials: ['AIRCELL'],
    formulas: ['C_OIL_GAUGE', 'D_FRAME', 'G_MANUAL'],
    description: 'Aircell panel, conservator frame, and area-based sheet calculations',
  },
}

const PI = 3.14

const numberValue = (value, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const round = (value, digits = 4) => {
  const factor = 10 ** digits
  return Math.round((Number(value) || 0) * factor) / factor
}

const clearUnusedFields = (line) => {
  const config = FORMULA_FIELD_CONFIG[String(line.formulaType || 'C_OIL_GAUGE').toUpperCase()]
  const used = new Set((config?.fields || []).map(field => field.key))
  return {
    ...line,
    dim1: used.has('dim1') ? line.dim1 : '',
    dim2: used.has('dim2') ? line.dim2 : '',
    dim3: used.has('dim3') ? line.dim3 : '',
    thickness: used.has('thickness') ? line.thickness : '',
    length: used.has('length') ? line.length : '',
    qty: used.has('qty') ? (line.qty || 1) : '',
  }
}

export const blankLine = () => ({
  formulaType: 'C_OIL_GAUGE',
  description: '',
  dim1: '',
  dim2: '',
  dim3: '',
  thickness: '',
  length: '',
  qty: 1,
})

export const blankCostingJob = () => ({
  drawingNo: '',
  departmentType: 'RUBBER',
  projectName: '',
  purchaseOrderId: '',
  purchaseOrderNo: '',
  salesOrderId: '',
  salesOrderNo: '',
  sourceItemId: '',
  sourceItemCode: '',
  sourceItemName: '',
  materialName: 'NITRILE',
  density: 1.5,
  sheetLength: 900,
  sheetWidth: 600,
  sheetThickness: 8,
  sheetCostPerSheet: 0,
  packagingCost: 0,
  wastagePct: 0,
  profitPct: 0,
  designPct: 0,
  holesPct: 0,
  rejectionPct: 0,
  notes: '',
  items: [blankLine()],
})

export const toEditorState = (job) => ({
  drawingNo: job.drawingNo || '',
  departmentType: job.departmentType || 'RUBBER',
  projectName: job.projectName || '',
  purchaseOrderId: job.purchaseOrderId || '',
  purchaseOrderNo: job.purchaseOrderNo || '',
  salesOrderId: job.salesOrderId || '',
  salesOrderNo: job.salesOrderNo || '',
  sourceItemId: job.sourceItemId || '',
  sourceItemCode: job.sourceItemCode || '',
  sourceItemName: job.sourceItemName || '',
  materialName: job.materialName || 'NITRILE',
  density: job.density ?? 1.5,
  sheetLength: job.sheetLength ?? 900,
  sheetWidth: job.sheetWidth ?? 600,
  sheetThickness: job.sheetThickness ?? 8,
  sheetCostPerSheet: job.sheetCostPerSheet ?? 0,
  packagingCost: job.packagingCost ?? 0,
  wastagePct: job.wastagePct ?? 0,
  profitPct: job.profitPct ?? 0,
  designPct: job.designPct ?? 0,
  holesPct: job.holesPct ?? 0,
  rejectionPct: job.rejectionPct ?? 0,
  notes: job.notes || '',
  items: Array.isArray(job.items) && job.items.length
    ? job.items.map((item) => ({
        formulaType: item.formulaType || 'C_OIL_GAUGE',
        description: item.description || '',
        dim1: item.dim1 ?? '',
        dim2: item.dim2 ?? '',
        dim3: item.dim3 ?? '',
        thickness: item.thickness ?? '',
        length: item.length ?? '',
        qty: item.qty ?? 1,
      })).map(clearUnusedFields)
    : [blankLine()],
})

export const normalizeLineForFormula = (line = {}, formulaType = line.formulaType) => clearUnusedFields({
  ...line,
  formulaType: formulaType || 'C_OIL_GAUGE',
})

export const getPresetDensity = (materialName) => {
  const material = MATERIAL_PRESETS.find((entry) => entry.name === materialName)
  return material?.density ?? null
}

export const getDepartmentConfig = (departmentType = 'RUBBER') =>
  DEPARTMENT_CONFIG[String(departmentType || 'RUBBER').toUpperCase()] || DEPARTMENT_CONFIG.RUBBER

export const computeLineMetrics = (line = {}, density = 0) => {
  const formulaType = String(line.formulaType || 'C_OIL_GAUGE').toUpperCase()
  const dim1 = numberValue(line.dim1)
  const dim2 = numberValue(line.dim2)
  const dim3 = numberValue(line.dim3)
  const thickness = numberValue(line.thickness)
  const length = numberValue(line.length)
  const qty = Math.max(numberValue(line.qty, 1), 0)

  let area = 0
  let areaWithQty = 0
  let volume = 0

  switch (formulaType) {
    case 'A_OD_ID':
      area = (PI / 4) * ((dim1 ** 2) - (dim2 ** 2))
      area = Math.max(area, 0)
      areaWithQty = area * qty
      volume = areaWithQty * thickness
      break
    case 'B_OD_OD':
      area = dim1 * dim1
      areaWithQty = area * qty
      volume = areaWithQty * thickness
      break
    case 'C_OIL_GAUGE':
      area = dim1 * dim2
      areaWithQty = area * qty
      volume = areaWithQty * thickness
      break
    case 'D_FRAME':
      {
        const border = Math.max(dim3, 0)
        const innerLength = Math.max(dim1 - (2 * border), 0)
        const innerWidth = Math.max(dim2 - (2 * border), 0)
        area = Math.max((dim1 * dim2) - (innerLength * innerWidth), 0)
      }
      areaWithQty = area * qty
      volume = areaWithQty * thickness
      break
    case 'E_CORD':
      area = (PI / 4) * ((dim1 ** 2) - (dim2 ** 2))
      area = Math.max(area, 0)
      areaWithQty = area * qty
      volume = areaWithQty * length
      break
    case 'F_ORING': {
      const crossSectionArea = (PI / 4) * (dim2 ** 2)
      const centreLineDia = dim1 + dim2
      area = crossSectionArea
      areaWithQty = area * qty
      volume = crossSectionArea * (PI * centreLineDia) * qty
      break
    }
    case 'G_MANUAL':
      area = dim1
      areaWithQty = area * qty
      volume = areaWithQty * thickness
      break
    default:
      area = 0
      areaWithQty = 0
      volume = 0
  }

  const weight = volume * numberValue(density) / 1000000

  return {
    ...line,
    formulaType,
    area: round(area),
    areaWithQty: round(areaWithQty),
    volume: round(volume),
    weight: round(weight, 6),
  }
}

export const calculateCostingSummary = (job) => {
  const density = numberValue(job.density)
  const computedItems = (job.items || []).map((item) => computeLineMetrics(item, density))
  const activeItems = computedItems.filter((item) => item.volume > 0 || item.areaWithQty > 0)

  const totalArea = activeItems.reduce((sum, item) => sum + item.areaWithQty, 0)
  const totalVolume = activeItems.reduce((sum, item) => sum + item.volume, 0)
  const totalWeight = activeItems.reduce((sum, item) => sum + item.weight, 0)
  const sheetLength = numberValue(job.sheetLength, 900)
  const sheetWidth = numberValue(job.sheetWidth, 600)
  const sheetThickness = numberValue(job.sheetThickness, 8)
  const sheetCostPerSheet = numberValue(job.sheetCostPerSheet)
  const packagingCost = numberValue(job.packagingCost)
  const wastagePct = numberValue(job.wastagePct)
  const profitPct = numberValue(job.profitPct)
  const designPct = numberValue(job.designPct)
  const holesPct = numberValue(job.holesPct)
  const rejectionPct = numberValue(job.rejectionPct)

  const capacityVolume = sheetLength * sheetWidth * sheetThickness
  const baseSheets = capacityVolume > 0 ? Math.ceil(totalVolume / capacityVolume) : 0
  const addonSheets = baseSheets * (wastagePct + profitPct + designPct + holesPct + rejectionPct)
  const totalSheets = baseSheets + addonSheets
  const utilizationPct = baseSheets > 0 && capacityVolume > 0
    ? (totalVolume / (baseSheets * capacityVolume)) * 100
    : 0
  const baseMaterialCost = baseSheets * sheetCostPerSheet
  const addonCost = baseMaterialCost * (wastagePct + profitPct + designPct + holesPct + rejectionPct)
  const totalSetCost = baseMaterialCost + addonCost + packagingCost

  return {
    items: activeItems,
    totals: {
      totalArea: round(totalArea, 2),
      totalVolume: round(totalVolume, 2),
      totalWeight: round(totalWeight, 4),
      totalLineItems: activeItems.length,
      baseSheets: round(baseSheets, 2),
      addonSheets: round(addonSheets, 2),
      totalSheets: round(totalSheets, 2),
      utilizationPct: round(utilizationPct, 2),
      baseMaterialCost: round(baseMaterialCost, 2),
      addonCost: round(addonCost, 2),
      totalSetCost: round(totalSetCost, 2),
    },
  }
}
