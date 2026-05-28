const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect } = require('../middleware/auth');
const prisma = new PrismaClient();

router.use(protect);

const STORE_TYPES = new Set([
  'RAW_MATERIAL',
  'SEMI_FINISHED_1',
  'FINISHED',
  'FLOOR',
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
const STORE_TYPE_ALIASES = {
  RAW: 'RAW_MATERIAL',
  RAW_MATERIAL_STORE: 'RAW_MATERIAL',
  RAW_MATERIAL_REPOSITORY: 'RAW_MATERIAL',
  RAW_MATERIAL_ARTIFACTS: 'RAW_MATERIAL',
  SEMI_FINISHED: 'SEMI_FINISHED_1',
  SEMIFINISHED: 'SEMI_FINISHED_1',
  SEMI_FINISHED_STORE: 'SEMI_FINISHED_1',
  SEMI_FINISHED_ARTIFACTS: 'SEMI_FINISHED_1',
  SEMI_FINISHED_2: 'SEMI_FINISHED_1',
  FINISHED_GOODS: 'FINISHED',
  FINISHED_GOODS_STORE: 'FINISHED',
  FINISHED_STORE: 'FINISHED',
  FINISHED_GOODS_ARTIFACTS: 'FINISHED',
  FINISHED_ARTIFACTS: 'FINISHED',
  SHOP_FLOOR: 'FLOOR',
  SHOP_FLOOR_LOCATION: 'FLOOR',
  FLOOR_LOCATION: 'FLOOR',
  CONSUMABLES: 'CONSUMABLE',
  CONSUMABLE_ITEMS: 'CONSUMABLE',
  CONSUMABLE_ARTIFACTS: 'CONSUMABLE',
  FIXED_ASSETS: 'FIXED_ASSET',
  FIXED_ASSET_ARTIFACTS: 'FIXED_ASSET',
  TOOLS_FIXTURE: 'TOOLS_FIXTURES',
  TOOL_FIXTURE: 'TOOLS_FIXTURES',
  TOOLS_AND_FIXTURES: 'TOOLS_FIXTURES',
  TOOLS_FIXTURES_ARTIFACTS: 'TOOLS_FIXTURES',
  MEASUREMENT_INSTRUMENTS: 'MEASUREMENT_INSTRUMENT',
  MEASUREMENT_INSTRUMENT_ARTIFACTS: 'MEASUREMENT_INSTRUMENT',
  SERVICE_ITEMS: 'SERVICE_ITEM',
  SERVICE_ITEM_ARTIFACTS: 'SERVICE_ITEM',
  PACKING_MATERIALS: 'PACKING_MATERIAL',
  PACKING_MATERIAL_ARTIFACTS: 'PACKING_MATERIAL',
  REPAIR_AND_MAINTENANCE: 'REPAIR_MAINTENANCE',
  REPAIR_MAINTENANCE_ITEMS: 'REPAIR_MAINTENANCE',
  REPAIR_MAINTENANCE_ARTIFACTS: 'REPAIR_MAINTENANCE',
  CNC_TOOL: 'CNC_TOOLING',
  CNC_TOOLING_ARTIFACTS: 'CNC_TOOLING',
  VMC_TOOL: 'VMC_TOOLING',
  VMC_TOOLING_ARTIFACTS: 'VMC_TOOLING',
  TOOLING_ARTIFACTS: 'TOOLING',
  WASTAGE: 'WASTAGE_SCRAP',
  SCRAP: 'WASTAGE_SCRAP',
  WASTAGE_SCRAP_ARTIFACTS: 'WASTAGE_SCRAP'
};
const STORE_CODE_PREFIX = {
  RAW_MATERIAL: 'RM',
  SEMI_FINISHED_1: 'SF',
  FINISHED: 'FG',
  FLOOR: 'FL',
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

const normalizeStoreType = (value, fallback = 'RAW_MATERIAL') => {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  const type = String(value || '')
    .trim()
    .toUpperCase()
    .replace(/&/g, ' AND ')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const normalized = STORE_TYPE_ALIASES[type] || type;
  if (STORE_TYPES.has(normalized)) return normalized;

  const error = new Error('Valid infrastructure classification is required.');
  error.statusCode = 400;
  throw error;
};

const normalizeStoreName = (value) => String(value || '').trim().replace(/\s+/g, ' ').toUpperCase();
const normalizeStoreCode = (value) => String(value || '').trim().replace(/\s+/g, '-').toUpperCase();
const normalizeFloorLocation = (value) => {
  const location = String(value || '').trim().replace(/\s+/g, ' ').toUpperCase();
  return location || null;
};

const generateStoreCode = async (storeType) => {
  const prefix = STORE_CODE_PREFIX[storeType] || 'ST';
  const existingCount = await prisma.store.count({ where: { storeCode: { startsWith: `${prefix}-` } } });

  for (let offset = 1; offset <= 1000; offset += 1) {
    const code = `${prefix}-${String(existingCount + offset).padStart(3, '0')}`;
    const exists = await prisma.store.findUnique({ where: { storeCode: code } });
    if (!exists) return code;
  }

  return `${prefix}-${Date.now().toString().slice(-8)}`;
};

const buildCreatePayload = async (body = {}) => {
  const storeName = normalizeStoreName(body.storeName || body.warehouseName || body.name);
  if (!storeName) {
    const error = new Error('Warehouse name is required.');
    error.statusCode = 400;
    throw error;
  }

  const storeType = normalizeStoreType(body.storeType || body.classification || body.warehouseType);
  const storeCode = normalizeStoreCode(body.storeCode || body.warehouseCode) || await generateStoreCode(storeType);

  return {
    storeCode,
    storeName,
    storeType,
    floorLocation: normalizeFloorLocation(body.floorLocation || body.location),
    isActive: body.isActive === undefined ? true : Boolean(body.isActive)
  };
};

const buildUpdatePayload = (body = {}) => {
  const data = {};

  const incomingName = body.storeName ?? body.warehouseName ?? body.name;
  if (incomingName !== undefined) {
    const storeName = normalizeStoreName(incomingName);
    if (!storeName) {
      const error = new Error('Warehouse name is required.');
      error.statusCode = 400;
      throw error;
    }
    data.storeName = storeName;
  }

  const incomingType = body.storeType ?? body.classification ?? body.warehouseType;
  if (incomingType !== undefined) data.storeType = normalizeStoreType(incomingType);
  const incomingLocation = body.floorLocation ?? body.location;
  if (incomingLocation !== undefined) data.floorLocation = normalizeFloorLocation(incomingLocation);
  if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);

  return data;
};

const handleStoreError = (res, error) => {
  if (error.statusCode) {
    return res.status(error.statusCode).json({ success: false, message: error.message });
  }

  if (error.code === 'P2002') {
    return res.status(409).json({
      success: false,
      message: 'Warehouse code already exists. Please try again.'
    });
  }

  if (error.code === 'P2003') {
    return res.status(409).json({
      success: false,
      message: 'This warehouse is linked with inventory records, so it cannot be deleted first.'
    });
  }

  return res.status(500).json({ success: false, message: error.message || 'Warehouse request failed.' });
};

router.get('/', async (req, res) => {
  try {
    const [stores, stockRows] = await Promise.all([
      prisma.store.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.product.groupBy({
        by: ['storeId'],
        where: { quantity: { gt: 0 } },
        _sum: { quantity: true },
        _count: { id: true }
      })
    ]);

    const stockByStore = new Map(stockRows.map(row => [
      row.storeId,
      {
        stockQuantity: row._sum.quantity || 0,
        stockBatches: row._count.id || 0
      }
    ]));

    const data = stores.map(store => ({
      ...store,
      stockQuantity: stockByStore.get(store.id)?.stockQuantity || 0,
      stockBatches: stockByStore.get(store.id)?.stockBatches || 0
    }));
    res.json({ success: true, data });
  } catch (error) {
    handleStoreError(res, error);
  }
});

router.post('/', async (req, res) => {
  try {
    const data = await prisma.store.create({ data: await buildCreatePayload(req.body) });
    res.status(201).json({ success: true, data });
  } catch (error) {
    handleStoreError(res, error);
  }
});

router.put('/:id', async (req, res) => {
  try {
    const data = await prisma.store.update({
      where: { id: req.params.id },
      data: buildUpdatePayload(req.body)
    });
    res.json({ success: true, data });
  } catch (error) {
    handleStoreError(res, error);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await prisma.store.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Deleted' });
  } catch (error) {
    handleStoreError(res, error);
  }
});

module.exports = router;
