const express = require('express');
const { prisma } = require('../db');
const { protect } = require('../middleware/auth');
const { generateUniqueCode } = require('../utils/codeGenerator');

const router = express.Router();
router.use(protect);

const CATEGORY_CONFIG = {
  RAW_MATERIAL: {
    key: 'RAW_MATERIAL',
    label: 'Raw Material Opening',
    itemTypes: ['RAW_MATERIAL'],
    storeTypes: ['RAW_MATERIAL'],
    storePrefix: 'RM',
    defaultStoreName: 'RAW MATERIAL OPENING STORE'
  },
  SEMI_FINISHED: {
    key: 'SEMI_FINISHED',
    label: 'Semi Finished Opening',
    itemTypes: ['SEMI_FINISHED'],
    storeTypes: ['SEMI_FINISHED_1'],
    storePrefix: 'SF',
    defaultStoreName: 'SEMI FINISHED OPENING STORE'
  },
  FLOOR: {
    key: 'FLOOR',
    label: 'Floor Stock Opening',
    itemTypes: ['RAW_MATERIAL', 'SEMI_FINISHED'],
    storeTypes: ['FLOOR'],
    storePrefix: 'FL',
    defaultStoreName: 'SHOP FLOOR OPENING'
  },
  FINISHED_GOODS: {
    key: 'FINISHED_GOODS',
    label: 'Finished Goods Opening',
    itemTypes: ['FINISHED'],
    storeTypes: ['FINISHED'],
    storePrefix: 'FG',
    defaultStoreName: 'FINISHED GOODS OPENING STORE'
  }
};

const CATEGORY_ALIASES = {
  RAW: 'RAW_MATERIAL',
  RAW_MATERIAL: 'RAW_MATERIAL',
  RAW_MATERIALS: 'RAW_MATERIAL',
  SEMI: 'SEMI_FINISHED',
  SEMI_FINISHED: 'SEMI_FINISHED',
  SEMI_FINISHED_GOODS: 'SEMI_FINISHED',
  FLOOR: 'FLOOR',
  SHOP_FLOOR: 'FLOOR',
  FINISHED: 'FINISHED_GOODS',
  FINISHED_GOODS: 'FINISHED_GOODS',
  FINISHED_GOOD: 'FINISHED_GOODS'
};

const clean = (value) => String(value || '').trim();
const upper = (value) => clean(value).replace(/\s+/g, ' ').toUpperCase();
const cleanId = (value) => clean(value) || null;

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const normalizeCategory = (value) => {
  const key = upper(value).replace(/[\s-]+/g, '_');
  const normalized = CATEGORY_ALIASES[key];
  if (!normalized) fail('Opening category invalid hai. Raw, Semi, Floor ya Finished select karein.');
  return normalized;
};

const inferCategoryFromItemType = (value) => {
  const key = upper(value).replace(/[\s-]+/g, '_');
  if (['RAW', 'RAW_MATERIAL', 'RAW_MATERIALS'].includes(key)) return 'RAW_MATERIAL';
  if (['SEMI', 'SEMI_FINISHED', 'SEMI_FINISHED_GOODS'].includes(key)) return 'SEMI_FINISHED';
  if (['FLOOR', 'SHOP_FLOOR'].includes(key)) return 'FLOOR';
  if (['FINISHED', 'FINISHED_GOODS', 'FINISHED_GOOD'].includes(key)) return 'FINISHED_GOODS';
  return null;
};

const inferCategoryFromItem = (item) => {
  if (!item) return null;
  if (item.itemType === 'RAW_MATERIAL') return 'RAW_MATERIAL';
  if (item.itemType === 'SEMI_FINISHED') return 'SEMI_FINISHED';
  if (item.itemType === 'FINISHED') return 'FINISHED_GOODS';
  return null;
};

const resolveCategory = (body = {}, item = null) => {
  if (body.category) return normalizeCategory(body.category);
  const fromOpeningCategory = body.openingCategory ? normalizeCategory(body.openingCategory) : null;
  if (fromOpeningCategory) return fromOpeningCategory;
  const fromItemType = inferCategoryFromItemType(body.itemType);
  if (fromItemType) return fromItemType;
  const fromItem = inferCategoryFromItem(item);
  if (fromItem) return fromItem;
  fail('Opening category required hai. CSV me Opening Category ya Item Type add karein.');
};

const parsePositiveNumber = (value, fieldLabel) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) fail(`${fieldLabel} zero se greater honi chahiye.`);
  return parsed;
};

const parseNonNegativeNumber = (value) => {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

const parseDate = (value) => {
  const parsed = value ? new Date(value) : new Date();
  if (Number.isNaN(parsed.getTime())) fail('Opening date valid nahi hai.');
  parsed.setHours(0, 0, 0, 0);
  return parsed;
};

const getCreator = (req) => req.user?.id || req.user?.name || req.user?.email || 'SYSTEM';

const generateStoreCode = async (tx, prefix) => {
  const existingCount = await tx.store.count({
    where: { storeCode: { startsWith: `${prefix}-` } }
  });

  for (let offset = 1; offset <= 1000; offset += 1) {
    const storeCode = `${prefix}-${String(existingCount + offset).padStart(3, '0')}`;
    const exists = await tx.store.findUnique({ where: { storeCode } });
    if (!exists) return storeCode;
  }

  return `${prefix}-${Date.now().toString().slice(-8)}`;
};

const resolveItem = async (tx, body = {}) => {
  const itemId = cleanId(body.itemId);
  if (itemId) {
    const item = await tx.item.findUnique({ where: { id: itemId }, include: { unit: true } });
    if (!item) fail('Selected item nahi mila. Refresh karke dobara select karein.', 404);
    return item;
  }

  const itemCode = upper(body.itemCode || body.sku || body.skuCode);
  if (itemCode) {
    const item = await tx.item.findUnique({ where: { itemCode }, include: { unit: true } });
    if (!item) fail(`Item code "${itemCode}" Item Master me nahi mila. Pehle item create karein.`, 404);
    return item;
  }

  fail('Opening ke liye Item Code ya item select karna zaroori hai.');
};

const resolveStore = async (tx, categoryConfig, body = {}) => {
  const storeId = cleanId(body.storeId);
  if (storeId) {
    const store = await tx.store.findUnique({ where: { id: storeId } });
    if (!store) fail('Selected store/location nahi mila. Refresh karke dobara select karein.', 404);
    if (!categoryConfig.storeTypes.includes(store.storeType)) {
      fail(`${categoryConfig.label} ke liye ${categoryConfig.storeTypes.join(', ')} store hi select hoga.`);
    }
    return store;
  }

  const storeCode = upper(body.storeCode || body.warehouseCode);
  if (storeCode) {
    const store = await tx.store.findUnique({ where: { storeCode } });
    if (!store) fail(`Store code "${storeCode}" Warehouse Infrastructure me nahi mila. Pehle store create karein.`, 404);
    if (!categoryConfig.storeTypes.includes(store.storeType)) {
      fail(`${categoryConfig.label} ke liye selected store type valid nahi hai.`);
    }
    return store;
  }

  const storeNameInput = upper(body.storeName || body.warehouseName || body.name);
  if (storeNameInput) {
    const store = await tx.store.findFirst({
      where: {
        storeName: storeNameInput,
        storeType: { in: categoryConfig.storeTypes }
      },
      orderBy: { createdAt: 'desc' }
    });
    if (store) return store;
  }

  const floorLocation = body.floorLocation || body.location;
  const normalizedLocation = upper(floorLocation) || null;
  const lookup = categoryConfig.key === 'FLOOR'
    ? {
        storeType: 'FLOOR',
        floorLocation: normalizedLocation || 'SHOP FLOOR'
      }
    : {
        storeType: categoryConfig.storeTypes[0],
        storeName: categoryConfig.defaultStoreName
      };

  const existing = await tx.store.findFirst({ where: lookup });
  if (existing) return existing;

  const storeName = categoryConfig.key === 'FLOOR'
    ? (normalizedLocation ? `FLOOR - ${normalizedLocation}` : categoryConfig.defaultStoreName)
    : categoryConfig.defaultStoreName;

  const generatedStoreCode = await generateStoreCode(tx, categoryConfig.storePrefix);
  return tx.store.create({
    data: {
      storeCode: generatedStoreCode,
      storeName,
      storeType: categoryConfig.storeTypes[0],
      floorLocation: categoryConfig.key === 'FLOOR' ? (normalizedLocation || 'SHOP FLOOR') : normalizedLocation,
      isActive: true
    }
  });
};

const buildOpeningBody = (body = {}) => ({
  ...body,
  category: body.category || body.openingCategory,
  openingDate: body.openingDate || body.entryDate || body.date,
  batchNo: body.batchNo || body.openingBatchNo || body.defaultBatchNo || body.batchNumber,
  quantity: body.quantity ?? body.openingQuantity ?? body.openingQty ?? body.qty,
  rate: body.rate ?? body.openingRate,
  remark: body.remark || body.remarks || body.note || body.processStage
});

const createOpeningRecord = async (tx, req, rawBody = {}) => {
  const body = buildOpeningBody(rawBody);
  const item = await resolveItem(tx, body);
  const category = resolveCategory(body, item);
  const config = CATEGORY_CONFIG[category];
  const quantity = parsePositiveNumber(body.quantity, 'Opening quantity');
  const rate = parseNonNegativeNumber(body.rate);
  const openingDate = parseDate(body.openingDate);
  const remark = clean(body.remark) || null;
  const requestedBatchNo = upper(body.batchNo) || null;

  if (!config.itemTypes.includes(item.itemType)) {
    fail(`${config.label} me ${config.itemTypes.join(', ')} item hi add ho sakta hai.`);
  }

  const store = await resolveStore(tx, config, body);
  const openingNo = await generateUniqueCode({
    prisma: tx,
    model: 'itemOpening',
    field: 'openingNo',
    prefix: 'OPN',
    separator: '-',
    length: 8
  });
  const batchNo = item.batchNumberEnabled === false ? requestedBatchNo : (requestedBatchNo || openingNo);

  let product = await tx.product.findFirst({
    where: {
      itemId: item.id,
      storeId: store.id,
      batchNo: batchNo || null
    }
  });

  if (product) {
    product = await tx.product.update({
      where: { id: product.id },
      data: {
        quantity: { increment: quantity },
        rate,
        remark: remark || product.remark
      }
    });
  } else {
    const barcode = await generateUniqueCode({
      prisma: tx,
      model: 'product',
      field: 'barcode',
      prefix: 'NX',
      length: 10
    });
    product = await tx.product.create({
      data: {
        itemId: item.id,
        storeId: store.id,
        barcode,
        batchNo,
        quantity,
        rate,
        remark
      }
    });
  }

  const opening = await tx.itemOpening.create({
    data: {
      openingNo,
      category,
      itemId: item.id,
      storeId: store.id,
      productId: product.id,
      quantity,
      rate,
      batchNo,
      openingDate,
      remark,
      createdBy: getCreator(req)
    },
    include: {
      item: { include: { unit: true } },
      store: true,
      product: true
    }
  });

  await tx.stockMovement.create({
    data: {
      productId: product.id,
      itemId: item.id,
      fromStoreId: null,
      toStoreId: store.id,
      movementType: 'IN',
      quantity,
      remark: `Opening stock ${openingNo}${remark ? ` - ${remark}` : ''}`,
      createdBy: getCreator(req)
    }
  });

  return opening;
};

const buildFriendlyError = (error) => {
  if (error.statusCode) return { status: error.statusCode, message: error.message };
  if (error.code === 'P2002') {
    return { status: 409, message: 'Opening number ya linked record duplicate ho gaya. Dobara try karein.' };
  }
  if (error.code === 'P2003') {
    return { status: 400, message: 'Selected item/store linked nahi ho paaya. Refresh karke valid record select karein.' };
  }
  if (error.code === 'P2025') {
    return { status: 404, message: 'Opening stock record nahi mila.' };
  }
  return { status: 500, message: error.message || 'Item opening save nahi ho paaya.' };
};

router.get('/', async (req, res) => {
  try {
    const category = req.query.category ? normalizeCategory(req.query.category) : null;
    const data = await prisma.itemOpening.findMany({
      where: category ? { category } : {},
      include: {
        item: { include: { unit: true } },
        store: true,
        product: true
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json({
      success: true,
      data,
      meta: {
        categories: Object.values(CATEGORY_CONFIG).map(item => ({
          key: item.key,
          label: item.label,
          itemTypes: item.itemTypes,
          storeTypes: item.storeTypes
        }))
      }
    });
  } catch (error) {
    const friendly = buildFriendlyError(error);
    res.status(friendly.status).json({ success: false, message: friendly.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const data = await prisma.$transaction((tx) => createOpeningRecord(tx, req, req.body));

    req.app.get('io')?.emit('inventory:opening', { id: data.id, category: data.category, quantity: data.quantity });
    res.status(201).json({ success: true, data });
  } catch (error) {
    const friendly = buildFriendlyError(error);
    res.status(friendly.status).json({ success: false, message: friendly.message });
  }
});

router.post('/bulk', async (req, res) => {
  try {
    const rows = Array.isArray(req.body) ? req.body : (Array.isArray(req.body.records) ? req.body.records : []);
    if (!rows.length) fail('Import CSV me opening stock rows nahi mile.');

    const created = await prisma.$transaction(async (tx) => {
      const output = [];
      for (let index = 0; index < rows.length; index += 1) {
        try {
          output.push(await createOpeningRecord(tx, req, rows[index]));
        } catch (error) {
          error.message = `Row ${index + 2}: ${error.message}`;
          throw error;
        }
      }
      return output;
    }, { timeout: 120000 });

    req.app.get('io')?.emit('inventory:opening:bulk', { count: created.length });
    res.status(201).json({ success: true, count: created.length, data: created });
  } catch (error) {
    const friendly = buildFriendlyError(error);
    res.status(friendly.status).json({ success: false, message: friendly.message });
  }
});

const updateOpening = async (req, res) => {
  try {
    const data = await prisma.$transaction(async (tx) => {
      const existing = await tx.itemOpening.findUnique({
        where: { id: req.params.id },
        include: { product: true }
      });
      if (!existing) fail('Opening stock record nahi mila.', 404);

      if (existing.productId && existing.product) {
        if (Number(existing.product.quantity || 0) < Number(existing.quantity || 0)) {
          fail(`Is opening ko edit nahi kar sakte. Product batch me sirf ${existing.product.quantity || 0} stock bacha hai.`);
        }

        await tx.product.update({
          where: { id: existing.productId },
          data: { quantity: { decrement: existing.quantity } }
        });

        await tx.stockMovement.deleteMany({
          where: {
            productId: existing.productId,
            remark: { contains: existing.openingNo }
          }
        });
      }

      const body = buildOpeningBody({
        category: existing.category,
        itemId: existing.itemId,
        storeId: existing.storeId,
        batchNo: existing.batchNo,
        quantity: existing.quantity,
        rate: existing.rate,
        openingDate: existing.openingDate,
        remark: existing.remark,
        ...req.body
      });
      const item = await resolveItem(tx, body);
      const category = resolveCategory(body, item);
      const config = CATEGORY_CONFIG[category];
      const quantity = parsePositiveNumber(body.quantity, 'Opening quantity');
      const rate = parseNonNegativeNumber(body.rate);
      const openingDate = parseDate(body.openingDate);
      const remark = clean(body.remark) || null;
      const requestedBatchNo = upper(body.batchNo) || null;

      if (!config.itemTypes.includes(item.itemType)) {
        fail(`${config.label} me ${config.itemTypes.join(', ')} item hi add ho sakta hai.`);
      }

      const store = await resolveStore(tx, config, body);
      const batchNo = item.batchNumberEnabled === false ? requestedBatchNo : (requestedBatchNo || existing.openingNo);

      let product = await tx.product.findFirst({
        where: {
          itemId: item.id,
          storeId: store.id,
          batchNo: batchNo || null
        }
      });

      if (product) {
        product = await tx.product.update({
          where: { id: product.id },
          data: {
            quantity: { increment: quantity },
            rate,
            remark: remark || product.remark
          }
        });
      } else {
        const barcode = await generateUniqueCode({
          prisma: tx,
          model: 'product',
          field: 'barcode',
          prefix: 'NX',
          length: 10
        });
        product = await tx.product.create({
          data: {
            itemId: item.id,
            storeId: store.id,
            barcode,
            batchNo,
            quantity,
            rate,
            remark
          }
        });
      }

      const opening = await tx.itemOpening.update({
        where: { id: existing.id },
        data: {
          category,
          itemId: item.id,
          storeId: store.id,
          productId: product.id,
          quantity,
          rate,
          batchNo,
          openingDate,
          remark
        },
        include: {
          item: { include: { unit: true } },
          store: true,
          product: true
        }
      });

      await tx.stockMovement.create({
        data: {
          productId: product.id,
          itemId: item.id,
          fromStoreId: null,
          toStoreId: store.id,
          movementType: 'IN',
          quantity,
          remark: `Opening stock ${opening.openingNo}${remark ? ` - ${remark}` : ''}`,
          createdBy: getCreator(req)
        }
      });

      return opening;
    });

    req.app.get('io')?.emit('inventory:opening:update', { id: data.id, category: data.category, quantity: data.quantity });
    res.json({ success: true, data });
  } catch (error) {
    const friendly = buildFriendlyError(error);
    res.status(friendly.status).json({ success: false, message: friendly.message });
  }
};

router.put('/:id', updateOpening);
router.patch('/:id', updateOpening);

router.delete('/:id', async (req, res) => {
  try {
    const data = await prisma.$transaction(async (tx) => {
      const opening = await tx.itemOpening.findUnique({
        where: { id: req.params.id },
        include: { product: true }
      });
      if (!opening) fail('Opening stock record nahi mila.', 404);

      if (opening.productId && opening.product) {
        if (Number(opening.product.quantity || 0) < Number(opening.quantity || 0)) {
          fail(`Is opening ko delete nahi kar sakte. Product batch me sirf ${opening.product.quantity || 0} stock bacha hai.`);
        }

        await tx.product.update({
          where: { id: opening.productId },
          data: { quantity: { decrement: opening.quantity } }
        });

        await tx.stockMovement.deleteMany({
          where: {
            productId: opening.productId,
            remark: { contains: opening.openingNo }
          }
        });
      }

      await tx.itemOpening.delete({ where: { id: opening.id } });
      return opening;
    });

    req.app.get('io')?.emit('inventory:opening:delete', { id: data.id, category: data.category });
    res.json({ success: true, message: 'Opening stock reversed and deleted.' });
  } catch (error) {
    const friendly = buildFriendlyError(error);
    res.status(friendly.status).json({ success: false, message: friendly.message });
  }
});

module.exports = router;
