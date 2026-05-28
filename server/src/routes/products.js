// products.js
const express1 = require('express');
const r1 = express1.Router();
const { PrismaClient: P1 } = require('@prisma/client');
const p1 = new P1();
const { protect: prot1 } = require('../middleware/auth');
const { generateUniqueCode } = require('../utils/codeGenerator');
const { deleteProductWithPurchaseChain } = require('../services/purchaseStockDeleteChain');
r1.use(prot1);

const cleanText = (value) => String(value ?? '').trim();
const optionalText = (value) => {
  const text = cleanText(value);
  return text || null;
};
const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(String(value).replace(/[,\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : fallback;
};
const toDate = (value) => {
  const text = cleanText(value);
  if (!text) return null;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};
const pickFirst = (...values) => values.find(value => cleanText(value) !== '');

const findItemId = async (body = {}) => {
  if (body.itemId) return body.itemId;
  const itemKey = pickFirst(body.itemCode, body.sku, body.code);
  const itemName = pickFirst(body.itemName, body.name);
  const clauses = [
    itemKey ? { itemCode: { equals: cleanText(itemKey), mode: 'insensitive' } } : undefined,
    itemName ? { itemName: { equals: cleanText(itemName), mode: 'insensitive' } } : undefined
  ].filter(Boolean);
  if (!clauses.length) return null;
  const item = await p1.item.findFirst({
    where: { OR: clauses }
  });
  return item?.id || null;
};

const findStoreId = async (body = {}) => {
  if (body.storeId) return body.storeId;
  const storeCode = pickFirst(body.storeCode, body.warehouseCode);
  const storeName = pickFirst(body.storeName, body.warehouseName, body.targetWarehouse, body.warehouse);
  const clauses = [
    storeCode ? { storeCode: { equals: cleanText(storeCode), mode: 'insensitive' } } : undefined,
    storeName ? { storeName: { equals: cleanText(storeName), mode: 'insensitive' } } : undefined
  ].filter(Boolean);
  if (!clauses.length) return null;
  const store = await p1.store.findFirst({
    where: { OR: clauses }
  });
  return store?.id || null;
};

const buildProductPayload = async (body = {}, existing = {}) => {
  const itemId = await findItemId(body) || existing.itemId;
  const storeId = await findStoreId(body) || existing.storeId;
  if (!itemId) {
    const error = new Error('Valid item required. CSV me Item Code ya Item Name use karein.');
    error.statusCode = 400;
    throw error;
  }
  if (!storeId) {
    const error = new Error('Valid warehouse required. CSV me Store Code ya Warehouse Name use karein.');
    error.statusCode = 400;
    throw error;
  }

  return {
    itemId,
    storeId,
    batchNo: optionalText(pickFirst(body.batchNo, body.batchNumber, body.batchReference, body.defaultBatchNo, existing.batchNo)),
    mfgDate: body.mfgDate !== undefined || body.manufacturingDate !== undefined ? toDate(pickFirst(body.mfgDate, body.manufacturingDate)) : existing.mfgDate,
    expDate: body.expDate !== undefined || body.expirationDate !== undefined ? toDate(pickFirst(body.expDate, body.expirationDate)) : existing.expDate,
    quantity: toNumber(pickFirst(body.quantity, body.availableQuantity, body.currentQty, existing.quantity), 0),
    rate: toNumber(pickFirst(body.rate, body.averageRate, body.lastCost, existing.rate), 0),
    size: optionalText(pickFirst(body.size, body.dimension, existing.size)),
    remark: optionalText(pickFirst(body.remark, body.remarks, body.auditNotes, existing.remark))
  };
};

const friendlyError = (error) => {
  if (error.statusCode) return { status: error.statusCode, message: error.message };
  if (error.code === 'P2002') return { status: 400, message: 'Barcode ya batch reference duplicate hai. Alag barcode/batch use karein.' };
  if (error.code === 'P2003') return { status: 400, message: 'Selected item/warehouse valid nahi hai. Master record refresh karke dobara select karein.' };
  return { status: 500, message: error.message || 'Inventory artifact save failed.' };
};
r1.get('/', async (req,res) => {
  try {
    const { storeId, itemType, type } = req.query;
    const requestedTypes = String(itemType || type || '')
      .split(',')
      .map(value => value.trim().toUpperCase())
      .filter(Boolean);
    const where = {
      ...(storeId ? { storeId } : {}),
      ...(requestedTypes.length ? { item: { is: { itemType: { in: requestedTypes } } } } : {})
    };
    const products = await p1.product.findMany({
      where,
      include: { item: { include: { unit:true } }, store:true },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success:true, data:products });
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});
r1.post('/', async (req,res) => {
  try {
    const payload = await buildProductPayload(req.body);
    const providedBarcode = optionalText(req.body.barcode || req.body.productBarcode);
    const barcode = providedBarcode || await generateUniqueCode({
      prisma: p1,
      model: 'product',
      field: 'barcode',
      prefix: 'NX',
      length: 10
    });
    const d = await p1.product.create({ 
      data:{
        ...payload,
        barcode
      }, 
      include:{item:{include:{unit:true}},store:true} 
    });
    res.status(201).json({ success:true, data:d });
  } catch(e){ const friendly = friendlyError(e); res.status(friendly.status).json({success:false,message:friendly.message}); }
});
r1.put('/:id', async (req,res) => {
  try {
    const existing = await p1.product.findUnique({ where:{id:req.params.id} });
    if (!existing) return res.status(404).json({ success:false, message:'Stock batch not found' });
    const payload = await buildProductPayload(req.body, existing);
    const d = await p1.product.update({ 
      where:{id:req.params.id}, 
      data: payload, 
      include:{item:{include:{unit:true}},store:true} 
    });
    res.json({ success:true, data:d });
  } catch(e){ const friendly = friendlyError(e); res.status(friendly.status).json({success:false,message:friendly.message}); }
});
r1.delete('/:id', async (req,res) => {
  try {
    const result = await p1.$transaction((tx) => deleteProductWithPurchaseChain(tx, req.params.id), { timeout: 120000 });
    const billText = result.purchaseBill?.billNo ? ` Linked Purchase Bill ${result.purchaseBill.billNo} bhi delete ho gaya.` : '';
    res.json({ success:true, message:`Stock batch deleted.${billText}` });
  } catch(e){ const friendly = friendlyError(e); res.status(friendly.status).json({success:false,message:friendly.message}); }
});

module.exports = r1;
