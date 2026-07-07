const express = require('express');
const { prisma } = require('../db');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const STOCK_TYPES = {
  'raw-material': {
    key: 'raw-material',
    itemTypes: ['RAW_MATERIAL'],
    storeTypes: ['RAW_MATERIAL'],
    label: 'Raw Material Stock'
  },
  raw: {
    key: 'raw-material',
    itemTypes: ['RAW_MATERIAL'],
    storeTypes: ['RAW_MATERIAL'],
    label: 'Raw Material Stock'
  },
  'semi-finished': {
    key: 'semi-finished',
    itemTypes: ['SEMI_FINISHED'],
    storeTypes: ['SEMI_FINISHED_1'],
    label: 'Semi Finished Stock'
  },
  semi: {
    key: 'semi-finished',
    itemTypes: ['SEMI_FINISHED'],
    storeTypes: ['SEMI_FINISHED_1'],
    label: 'Semi Finished Stock'
  },
  'finished-goods': {
    key: 'finished-goods',
    itemTypes: ['FINISHED'],
    storeTypes: ['FINISHED'],
    label: 'Finished Goods Stock'
  },
  finished: {
    key: 'finished-goods',
    itemTypes: ['FINISHED'],
    storeTypes: ['FINISHED'],
    label: 'Finished Goods Stock'
  },
  floor: {
    key: 'floor',
    itemTypes: ['RAW_MATERIAL', 'SEMI_FINISHED', 'FINISHED', 'CONSUMABLE', 'FIXED_ASSET', 'TOOLS_FIXTURES', 'MEASUREMENT_INSTRUMENT', 'SERVICE_ITEM', 'PACKING_MATERIAL', 'REPAIR_MAINTENANCE', 'CNC_TOOLING', 'VMC_TOOLING', 'TOOLING', 'WASTAGE_SCRAP'],
    storeTypes: ['FLOOR'],
    label: 'Floor Stock'
  },
  'floor-stock': {
    key: 'floor',
    itemTypes: ['RAW_MATERIAL', 'SEMI_FINISHED', 'FINISHED', 'CONSUMABLE', 'FIXED_ASSET', 'TOOLS_FIXTURES', 'MEASUREMENT_INSTRUMENT', 'SERVICE_ITEM', 'PACKING_MATERIAL', 'REPAIR_MAINTENANCE', 'CNC_TOOLING', 'VMC_TOOLING', 'TOOLING', 'WASTAGE_SCRAP'],
    storeTypes: ['FLOOR'],
    label: 'Floor Stock'
  },
  'other-items': {
    key: 'other-items',
    itemTypes: ['CONSUMABLE', 'FIXED_ASSET', 'TOOLS_FIXTURES', 'MEASUREMENT_INSTRUMENT', 'SERVICE_ITEM', 'PACKING_MATERIAL', 'REPAIR_MAINTENANCE', 'CNC_TOOLING', 'VMC_TOOLING', 'TOOLING', 'WASTAGE_SCRAP'],
    storeTypes: null, // all stores
    label: 'Other Items Stock'
  },
  'other': {
    key: 'other-items',
    itemTypes: ['CONSUMABLE', 'FIXED_ASSET', 'TOOLS_FIXTURES', 'MEASUREMENT_INSTRUMENT', 'SERVICE_ITEM', 'PACKING_MATERIAL', 'REPAIR_MAINTENANCE', 'CNC_TOOLING', 'VMC_TOOLING', 'TOOLING', 'WASTAGE_SCRAP'],
    storeTypes: null,
    label: 'Other Items Stock'
  },
  // Fetches RM + SF from ALL stores (not restricted by storeType)
  'all-rm-sf': {
    key: 'all-rm-sf',
    itemTypes: ['RAW_MATERIAL', 'SEMI_FINISHED'],
    storeTypes: null,
    label: 'All RM & SF Stock'
  },
  'all': {
    key: 'all',
    itemTypes: ['RAW_MATERIAL', 'SEMI_FINISHED', 'FINISHED', 'CONSUMABLE', 'FIXED_ASSET', 'TOOLS_FIXTURES', 'MEASUREMENT_INSTRUMENT', 'SERVICE_ITEM', 'PACKING_MATERIAL', 'REPAIR_MAINTENANCE', 'CNC_TOOLING', 'VMC_TOOLING', 'TOOLING', 'WASTAGE_SCRAP'],
    storeTypes: null,
    label: 'All Stock'
  }
};

const number = (value) => {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const round = (value, places = 2) => {
  const factor = 10 ** places;
  return Math.round(number(value) * factor) / factor;
};

const latestDate = (left, right) => {
  if (!left) return right || null;
  if (!right) return left || null;
  return new Date(left) > new Date(right) ? left : right;
};

const getStockTypeConfig = (type) => {
  const key = String(type || '').trim().toLowerCase();
  return STOCK_TYPES[key] || null;
};

const ensureRow = (rows, source) => {
  const itemId = source.itemId || source.id;
  if (!itemId) return null;

  if (!rows.has(itemId)) {
    rows.set(itemId, {
      id: itemId,
      itemId,
      itemCode: source.itemCode || source.item?.itemCode || '',
      itemName: source.itemName || source.item?.itemName || 'Unknown item',
      itemType: source.itemType || source.item?.itemType || '',
      unitCode: source.unitCode || source.unit?.unitCode || source.item?.unit?.unitCode || '',
      minStockLevel: number(source.minStockLevel || source.item?.minStockLevel),
      maxStockLevel: number(source.maxStockLevel || source.item?.maxStockLevel),
      currentQty: 0,
      stockValue: 0,
      averageRate: 0,
      purchaseBillQty: 0,
      purchaseBillValue: 0,
      purchaseBillCount: 0,
      batchCount: 0,
      storeCount: 0,
      lastReceiptDate: null,
      lastPurchaseBillNo: '',
      lastVendor: '',
      stores: [],
      batches: []
    });
  }

  return rows.get(itemId);
};

const addProductStock = (rows, product) => {
  const row = ensureRow(rows, {
    itemId: product.itemId,
    item: product.item
  });
  if (!row) return;

  const quantity = number(product.quantity);
  const rate = number(product.rate);
  const value = quantity * rate;
  const storeId = product.storeId || 'unknown';

  row.currentQty += quantity;
  row.stockValue += value;
  row.batchCount += 1;
  row.lastReceiptDate = latestDate(row.lastReceiptDate, product.createdAt);

  let store = row.stores.find(item => item.id === storeId);
  if (!store) {
    store = {
      id: storeId,
      storeName: product.store?.storeName || 'Unassigned Store',
      storeType: product.store?.storeType || '',
      floorLocation: product.store?.floorLocation || '',
      quantity: 0,
      value: 0,
      batches: 0
    };
    row.stores.push(store);
  }

  store.quantity += quantity;
  store.value += value;
  store.batches += 1;

  row.batches.push({
    id: product.id,
    productId: product.id,
    barcode: product.barcode,
    batchNo: product.batchNo || '',
    storeName: product.store?.storeName || 'Unassigned Store',
    storeType: product.store?.storeType || '',
    floorLocation: product.store?.floorLocation || '',
    quantity,
    rate,
    value,
    mfgDate: product.mfgDate,
    expDate: product.expDate,
    createdAt: product.createdAt
  });
};

const addPurchaseBill = (rows, bill) => {
  const row = ensureRow(rows, {
    itemId: bill.itemId,
    item: bill.item
  });
  if (!row) return;

  const quantity = number(bill.qty);
  const value = number(bill.totalAmount) || quantity * number(bill.rate);

  row.purchaseBillQty += quantity;
  row.purchaseBillValue += value;
  row.purchaseBillCount += 1;
  row.lastReceiptDate = latestDate(row.lastReceiptDate, bill.invoiceDate || bill.createdAt);

  const currentBillDate = bill.invoiceDate || bill.createdAt;
  if (!row.lastPurchaseBillAt || new Date(currentBillDate) > new Date(row.lastPurchaseBillAt)) {
    row.lastPurchaseBillAt = currentBillDate;
    row.lastPurchaseBillNo = bill.billNo || bill.invoiceNo || '';
    row.lastVendor = bill.vendor?.companyName || '';
  }
};

router.get('/:type', async (req, res) => {
  try {
    const config = getStockTypeConfig(req.params.type);
    if (!config) {
      return res.status(400).json({
        success: false,
        message: 'Stock type invalid hai. raw-material, semi-finished, finished-goods ya floor use karein.'
      });
    }

    const [items, products, purchaseBills] = await Promise.all([
      prisma.item.findMany({
        where: { itemType: { in: config.itemTypes } },
        include: { unit: true },
        orderBy: { itemName: 'asc' }
      }),
      prisma.product.findMany({
        where: {
          item: { is: { itemType: { in: config.itemTypes } } },
          ...(config.storeTypes ? { store: { is: { storeType: { in: config.storeTypes } } } } : {})
        },
        include: {
          item: { include: { unit: true } },
          store: true
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.purchaseBill.findMany({
        where: {
          status: 'APPROVED',
          item: { is: { itemType: { in: config.itemTypes } } }
        },
        include: {
          item: { include: { unit: true } },
          vendor: true,
          po: true
        },
        orderBy: { createdAt: 'desc' }
      })
    ]);

    const rows = new Map();
    items.forEach(item => ensureRow(rows, item));
    products.forEach(product => addProductStock(rows, product));
    purchaseBills.forEach(bill => addPurchaseBill(rows, bill));

    const data = Array.from(rows.values())
      .map(row => {
        const currentQty = round(row.currentQty, 3);
        const stockValue = round(row.stockValue, 2);
        const purchaseBillQty = round(row.purchaseBillQty, 3);
        const purchaseBillValue = round(row.purchaseBillValue, 2);
        const averageRate = currentQty > 0 ? round(stockValue / currentQty, 2) : 0;
        const storeCount = row.stores.length;

        return {
          ...row,
          currentQty,
          stockValue,
          averageRate,
          purchaseBillQty,
          purchaseBillValue,
          storeCount,
          stores: row.stores.map(store => ({
            ...store,
            quantity: round(store.quantity, 3),
            value: round(store.value, 2)
          })),
          batches: row.batches.map(batch => ({
            ...batch,
            quantity: round(batch.quantity, 3),
            value: round(batch.value, 2)
          }))
        };
      })
      .filter(row => row.currentQty > 0 || row.purchaseBillQty > 0)
      .sort((left, right) => left.itemName.localeCompare(right.itemName));

    const totals = data.reduce((acc, row) => {
      acc.totalSkus += 1;
      acc.currentQty += row.currentQty;
      acc.stockValue += row.stockValue;
      acc.purchaseBillQty += row.purchaseBillQty;
      acc.purchaseBillValue += row.purchaseBillValue;
      acc.purchaseBillCount += row.purchaseBillCount;
      acc.batchCount += row.batchCount;
      row.stores.forEach(store => acc.storeIds.add(store.id));
      return acc;
    }, {
      totalSkus: 0,
      currentQty: 0,
      stockValue: 0,
      purchaseBillQty: 0,
      purchaseBillValue: 0,
      purchaseBillCount: 0,
      batchCount: 0,
      storeIds: new Set()
    });

    res.json({
      success: true,
      data,
      meta: {
        key: config.key,
        label: config.label,
        itemTypes: config.itemTypes,
        storeTypes: config.storeTypes,
        totals: {
          totalSkus: totals.totalSkus,
          currentQty: round(totals.currentQty, 3),
          stockValue: round(totals.stockValue, 2),
          purchaseBillQty: round(totals.purchaseBillQty, 3),
          purchaseBillValue: round(totals.purchaseBillValue, 2),
          purchaseBillCount: totals.purchaseBillCount,
          batchCount: totals.batchCount,
          storeCount: totals.storeIds.size
        }
      }
    });
  } catch (error) {
    console.error('Stock summary error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Stock summary load nahi ho paaya.'
    });
  }
});

module.exports = router;
