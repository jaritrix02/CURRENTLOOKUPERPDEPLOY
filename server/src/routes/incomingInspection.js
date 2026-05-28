const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect } = require('../middleware/auth');
const { generateUniqueCode } = require('../utils/codeGenerator');
const prisma = new PrismaClient();
router.use(protect);
const inspectionInclude = {
  grn: {
    include: {
      po: { include: { vendor: true, items: { include: { item: { include: { unit: true } } } } } },
      gatePass: { include: { vendor: true } },
      purchaseBills: true
    }
  },
  item: { include: { unit: true } }
};

const number = (value) => {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const qty3 = (value) => Number(number(value).toFixed(3));
const formatQty = (value) => qty3(value).toLocaleString('en-IN', { maximumFractionDigits: 3 });

const buildHttpError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getGrnReceivedQtyByItem = (grn, itemId) => {
  const lines = Array.isArray(grn?.lineItems) ? grn.lineItems : [];
  if (!lines.length) return qty3(grn?.receivedQty);
  if (!itemId) return qty3(lines.reduce((sum, line) => sum + number(line.receivedQty), 0));
  return qty3(lines
    .filter(line => line.itemId === itemId)
    .reduce((sum, line) => sum + number(line.receivedQty), 0));
};

const normalizeInspectionQty = (body, grn) => {
  const receivedQty = qty3(body.receivedQty || getGrnReceivedQtyByItem(grn, body.itemId || null));
  const acceptedQty = qty3(body.acceptedQty);
  const rejectedQty = qty3(body.rejectedQty);
  if (receivedQty <= 0) throw buildHttpError('Incoming QC ke liye received qty available nahi hai.');
  if (acceptedQty < 0 || rejectedQty < 0) throw buildHttpError('Accepted/rejected qty valid honi chahiye.');
  if (Math.abs((acceptedQty + rejectedQty) - receivedQty) > 0.0001) {
    throw buildHttpError(`Accepted + rejected qty received qty ke equal honi chahiye. Received: ${formatQty(receivedQty)}`);
  }
  return { receivedQty, acceptedQty, rejectedQty };
};

const inspectionResultFromQty = ({ acceptedQty, rejectedQty }, qcRows) => {
  if (acceptedQty <= 0 && rejectedQty > 0) return 'FAIL';
  if (acceptedQty > 0 && rejectedQty > 0) return 'PARTIAL';
  return getQcResult(qcRows);
};

const recalculateGrnQcTotals = async (tx, grnId) => {
  const inspections = await tx.incomingInspection.findMany({
    where: { grnId },
    select: { status: true, acceptedQty: true, rejectedQty: true }
  });
  const acceptedQty = qty3(inspections
    .filter(inspection => inspection.status === 'APPROVED')
    .reduce((sum, inspection) => sum + number(inspection.acceptedQty), 0));
  const rejectedQty = qty3(inspections
    .filter(inspection => inspection.status !== 'PENDING')
    .reduce((sum, inspection) => sum + number(inspection.rejectedQty), 0));
  await tx.gRN.update({ where: { id: grnId }, data: { acceptedQty, rejectedQty } });
};

const recalculatePurchaseOrderStatus = async (tx, poId) => {
  if (!poId) return;
  const po = await tx.purchaseOrder.findUnique({
    where: { id: poId },
    include: {
      items: true,
      grns: {
        where: { status: 'APPROVED' },
        include: { incomingInspections: true }
      }
    }
  });
  if (!po || !['APPROVED', 'COMPLETED'].includes(po.status)) return;
  const acceptedByItem = new Map();
  po.grns.forEach(grn => {
    (grn.incomingInspections || []).forEach(inspection => {
      if (inspection.status !== 'APPROVED' || !inspection.itemId) return;
      acceptedByItem.set(inspection.itemId, (acceptedByItem.get(inspection.itemId) || 0) + number(inspection.acceptedQty));
    });
  });
  const fullyAccepted = po.items.length > 0 && po.items.every(item => (
    (acceptedByItem.get(item.itemId) || 0) + 0.0001 >= number(item.qty)
  ));
  const nextStatus = fullyAccepted ? 'COMPLETED' : 'APPROVED';
  if (po.status !== nextStatus) await tx.purchaseOrder.update({ where: { id: poId }, data: { status: nextStatus } });
};

const linkedPurchaseBillsForInspection = (inspection) => (
  (inspection?.grn?.purchaseBills || []).filter(bill => (
    bill.status !== 'REJECTED'
    && (!inspection.itemId || !bill.itemId || bill.itemId === inspection.itemId)
  ))
);

const normalizeQcRows = (rows = []) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(row => {
    const type = String(row.type || 'RANGE').toUpperCase();
    const observed = row.observed === '' || row.observed === null || row.observed === undefined ? null : Number(row.observed);
    const min = row.minValue === '' || row.minValue === null || row.minValue === undefined ? null : Number(row.minValue);
    const max = row.maxValue === '' || row.maxValue === null || row.maxValue === undefined ? null : Number(row.maxValue);
    const expectedValue = row.expectedValue === '' || row.expectedValue === null || row.expectedValue === undefined ? '' : String(row.expectedValue).trim();
    const textObservation = String(row.observation || row.observed || '').trim();
    const hasNumeric = observed !== null && Number.isFinite(observed);
    let pass;
    if (['TEXT', 'OBSERVATION', 'YES_NO'].includes(type)) {
      pass = expectedValue
        ? textObservation.toUpperCase() === expectedValue.toUpperCase()
        : textObservation.length > 0;
    } else {
      pass = hasNumeric && (min === null || observed >= min) && (max === null || observed <= max);
    }
    return {
      parameterId: row.parameterId || null,
      name: row.name || row.label || 'QC Parameter',
      unit: row.unit || '',
      type,
      minValue: min,
      maxValue: max,
      expectedValue,
      observed: hasNumeric ? observed : row.observed || '',
      observation: row.observation || '',
      pass
    };
  });
};

const getQcResult = (rows) => rows.length && rows.every(row => row.pass) ? 'PASS' : 'FAIL';

router.get('/', async (req,res) => {
  try { const d = await prisma.incomingInspection.findMany({include: inspectionInclude, orderBy:{date:'desc'}}); res.json({success:true,data:d}); }
  catch(e){ res.status(500).json({success:false,message:e.message}); }
});
router.post('/', async (req,res) => {
  try {
    const qcRows = normalizeQcRows(req.body.qcObservations || req.body.qcParameters || []);
    if (!req.body.grnId) {
      return res.status(400).json({ success:false, message:'Incoming QC se pehle approved GRN create/select karein.' });
    }
    const grn = await prisma.gRN.findUnique({ where: { id: req.body.grnId }, include: { incomingInspections: true } });
    if (!grn) return res.status(404).json({ success:false, message:'Receipt record nahi mila.' });
    if (grn.status !== 'APPROVED') return res.status(400).json({ success:false, message:'Incoming inspection sirf approved receipt ke baad banegi.' });
    if (grn.incomingInspections.some(inspection => (inspection.itemId || null) === (req.body.itemId || null))) {
      return res.status(409).json({ success:false, message:'Is receipt item ke liye incoming inspection already created hai.' });
    }
    const qty = normalizeInspectionQty(req.body, grn);
    const qcResult = inspectionResultFromQty(qty, qcRows);
    const inspectionNo = await generateUniqueCode({
      prisma,
      model: 'incomingInspection',
      field: 'inspectionNo',
      prefix: 'IQC',
      length: 6
    });
    const d = await prisma.$transaction(async (tx) => {
      const created = await tx.incomingInspection.create({
        data: {
          grnId: grn.id,
          itemId: req.body.itemId || null,
          receivedQty: qty.receivedQty,
          acceptedQty: qty.acceptedQty,
          rejectedQty: qty.rejectedQty,
          remark: req.body.remark || null,
          qcParameters: qcRows,
          qcObservations: qcRows,
          qcResult,
          status: qty.acceptedQty > 0 ? 'APPROVED' : 'REJECTED',
          inspectedBy: req.user.name || req.user.email || 'SYSTEM',
          inspectionNo: inspectionNo
        },
        include: inspectionInclude
      });
      await recalculateGrnQcTotals(tx, grn.id);
      await recalculatePurchaseOrderStatus(tx, grn.poId);
      return created;
    });
    res.status(201).json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});
router.put('/:id', async (req,res) => {
  try {
    const existing = await prisma.incomingInspection.findUnique({
      where:{ id:req.params.id },
      include:{
        grn: {
          include: {
            purchaseBills: { select: { billNo: true, itemId: true, status: true } }
          }
        }
      }
    });
    if (!existing) return res.status(404).json({ success:false, message:'Incoming inspection record nahi mila.' });
    const linkedBills = linkedPurchaseBillsForInspection(existing);
    if (linkedBills.length) {
      const linkedText = linkedBills.map(bill => bill.billNo).filter(Boolean).slice(0, 5).join(', ');
      throw buildHttpError(`Incoming Inspection edit blocked. Is QC ke baad Purchase Bill ban chuka hai: ${linkedText || 'linked bill'}. Pehle bill reversal/delete karein.`, 409);
    }
    if (req.body.status === 'APPROVED' && existing.grn?.status !== 'APPROVED') {
      return res.status(400).json({ success:false, message:'Incoming inspection approval se pehle receipt approved hona chahiye.' });
    }
    const qcRows = req.body.qcObservations || req.body.qcParameters ? normalizeQcRows(req.body.qcObservations || req.body.qcParameters) : null;
    const data = { ...req.body };
    delete data.grn;
    delete data.item;
    const qty = normalizeInspectionQty({ ...existing, ...req.body, itemId: existing.itemId }, existing.grn);
    data.receivedQty = qty.receivedQty;
    data.acceptedQty = qty.acceptedQty;
    data.rejectedQty = qty.rejectedQty;
    if (qcRows) {
      data.qcParameters = qcRows;
      data.qcObservations = qcRows;
    }
    data.qcResult = inspectionResultFromQty(qty, qcRows || existing.qcObservations || existing.qcParameters || []);
    data.status = qty.acceptedQty > 0 ? 'APPROVED' : 'REJECTED';
    const d = await prisma.$transaction(async (tx) => {
      const updated = await tx.incomingInspection.update({where:{id:req.params.id},data,include: inspectionInclude});
      await recalculateGrnQcTotals(tx, existing.grnId);
      await recalculatePurchaseOrderStatus(tx, existing.grn?.poId);
      return updated;
    });
    res.json({success:true,data:d});
  }
  catch(e){ res.status(e.statusCode || 500).json({success:false,message:e.message}); }
});
router.delete('/:id', async (req,res) => {
  try {
    const inspection = await prisma.incomingInspection.findUnique({
      where: { id: req.params.id },
      include: {
        grn: {
          include: {
            purchaseBills: { select: { billNo: true, itemId: true, status: true } }
          }
        }
      }
    });
    if (!inspection) throw buildHttpError('Incoming inspection record nahi mila.', 404);

    const linkedBills = linkedPurchaseBillsForInspection(inspection);
    if (linkedBills.length) {
      const linkedText = linkedBills.map(bill => bill.billNo).filter(Boolean).slice(0, 5).join(', ');
      throw buildHttpError(`Incoming Inspection delete blocked. Is QC ke baad Purchase Bill ban chuka hai: ${linkedText || 'linked bill'}. Pehle bill reversal/delete karein.`, 409);
    }

    await prisma.$transaction(async (tx) => {
      await tx.incomingInspection.delete({where:{id:req.params.id}});
      await recalculateGrnQcTotals(tx, inspection.grnId);
      await recalculatePurchaseOrderStatus(tx, inspection.grn?.poId);
    });
    res.json({success:true,message:'Deleted'});
  }
  catch(e){ res.status(e.statusCode || 500).json({success:false,message:e.message}); }
});
module.exports = router;
