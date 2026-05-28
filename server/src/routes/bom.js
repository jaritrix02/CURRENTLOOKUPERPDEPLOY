const express = require('express');
const router = express.Router();
const { Prisma, PrismaClient } = require('@prisma/client');
const { protect } = require('../middleware/auth');
const prisma = new PrismaClient();

router.use(protect);

const bomInclude = {
  items: {
    include: {
      item: {
        include: { unit: true }
      }
    }
  }
};

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const handleBomError = (res, error) => {
  if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
  if (error.code === 'P2002') return res.status(409).json({ success: false, message: 'BOM code already exists. Please try again.' });
  if (error.code === 'P2003') return res.status(400).json({ success: false, message: 'Selected material item is invalid. Please refresh and select again.' });
  return res.status(500).json({ success: false, message: error.message || 'BOM request failed.' });
};

const generateBomCode = async () => {
  const count = await prisma.bOM.count();
  for (let offset = 1; offset <= 1000; offset += 1) {
    const bomCode = `BOM${String(count + offset).padStart(4, '0')}`;
    const exists = await prisma.bOM.findUnique({ where: { bomCode } });
    if (!exists) return bomCode;
  }
  return `BOM-${Date.now().toString().slice(-8)}`;
};

let transferColumnsReady = false;

const ensureTransferColumns = async (client = prisma) => {
  if (transferColumnsReady) return;
  await client.$executeRawUnsafe(`
    ALTER TABLE "boms"
      ADD COLUMN IF NOT EXISTS "kneader1TransferQty" DOUBLE PRECISION NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS "kneader1TransferUnit" TEXT NOT NULL DEFAULT 'KG'
  `);
  transferColumnsReady = true;
};

const applyTransfer = async (bomId, transfer, client = prisma) => {
  await ensureTransferColumns(client);
  await client.$executeRaw`
    UPDATE "boms"
    SET "kneader1TransferQty" = ${transfer.kneader1TransferQty},
        "kneader1TransferUnit" = ${transfer.kneader1TransferUnit}
    WHERE "id" = ${bomId}
  `;
};

const attachTransfers = async (records) => {
  const list = Array.isArray(records) ? records : [records];
  const ids = list.map(record => record?.id).filter(Boolean);
  if (!ids.length) return records;

  try {
    await ensureTransferColumns();
    const rows = await prisma.$queryRaw`
      SELECT "id", "kneader1TransferQty", "kneader1TransferUnit"
      FROM "boms"
      WHERE "id" IN (${Prisma.join(ids)})
    `;
    const transferMap = new Map(rows.map(row => [row.id, row]));
    const enriched = list.map(record => ({
      ...record,
      kneader1TransferQty: Number(transferMap.get(record.id)?.kneader1TransferQty || 0),
      kneader1TransferUnit: transferMap.get(record.id)?.kneader1TransferUnit || 'KG'
    }));
    return Array.isArray(records) ? enriched : enriched[0];
  } catch (error) {
    return records;
  }
};

const buildTransfer = (body = {}) => {
  const kneader1TransferQty = Number(body.kneader1TransferQty || 0);
  const kneader1TransferUnit = String(body.kneader1TransferUnit || 'KG').trim().toUpperCase() || 'KG';
  if (!Number.isFinite(kneader1TransferQty) || kneader1TransferQty < 0) {
    fail('Kneader 1 transfer quantity cannot be negative.');
  }
  if (kneader1TransferQty > 999.999 || !Number.isInteger(kneader1TransferQty * 1000)) {
    fail('Kneader 1 transfer quantity can be maximum 3 digits with 3 decimal places.');
  }
  return { kneader1TransferQty, kneader1TransferUnit };
};

const buildBomItems = async (items = []) => {
  const cleanItems = items
    .map(item => ({
      itemId: String(item.itemId || item.item?.id || '').trim(),
      qty: Number(item.qty),
      level: Number(item.level || 1),
      unit: String(item.unit || '').trim().toUpperCase()
    }))
    .filter(item => item.itemId);

  if (!cleanItems.length) fail('At least one raw or semi-finished material is required for BOM.');

  const duplicateKeys = new Set();
  cleanItems.forEach(item => {
    const level = Number.isFinite(item.level) && item.level > 0 ? item.level : 1;
    const key = `${level}:${item.itemId}`;
    if (duplicateKeys.has(key)) {
      fail('Same material cannot be added twice in the same kneader.');
    }
    duplicateKeys.add(key);
  });

  const itemMasters = await prisma.item.findMany({
    where: { id: { in: cleanItems.map(item => item.itemId) } },
    include: { unit: true }
  });
  const itemMap = new Map(itemMasters.map(item => [item.id, item]));

  return cleanItems.map(item => {
    const master = itemMap.get(item.itemId);
    if (!master) fail('Selected material item was not found. Please refresh and select again.');
    if (!['RAW_MATERIAL', 'SEMI_FINISHED'].includes(master.itemType)) {
      fail('BOM can use only Raw Material or Semi-Finished items as ingredients.');
    }
    if (!Number.isFinite(item.qty) || item.qty <= 0) fail('BOM item quantity must be greater than zero.');
    if (item.qty > 999.999 || !Number.isInteger(item.qty * 1000)) {
      fail('BOM item quantity can be maximum 3 digits with 3 decimal places.');
    }

    return {
      itemId: item.itemId,
      qty: item.qty,
      level: Number.isFinite(item.level) && item.level > 0 ? item.level : 1,
      unit: item.unit || master.unit?.unitCode || 'NOS'
    };
  });
};

router.get('/', async (req, res) => {
  try {
    await ensureTransferColumns();
    const data = await prisma.bOM.findMany({ include: bomInclude, orderBy: { createdAt: 'desc' } });
    res.json({ success: true, data: await attachTransfers(data) });
  } catch (error) {
    handleBomError(res, error);
  }
});

router.post('/', async (req, res) => {
  try {
    await ensureTransferColumns();
    const productName = String(req.body.productName || '').trim().toUpperCase();
    const version = String(req.body.version || 'V1.0').trim().toUpperCase();
    if (!productName) fail('Product name is required for BOM.');

    const items = await buildBomItems(req.body.items);
    const transfer = buildTransfer(req.body);
    const bomCode = await generateBomCode();
    const data = await prisma.bOM.create({
      data: {
        bomCode,
        productName,
        version,
        items: { create: items }
      },
      include: bomInclude
    });
    await applyTransfer(data.id, transfer);
    res.status(201).json({ success: true, data: await attachTransfers(data) });
  } catch (error) {
    handleBomError(res, error);
  }
});

router.put('/:id', async (req, res) => {
  try {
    await ensureTransferColumns();
    const productName = String(req.body.productName || '').trim().toUpperCase();
    const version = String(req.body.version || 'V1.0').trim().toUpperCase();
    if (!productName) fail('Product name is required for BOM.');

    const items = await buildBomItems(req.body.items);
    const transfer = buildTransfer(req.body);
    const data = await prisma.$transaction(async (tx) => {
      await ensureTransferColumns(tx);
      await tx.bOMItem.deleteMany({ where: { bomId: req.params.id } });
      const updated = await tx.bOM.update({
        where: { id: req.params.id },
        data: {
          productName,
          version,
          items: { create: items }
        },
        include: bomInclude
      });
      await applyTransfer(req.params.id, transfer, tx);
      return updated;
    });
    res.json({ success: true, data: await attachTransfers(data) });
  } catch (error) {
    handleBomError(res, error);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await prisma.bOM.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Deleted' });
  } catch (error) {
    handleBomError(res, error);
  }
});

module.exports = router;
