const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const normalizeBoolean = (value, fallback = true) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['yes', 'true', '1', 'y'].includes(normalized)) return true;
    if (['no', 'false', '0', 'n'].includes(normalized)) return false;
  }
  return fallback;
};

const allowedItemTypes = new Set([
  'RAW_MATERIAL',
  'SEMI_FINISHED',
  'FINISHED',
  'CONSUMABLE',
  'FIXED_ASSET',
  'TOOLS_FIXTURES',
  'MEASUREMENT_INSTRUMENT',
  'SERVICE_ITEM',
  'PACKING_MATERIAL',
  'REPAIR_MAINTENANCE',
  'CNC_TOOLING',
  'VMC_TOOLING',
  'TOOLING',
  'WASTAGE_SCRAP'
]);

const itemTypeAliases = {
  FINISHED_GOOD: 'FINISHED',
  FINISHED_GOODS: 'FINISHED',
  RAW: 'RAW_MATERIAL',
  RAW_MATERIALS: 'RAW_MATERIAL',
  SEMI_FINISHED_GOOD: 'SEMI_FINISHED',
  SEMI_FINISHED_GOODS: 'SEMI_FINISHED',
  FIXED_ASSETS: 'FIXED_ASSET',
  TOOL_FIXTURE: 'TOOLS_FIXTURES',
  TOOL_FIXTURES: 'TOOLS_FIXTURES',
  MEASUREMENT_INSTRUMENTS: 'MEASUREMENT_INSTRUMENT',
  SERVICE_ITEMS: 'SERVICE_ITEM',
  PACKING_MATERIALS: 'PACKING_MATERIAL',
  REPAIR_AND_MAINTENANCE: 'REPAIR_MAINTENANCE',
  REPAIR_MAINTENANCE_ITEMS: 'REPAIR_MAINTENANCE',
  CNC_TOOL: 'CNC_TOOLING',
  VMC_TOOL: 'VMC_TOOLING',
  WASTAGE: 'WASTAGE_SCRAP',
  SCRAP: 'WASTAGE_SCRAP'
};

const normalizeItemType = (value) => {
  const normalized = String(value || '')
    .trim()
    .toUpperCase()
    .replace(/&/g, ' AND ')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return itemTypeAliases[normalized] || normalized;
};

const pickFirst = (...values) => values.find(value => value !== undefined && value !== null && String(value).trim() !== '');

const toNumber = (value, fallback = 0) => {
  const parsed = Number(String(value ?? '').replace(/[,\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : fallback;
};

const resolveUnitId = async (body = {}, existing = {}) => {
  if (body.unitId) return body.unitId;
  const unitText = pickFirst(body.unitCode, body.unit, body.uom, body.unitName);
  if (!unitText) return existing.unitId;
  const text = String(unitText).trim();
  const unit = await prisma.unitOfMeasurement.findFirst({
    where: {
      OR: [
        { unitCode: { equals: text, mode: 'insensitive' } },
        { unitName: { equals: text, mode: 'insensitive' } }
      ]
    }
  });
  return unit?.id || existing.unitId;
};

const resolveGstId = async (body = {}, existing = {}) => {
  if (Object.prototype.hasOwnProperty.call(body, 'gstId')) return body.gstId || existing.gstId || null;

  const hsnCode = pickFirst(body.hsnCode, body.itemHsnCode, body.gstCode);
  const hsnName = pickFirst(body.hsnName, body.itemHsnName, body.gstName);
  const rateValue = pickFirst(body.igstRate, body.gstRate, body.rate);

  if (hsnCode || hsnName) {
    const normalizedHsnCode = hsnCode ? String(hsnCode).trim() : '';
    const normalizedHsnName = hsnName ? String(hsnName).trim() : '';

    const existingGst = normalizedHsnName
      ? await prisma.gSTRate.findFirst({
        where: { hsnName: { equals: normalizedHsnName, mode: 'insensitive' } },
        orderBy: { createdAt: 'desc' }
      })
      : await prisma.gSTRate.findFirst({
        where: { hsnCode: { equals: normalizedHsnCode, mode: 'insensitive' } },
        orderBy: { createdAt: 'desc' }
      });
    if (existingGst) return existingGst.id;

    const igstRate = toNumber(rateValue, 18);
    const sgstRate = toNumber(body.sgstRate, igstRate / 2);
    const cgstRate = toNumber(body.cgstRate, igstRate / 2);
    const created = await prisma.gSTRate.create({
      data: {
        type: 'IGST',
        rateName: String(normalizedHsnName || normalizedHsnCode).trim(),
        rate: igstRate,
        hsnCode: normalizedHsnCode || null,
        hsnName: normalizedHsnName || null,
        sgstRate,
        cgstRate,
        igstRate,
        status: String(body.status || 'Active').trim() || 'Active'
      }
    });
    return created.id;
  }

  if (existing.gstId) return existing.gstId;
  const defaultGst = await prisma.gSTRate.findFirst({
    where: {
      OR: [
        { igstRate: 18 },
        { rate: 18 },
        { status: { equals: 'Active', mode: 'insensitive' } }
      ]
    },
    orderBy: { createdAt: 'desc' }
  });
  return defaultGst?.id || null;
};

const buildItemPayload = async (body = {}, existing = {}) => {
  const itemType = normalizeItemType(body.itemType || existing.itemType);
  const unitId = await resolveUnitId(body, existing);
  const gstId = await resolveGstId(body, existing);

  return {
    itemCode: pickFirst(body.itemCode, body.code, body.sku, existing.itemCode),
    itemName: pickFirst(body.itemName, body.name, existing.itemName),
    itemType,
    unitId,
    gstId,
    description: pickFirst(body.description, existing.description) || null,
    minStockLevel: toNumber(body.minStockLevel ?? body.minimumStock, existing.minStockLevel || 0),
    maxStockLevel: toNumber(body.maxStockLevel ?? body.maximumStock, existing.maxStockLevel || 0),
    batchNumberEnabled: normalizeBoolean(body.batchNumberEnabled ?? body.batchRequired, existing.batchNumberEnabled ?? true),
    defaultBatchNo: pickFirst(body.defaultBatchNo, body.batchNo, body.batchNumber, existing.defaultBatchNo) || null,
    imageUrl: pickFirst(body.imageUrl, body.image, existing.imageUrl) || null
  };
};

const generateItemCode = async (itemType) => {
  const prefixMap = {
    RAW_MATERIAL: 'RM',
    SEMI_FINISHED: 'SF',
    FINISHED: 'FG',
    CONSUMABLE: 'CO',
    FIXED_ASSET: 'FA',
    TOOLS_FIXTURES: 'TF',
    MEASUREMENT_INSTRUMENT: 'MI',
    SERVICE_ITEM: 'SV',
    PACKING_MATERIAL: 'PM',
    REPAIR_MAINTENANCE: 'RMN',
    CNC_TOOLING: 'CNC',
    VMC_TOOLING: 'VMC',
    TOOLING: 'TL',
    WASTAGE_SCRAP: 'WS'
  };
  const prefix = prefixMap[itemType];
  if (!prefix) return null;

  const last = await prisma.item.findFirst({
    where: { itemCode: { startsWith: prefix } },
    orderBy: { createdAt: 'desc' }
  });
  if (!last) return `${prefix}-001`;
  const match = String(last.itemCode || '').match(/(\d+)$/);
  const num = match ? Number(match[1]) + 1 : 1;
  return `${prefix}-${String(num).padStart(3, '0')}`;
};

// GET /api/items
const getItems = async (req, res) => {
  try {
    const { type } = req.query;
    const items = await prisma.item.findMany({
      where: type ? { itemType: type } : {},
      include: { unit: true, gst: true },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, data: items });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/items
const createItem = async (req, res) => {
  try {
    const itemType = normalizeItemType(req.body.itemType);
    if (!allowedItemTypes.has(itemType)) return res.status(400).json({ success: false, message: 'Valid item type is required' });

    let code = pickFirst(req.body.itemCode, req.body.code, req.body.sku);
    if (!code) code = await generateItemCode(itemType);
    if (!code) return res.status(400).json({ success: false, message: 'Item code required for this item type' });

    const exists = await prisma.item.findUnique({ where: { itemCode: code } });
    if (exists) return res.status(400).json({ success: false, message: 'Item code already exists' });

    const payload = await buildItemPayload({ ...req.body, itemType, itemCode: code });
    if (!payload.itemName) return res.status(400).json({ success: false, message: 'Item name is required' });
    if (!payload.unitId) return res.status(400).json({ success: false, message: 'Valid unit is required. Use Unit Code or Unit Name from Units of Measurement.' });

    const item = await prisma.item.create({
      data: payload,
      include: { unit: true, gst: true }
    });
    res.status(201).json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/items/:id
const updateItem = async (req, res) => {
  try {
    const existing = await prisma.item.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Item not found' });

    const payload = await buildItemPayload(req.body, existing);
    if (!allowedItemTypes.has(payload.itemType)) return res.status(400).json({ success: false, message: 'Valid item type is required' });
    if (!payload.itemName) return res.status(400).json({ success: false, message: 'Item name is required' });
    if (!payload.unitId) return res.status(400).json({ success: false, message: 'Valid unit is required. Use Unit Code or Unit Name from Units of Measurement.' });

    const item = await prisma.item.update({
      where: { id: req.params.id },
      data: payload,
      include: { unit: true, gst: true }
    });
    res.json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE /api/items/:id
const deleteItem = async (req, res) => {
  try {
    await prisma.item.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Item deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getItems, createItem, updateItem, deleteItem };
