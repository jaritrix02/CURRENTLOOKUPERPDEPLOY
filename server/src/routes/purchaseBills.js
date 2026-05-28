const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect } = require('../middleware/auth');
const { generateUniqueCode } = require('../utils/codeGenerator');
const prisma = new PrismaClient();

router.use(protect);

const billInclude = {
  po: { include: { vendor: true } },
  grn: { include: { gatePass: true, incomingInspections: { include: { item: { include: { unit: true } } } } } },
  vendor: true,
  item: { include: { unit: true, gst: true } },
  receivingStore: true,
  stockProducts: true
};

const buildHttpError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const number = (value) => {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const qty3 = (value) => Number(number(value).toFixed(3));
const formatQty = (value) => qty3(value).toLocaleString('en-IN', { maximumFractionDigits: 3 });

const fiscalYearDates = (referenceDate = new Date()) => {
  const date = new Date(referenceDate);
  const valid = Number.isNaN(date.getTime()) ? new Date() : date;
  const year = valid.getFullYear();
  const startYear = valid.getMonth() >= 3 ? year : year - 1;
  return {
    mfgDate: new Date(`${startYear}-04-01T00:00:00.000Z`),
    expDate: new Date(`${startYear + 1}-03-31T00:00:00.000Z`)
  };
};

const nextBillBaseNo = async (tx = prisma) => {
  const count = await tx.purchaseBill.count();
  return `BILL${String(count + 1).padStart(5, '0')}`;
};

const getAlreadyBilledQty = async (tx, poId) => {
  const rows = await tx.purchaseBill.groupBy({
    by: ['itemId'],
    where: { poId, status: { not: 'REJECTED' } },
    _sum: { qty: true }
  });
  return new Map(rows.map(row => [row.itemId, number(row._sum.qty)]));
};

const getAlreadyBilledQtyForGrn = async (tx, grnId) => {
  const rows = await tx.purchaseBill.groupBy({
    by: ['itemId'],
    where: { grnId, status: { not: 'REJECTED' } },
    _sum: { qty: true }
  });
  return new Map(rows.map(row => [row.itemId, number(row._sum.qty)]));
};

const getGrnAcceptedQtyByItem = (grn) => {
  if (Array.isArray(grn.incomingInspections) && grn.incomingInspections.length) {
    const accepted = new Map();
    grn.incomingInspections.forEach(inspection => {
      if (inspection.status !== 'APPROVED' || !inspection.itemId) return;
      accepted.set(inspection.itemId, (accepted.get(inspection.itemId) || 0) + number(inspection.acceptedQty));
    });
    return accepted;
  }
  if (Array.isArray(grn.lineItems) && grn.lineItems.length) {
    const accepted = new Map();
    grn.lineItems.forEach(line => {
      if (!line.itemId) return;
      accepted.set(line.itemId, (accepted.get(line.itemId) || 0) + number(line.receivedQty));
    });
    return accepted;
  }
  const items = grn.po?.items || [];
  const totalPoQty = items.reduce((sum, item) => sum + number(item.qty), 0);
  return new Map(items.map(item => [
    item.itemId,
    totalPoQty > 0 ? (number(item.qty) / totalPoQty) * number(grn.acceptedQty) : 0
  ]));
};

const getRequiredQcItems = (grn) => {
  const receivedByItem = new Map();
  if (Array.isArray(grn.lineItems)) {
    grn.lineItems.forEach(line => {
      if (line.itemId) receivedByItem.set(line.itemId, (receivedByItem.get(line.itemId) || 0) + number(line.receivedQty));
    });
  }
  const poItemsById = new Map((grn.po?.items || []).map(line => [line.itemId, line]));
  const lineNames = new Map();
  if (Array.isArray(grn.lineItems)) {
    grn.lineItems.forEach(line => {
      if (line.itemId) lineNames.set(line.itemId, line.itemName || line.itemCode || line.itemId);
    });
  }
  return [...receivedByItem.entries()]
    .filter(([, qty]) => qty > 0.0001)
    .map(([itemId, qty]) => ({
      itemId,
      qty,
      name: poItemsById.get(itemId)?.item?.itemName || poItemsById.get(itemId)?.itemName || lineNames.get(itemId) || itemId
    }));
};

const assertIncomingQcComplete = (grn, lines) => {
  const requiredItems = getRequiredQcItems(grn);
  if (!requiredItems.length) throw buildHttpError('Selected GRN me billable accepted item nahi hai.');

  const inspectedQc = new Set(
    (grn.incomingInspections || [])
      .filter(inspection => inspection.status !== 'PENDING')
      .map(inspection => inspection.itemId || 'DIRECT')
  );
  const acceptedQc = new Set(
    (grn.incomingInspections || [])
      .filter(inspection => inspection.status === 'APPROVED' && number(inspection.acceptedQty) > 0)
      .map(inspection => inspection.itemId || 'DIRECT')
  );
  const missingQc = requiredItems.filter(item => !inspectedQc.has(item.itemId || 'DIRECT'));
  if (missingQc.length) {
    const names = missingQc.slice(0, 5).map(item => item.name).join(', ');
    const extra = missingQc.length > 5 ? ` aur ${missingQc.length - 5} more` : '';
    throw buildHttpError(`Purchase Bill blocked. Pehle GRN ke sabhi received items ki Incoming QC complete karein: ${names}${extra}.`, 409);
  }

  const billedWithoutPassQc = lines.filter(line => !acceptedQc.has(line.itemId || 'DIRECT'));
  if (billedWithoutPassQc.length) {
    throw buildHttpError('Purchase Bill blocked. Selected bill line ki Incoming QC PASS nahi hai.', 409);
  }
};

const getBillDeleteBlockers = async (tx, id) => {
  const bill = await tx.purchaseBill.findUnique({
    where: { id },
    select: {
      id: true,
      billNo: true,
      invoiceNo: true,
      status: true,
      stockProducts: { select: { barcode: true } }
    }
  });
  if (!bill) throw buildHttpError('Purchase Bill record nahi mila.', 404);

  const blockers = [];
  if ((bill.stockProducts || []).length) blockers.push('linked stock batch available hai; pehle stock batch delete karein');

  if (bill.billNo) {
    const linkedMovementCount = await tx.stockMovement.count({
      where: {
        remark: { contains: `Purchase Bill stock posting: ${bill.billNo}` }
      }
    });
    if (linkedMovementCount > 0) blockers.push(`${linkedMovementCount} stock movement linked`);
  }

  return { bill, blockers };
};

const stockBatchWhereForBill = (bill, storeId) => ({
  itemId: bill.itemId,
  storeId,
  ...(bill.batchNo ? { batchNo: bill.batchNo } : { batchNo: null })
});

const resolveReceivingStore = async (tx, storeId) => {
  const cleanId = String(storeId || '').trim();
  if (cleanId) {
    const store = await tx.store.findUnique({ where: { id: cleanId } });
    if (!store || !store.isActive) throw buildHttpError('Valid active receiving store select karein.');
    return store;
  }

  const store = await tx.store.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' }
  });
  if (!store) throw buildHttpError('Stock receive karne ke liye active store available nahi hai. Pehle Store master me store create karein.', 409);
  return store;
};

const linkApprovedBillStock = async (tx, billId) => {
  const bill = await tx.purchaseBill.findUnique({
    where: { id: billId },
    include: {
      grn: true,
      item: true,
      receivingStore: true
    }
  });
  if (!bill || bill.status !== 'APPROVED') return null;

  const alreadyLinked = await tx.product.findFirst({ where: { purchaseBillId: bill.id } });
  if (alreadyLinked) return alreadyLinked;

  const store = bill.receivingStoreId
    ? await tx.store.findUnique({ where: { id: bill.receivingStoreId } })
    : await tx.store.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'asc' } });
  if (!store) return null;

  const existingStock = await tx.product.findFirst({
    where: {
      ...stockBatchWhereForBill(bill, store.id),
      purchaseBillId: null
    },
    orderBy: { createdAt: 'desc' }
  });

  if (existingStock) {
    return tx.product.update({
      where: { id: existingStock.id },
      data: {
        purchaseBillId: bill.id,
        rate: bill.rate,
        mfgDate: bill.mfgDate || existingStock.mfgDate,
        expDate: bill.expDate || existingStock.expDate,
        remark: existingStock.remark || `Purchase Bill ${bill.billNo}`
      }
    });
  }

  const barcode = await generateUniqueCode({
    prisma: tx,
    model: 'product',
    field: 'barcode',
    prefix: 'PB',
    length: 10
  });
  const product = await tx.product.create({
    data: {
      itemId: bill.itemId,
      storeId: store.id,
      purchaseBillId: bill.id,
      barcode,
      batchNo: bill.batchNo,
      mfgDate: bill.mfgDate,
      expDate: bill.expDate,
      quantity: bill.qty,
      rate: bill.rate,
      remark: `Purchase Bill ${bill.billNo}`
    }
  });

  await tx.stockMovement.create({
    data: {
      productId: product.id,
      itemId: bill.itemId,
      toStoreId: store.id,
      movementType: 'IN',
      quantity: bill.qty,
      remark: `Purchase Bill stock posting: ${bill.billNo} / ${bill.invoiceNo}`,
      createdBy: 'SYSTEM'
    }
  });

  return product;
};

const normalizeLines = (body) => {
  const lines = Array.isArray(body.lines) && body.lines.length
    ? body.lines
    : [{
      itemId: body.itemId,
      qty: body.qty,
      rate: body.rate,
      cgst: body.cgst,
      sgst: body.sgst,
      igst: body.igst,
      receivingStoreId: body.receivingStoreId || body.storeId,
      batchNo: body.batchNo,
      mfgDate: body.mfgDate,
      expDate: body.expDate
    }];

  return lines
    .map(line => {
      const qty = qty3(line.receivedQty ?? line.qty);
      const rate = number(line.rate);
      const cgst = number(line.cgst);
      const sgst = number(line.sgst);
      const igst = number(line.igst);
      const taxable = qty * rate;
      return {
        itemId: String(line.itemId || '').trim(),
        qty,
        rate,
        cgst,
        sgst,
        igst,
        receivingStoreId: line.receivingStoreId || line.storeId ? String(line.receivingStoreId || line.storeId).trim() : null,
        batchNo: line.batchNo ? String(line.batchNo).trim().toUpperCase() : null,
        mfgDate: line.mfgDate ? new Date(line.mfgDate) : null,
        expDate: line.expDate ? new Date(line.expDate) : null,
        totalAmount: taxable + (taxable * cgst / 100) + (taxable * sgst / 100) + (taxable * igst / 100)
      };
    })
    .filter(line => line.itemId && line.qty > 0);
};

router.get('/', async (req, res) => {
  try {
    const d = await prisma.purchaseBill.findMany({
      include: billInclude,
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, data: d });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { poId, grnId, invoiceNo, invoiceDate } = req.body;
    if (!poId) throw buildHttpError('Purchase Order select karein.');
    if (!grnId) throw buildHttpError('Approved GRN select karein.');
    if (!invoiceNo) throw buildHttpError('Purchase Bill invoice number required hai.');
    if (!invoiceDate) throw buildHttpError('Purchase Bill invoice date required hai.');

    const created = await prisma.$transaction(async (tx) => {
      const grn = await tx.gRN.findUnique({
        where: { id: grnId },
        include: {
          po: { include: { items: { include: { item: true } }, purchaseBills: true } },
          gatePass: true,
          incomingInspections: true
        }
      });
      if (!grn) throw buildHttpError('Selected GRN nahi mila.', 404);
      if (grn.poId !== poId) throw buildHttpError('Selected GRN is Purchase Order se linked nahi hai.');
      if (grn.status !== 'APPROVED') throw buildHttpError('Purchase Bill sirf approved GRN par banega.');

      const po = grn.po;
      if (!po) throw buildHttpError('Selected Purchase Order nahi mila.', 404);
      if (!['APPROVED', 'COMPLETED'].includes(po.status)) throw buildHttpError('Bill entry sirf approved Purchase Order par hogi.');

      const lines = normalizeLines(req.body);
      if (!lines.length) throw buildHttpError('At least one received item quantity required hai.');
      assertIncomingQcComplete(grn, lines);

      const poItems = new Map(po.items.map(item => [item.itemId, item]));
      const defaultBatchDates = fiscalYearDates(invoiceDate);
      const billedQty = await getAlreadyBilledQty(tx, poId);
      const grnBilledQty = await getAlreadyBilledQtyForGrn(tx, grnId);
      const grnAcceptedQty = getGrnAcceptedQtyByItem(grn);
      for (const line of lines) {
        const poLine = poItems.get(line.itemId);
        if (!poLine) throw buildHttpError('Selected item is Purchase Order ka part nahi hai.');
        const receivingStore = await resolveReceivingStore(tx, line.receivingStoreId);
        line.receivingStoreId = receivingStore.id;
        if (poLine.item?.batchNumberEnabled !== false) {
          if (!line.batchNo) {
            throw buildHttpError(`${poLine.item?.itemName || 'Item'} batch-enabled item hai. Batch No required hai.`);
          }
          if (!line.mfgDate) line.mfgDate = defaultBatchDates.mfgDate;
          if (!line.expDate) line.expDate = defaultBatchDates.expDate;
        }
        const balanceQty = qty3(number(poLine.qty) - (billedQty.get(line.itemId) || 0));
        if (line.qty > balanceQty + 0.0001) {
          throw buildHttpError(`Received qty PO balance se zyada hai. Balance: ${formatQty(balanceQty)}`);
        }
        const grnBalanceQty = qty3((grnAcceptedQty.get(line.itemId) || 0) - (grnBilledQty.get(line.itemId) || 0));
        if (line.qty > grnBalanceQty + 0.0001) {
          throw buildHttpError(`Bill qty approved GRN balance se zyada hai. GRN balance: ${formatQty(grnBalanceQty)}`);
        }
        if (Math.abs(number(line.rate) - number(poLine.rate)) > 0.0001) {
          throw buildHttpError(`${poLine.item?.itemName || 'Item'} ka invoice rate PO rate se match nahi hai. PO Rate: ${poLine.rate}, Invoice Rate: ${line.rate}. Rate change ke liye pehle PO amendment/approval required hai.`, 409);
        }
      }

      const baseBillNo = await nextBillBaseNo(tx);
      const invoiceDateValue = new Date(invoiceDate);
      const rows = [];
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        rows.push(await tx.purchaseBill.create({
          data: {
            billNo: lines.length === 1 ? baseBillNo : `${baseBillNo}-${String(index + 1).padStart(2, '0')}`,
            poId,
            grnId,
            vendorId: po.vendorId,
            itemId: line.itemId,
            receivingStoreId: line.receivingStoreId,
            invoiceNo,
            invoiceDate: invoiceDateValue,
            batchNo: line.batchNo,
            mfgDate: line.mfgDate,
            expDate: line.expDate,
            qty: line.qty,
            rate: line.rate,
            cgst: line.cgst,
            sgst: line.sgst,
            igst: line.igst,
            totalAmount: line.totalAmount,
            status: 'PENDING'
          },
          include: billInclude
        }));
      }
      return rows;
    });

    req.app.get('io')?.emit('purchase-bill:created', { invoiceNo, poId, lines: created.length });
    res.status(201).json({ success: true, data: created });
  } catch (e) {
    res.status(e.statusCode || 500).json({ success: false, message: e.message });
  }
});

const approveBill = async (req, res) => {
  try {
    const status = String(req.body.status || '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) {
      throw buildHttpError('Valid bill approval status select karein.');
    }
    const existing = await prisma.purchaseBill.findUnique({ where: { id: req.params.id }, select: { status: true, billNo: true } });
    if (!existing) throw buildHttpError('Purchase Bill record nahi mila.', 404);
    if (existing.status === 'APPROVED' && status !== 'APPROVED') {
      throw buildHttpError(`Purchase Bill ${existing.billNo || ''} approved ho chuka hai. Approved bill ko reopen/reject nahi kar sakte.`, 409);
    }
    const d = await prisma.$transaction(async (tx) => {
      const updated = await tx.purchaseBill.update({
        where: { id: req.params.id },
        data: {
          status,
          approvedById: req.user.id,
          approvalDate: new Date(),
          approvalRemark: req.body.approvalRemark || null
        },
        include: billInclude
      });
      if (status === 'APPROVED') await linkApprovedBillStock(tx, updated.id);
      return tx.purchaseBill.findUnique({ where: { id: updated.id }, include: billInclude });
    });
    req.app.get('io')?.emit('purchase-bill:approved', { billNo: d.billNo, status });
    res.json({ success: true, data: d });
  } catch (e) {
    res.status(e.statusCode || 500).json({ success: false, message: e.message });
  }
};

router.put('/:id/approve', approveBill);
router.post('/:id/approve', approveBill);

router.delete('/:id', async (req, res) => {
  try {
    const { bill, blockers } = await getBillDeleteBlockers(prisma, req.params.id);
    if (blockers.length) {
      throw buildHttpError(`Purchase Bill ${bill.billNo || ''} delete blocked. ${blockers.join(', ')}. Pehle proper reversal/approval unlock process karein.`, 409);
    }
    await prisma.purchaseBill.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Deleted' });
  } catch (e) {
    res.status(e.statusCode || 500).json({ success: false, message: e.message });
  }
});

module.exports = router;
