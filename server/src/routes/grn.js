const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect } = require('../middleware/auth');
const { generateUniqueCode } = require('../utils/codeGenerator');
const prisma = new PrismaClient();
router.use(protect);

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

const normalizeLineItems = (lineItems = []) => {
  if (!Array.isArray(lineItems)) return [];
  return lineItems
    .map((line, index) => ({
      lineKey: String(line.lineKey || line.poItemId || line.itemId || `line-${index}`),
      poItemId: line.poItemId || null,
      itemId: line.itemId || null,
      itemName: line.itemName || '',
      itemCode: line.itemCode || '',
      unit: line.unit || '',
      orderQty: number(line.orderQty),
      gateQty: number(line.gateQty),
      receivedQty: number(line.receivedQty),
      acceptedQty: 0,
      rejectedQty: 0,
      poRate: number(line.poRate),
      receivedRate: number(line.receivedRate)
    }))
    .filter(line => line.itemId && line.receivedQty > 0);
};

const validateLineItems = ({ lineItems, gatePassQty, requirePoMatch = false }) => {
  if (!lineItems.length) throw new Error('Kam se kam ek GRN item line required hai.');
  for (const line of lineItems) {
    if (line.receivedQty <= 0) throw new Error('GRN line received qty valid honi chahiye.');
    if (requirePoMatch && line.orderQty > 0 && line.receivedQty > line.orderQty) {
      throw new Error(`${line.itemName || line.itemId} received qty PO order qty se zyada nahi ho sakti.`);
    }
  }
  const totalReceived = qty3(lineItems.reduce((sum, line) => sum + line.receivedQty, 0));
  const gateQty = qty3(gatePassQty);
  if (gateQty && Math.abs(totalReceived - gateQty) > 0.0001) {
    throw new Error(`Total GRN received qty Gate Pass qty ke equal honi chahiye. Gate Pass qty: ${formatQty(gateQty)}, GRN qty: ${formatQty(totalReceived)}`);
  }
  return {
    received: totalReceived,
    accepted: 0,
    rejected: 0
  };
};

const buildPoLineItems = (gatePass) => {
  const poItems = gatePass?.po?.items || [];
  return poItems.map(item => {
    return {
      lineKey: item.id,
      poItemId: item.id,
      itemId: item.itemId,
      itemName: item.item?.itemName || '',
      itemCode: item.item?.itemCode || '',
      unit: item.item?.unit?.unitCode || '',
      orderQty: number(item.qty),
      gateQty: 0,
      receivedQty: 0,
      acceptedQty: 0,
      rejectedQty: 0,
      poRate: number(item.rate),
      receivedRate: number(item.rate)
    };
  });
};

const getAlreadyReceivedByPoItem = async (tx, poId, excludeGrnId = null) => {
  if (!poId) return new Map();
  const grns = await tx.gRN.findMany({
    where: {
      poId,
      status: { not: 'REJECTED' },
      ...(excludeGrnId ? { id: { not: excludeGrnId } } : {})
    },
    select: { lineItems: true }
  });
  const received = new Map();
  grns.forEach(grn => {
    normalizeLineItems(grn.lineItems || []).forEach(line => {
      const key = line.poItemId || line.itemId;
      received.set(key, (received.get(key) || 0) + number(line.receivedQty));
    });
  });
  return received;
};

const getApprovedReturnQtyByItem = async (tx, poId) => {
  if (!poId) return new Map();
  const returns = await tx.purchaseReturn.findMany({
    where: {
      status: 'APPROVED',
      grn: { poId }
    },
    include: {
      grn: {
        select: {
          lineItems: true,
          incomingInspections: true
        }
      }
    }
  });
  const returnedByItem = new Map();
  returns.forEach(row => {
    const inspections = (row.grn?.incomingInspections || [])
      .filter(inspection => inspection.status !== 'PENDING' && inspection.itemId && number(inspection.rejectedQty) > 0);
    const totalRejected = inspections.reduce((sum, inspection) => sum + number(inspection.rejectedQty), 0);
    if (totalRejected > 0) {
      inspections.forEach(inspection => {
        const shareQty = number(row.returnQty) * (number(inspection.rejectedQty) / totalRejected);
        returnedByItem.set(inspection.itemId, qty3((returnedByItem.get(inspection.itemId) || 0) + shareQty));
      });
      return;
    }
    const lines = normalizeLineItems(row.grn?.lineItems || []).filter(line => line.itemId);
    if (lines.length === 1) {
      returnedByItem.set(lines[0].itemId, qty3((returnedByItem.get(lines[0].itemId) || 0) + number(row.returnQty)));
    }
  });
  return returnedByItem;
};

const assertPoLineBalance = async (tx, po, lineItems, excludeGrnId = null) => {
  if (!po?.id) return;
  const poItems = new Map((po.items || []).map(item => [item.id, item]));
  const alreadyReceived = await getAlreadyReceivedByPoItem(tx, po.id, excludeGrnId);
  const approvedReturns = await getApprovedReturnQtyByItem(tx, po.id);
  for (const line of lineItems) {
    const poLine = poItems.get(line.poItemId);
    if (!poLine) throw new Error(`${line.itemName || line.itemId} selected Purchase Order ka part nahi hai.`);
    const usedQty = alreadyReceived.get(line.poItemId) || 0;
    const replacementQty = approvedReturns.get(poLine.itemId) || 0;
    const balanceQty = qty3(Math.max(0, number(poLine.qty) + replacementQty - usedQty));
    if (line.receivedQty > balanceQty + 0.0001) {
      throw new Error(`${line.itemName || line.itemId} ki GRN qty PO balance se zyada hai. Balance qty: ${formatQty(balanceQty)}`);
    }
  }
};

const recalculatePurchaseOrderStatus = async (tx, poId) => {
  if (!poId) return;
  const po = await tx.purchaseOrder.findUnique({
    where: { id: poId },
    include: {
      items: true,
      grns: {
        where: { status: 'APPROVED' },
        select: { lineItems: true, incomingInspections: true }
      }
    }
  });
  if (!po || !['APPROVED', 'COMPLETED'].includes(po.status)) return;

  const acceptedByLine = new Map();
  po.grns.forEach(grn => {
    (grn.incomingInspections || []).forEach(inspection => {
      if (inspection.status !== 'APPROVED') return;
      const key = inspection.itemId;
      if (!key) return;
      acceptedByLine.set(key, (acceptedByLine.get(key) || 0) + number(inspection.acceptedQty));
    });
  });

  const hasItems = po.items.length > 0;
  const fullyAccepted = hasItems && po.items.every(item => {
    const acceptedQty = acceptedByLine.get(item.id) || acceptedByLine.get(item.itemId) || 0;
    return acceptedQty + 0.0001 >= number(item.qty);
  });
  const nextStatus = fullyAccepted ? 'COMPLETED' : 'APPROVED';
  if (po.status !== nextStatus) {
    await tx.purchaseOrder.update({ where: { id: poId }, data: { status: nextStatus } });
  }
};

router.get('/', async (req,res) => {
  try {
    const where = req.query.status ? { status: String(req.query.status).toUpperCase() } : {};
    const d = await prisma.gRN.findMany({
      where,
      include:{
        po:{include:{vendor:true, items:{include:{item:{include:{unit:true,gst:true}}}}}},
        gatePass:{include:{vendor:true}},
        purchaseBills:true,
        incomingInspections:{include:{item:true}}
      },
      orderBy:{date:'desc'}
    });
    res.json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});
router.post('/', async (req,res) => {
  try {
    const { date, poId, gatePassId, lineItems, ...rest } = req.body;
    if (!gatePassId) return res.status(400).json({ success: false, message: 'GRN approval ke liye Gate Pass reference required hai.' });
    const gatePass = await prisma.gatePass.findUnique({
      where: { id: gatePassId },
      include: { po: { include: { items: { include: { item: { include: { unit: true } } } } } }, vendor: true }
    });
    if (!gatePass) return res.status(404).json({ success: false, message: 'Gate Pass record nahi mila.' });
    const resolvedPoId = gatePass.poId || poId || null;
    const cleanLineItems = normalizeLineItems(lineItems?.length ? lineItems : buildPoLineItems(gatePass));
    const totals = validateLineItems({ lineItems: cleanLineItems, gatePassQty: gatePass.receivedQty, requirePoMatch: Boolean(resolvedPoId) });
    const existing = await prisma.gRN.findFirst({
      where: { gatePassId, status: { not: 'REJECTED' } },
      select: { grnNo: true }
    });
    if (existing) return res.status(409).json({ success: false, message: `Is Gate Pass ke liye GRN already created hai: ${existing.grnNo}` });
    if (resolvedPoId) await assertPoLineBalance(prisma, gatePass.po, cleanLineItems);

    const grnNo = await generateUniqueCode({
      prisma,
      model: 'gRN',
      field: 'grnNo',
      prefix: 'GRN',
      length: 6
    });
    const d = await prisma.gRN.create({ 
      data:{
        ...rest, 
        poId: resolvedPoId,
        gatePassId,
        receivedQty: totals.received,
        acceptedQty: totals.accepted,
        rejectedQty: totals.rejected,
        lineItems: cleanLineItems,
        grnNo,
        date: date ? new Date(date) : new Date(),
        status: 'PENDING'
      }, 
      include:{po:{include:{vendor:true, items:{include:{item:{include:{unit:true,gst:true}}}}}}, gatePass:{include:{vendor:true}}, purchaseBills:true} 
    });

    res.status(201).json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});

router.put('/:id', async (req,res) => {
  try {
    const current = await prisma.gRN.findUnique({ where: { id: req.params.id }, include: { gatePass: true, po: { include: { items: true } }, purchaseBills: true, incomingInspections: true } });
    if (!current) return res.status(404).json({ success:false, message:'GRN record nahi mila.' });
    if (current.status === 'APPROVED' || current.purchaseBills.length || current.incomingInspections.some(inspection => inspection.status !== 'REJECTED')) {
      return res.status(400).json({ success:false, message:'Approved/billed/inspected GRN edit nahi ho sakta.' });
    }
    const cleanLineItems = normalizeLineItems(req.body.lineItems || current.lineItems || []);
    const totals = validateLineItems({ lineItems: cleanLineItems, gatePassQty: current.gatePass?.receivedQty, requirePoMatch: Boolean(current.poId) });
    if (current.poId) await assertPoLineBalance(prisma, current.po, cleanLineItems, current.id);
    const d = await prisma.gRN.update({
      where: { id: req.params.id },
      data: { receivedQty: totals.received, acceptedQty: totals.accepted, rejectedQty: totals.rejected, lineItems: cleanLineItems },
      include:{po:{include:{vendor:true, items:{include:{item:{include:{unit:true,gst:true}}}}}}, gatePass:{include:{vendor:true}}, purchaseBills:true}
    });
    res.json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});

router.put('/:id/approve', async (req,res) => {
  try {
    const status = String(req.body.status || '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) return res.status(400).json({ success:false, message:'Valid GRN approval status select karein.' });
    const d = await prisma.$transaction(async (tx) => {
      const current = await tx.gRN.findUnique({
        where: { id: req.params.id },
        include: { po: { include: { items: true } } }
      });
      if (!current) throw new Error('GRN not found');
      const updated = await tx.gRN.update({ where:{id:req.params.id}, data:{status}, include:{po:{include:{vendor:true, items:true}},gatePass:{include:{vendor:true}}} });
      await recalculatePurchaseOrderStatus(tx, current.poId);

      return updated;
    });
    res.json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});

router.delete('/:id', async (req, res) => {
  try {
    await prisma.$transaction(async (tx) => {
      const grn = await tx.gRN.findUnique({
        where: { id: req.params.id },
        include: {
          purchaseReturns: { select: { returnNo: true } },
          incomingInspections: { select: { inspectionNo: true, status: true } },
          qcReports: { select: { qcNo: true } },
          purchaseBills: { select: { billNo: true, status: true } }
        }
      });
      if (!grn) throw buildHttpError('GRN record nahi mila.', 404);
      const linkedStages = [
        ...(grn.purchaseReturns || []).map(item => `Purchase Return ${item.returnNo || ''}`.trim()),
        ...(grn.incomingInspections || []).map(item => `Incoming Inspection ${item.inspectionNo || ''}`.trim()),
        ...(grn.qcReports || []).map(item => `QC Report ${item.qcNo || ''}`.trim()),
        ...(grn.purchaseBills || []).map(item => `Purchase Bill ${item.billNo || ''}`.trim())
      ].filter(Boolean);
      if (linkedStages.length) {
        throw buildHttpError(`GRN delete blocked. Is GRN se linked record maujood hai: ${linkedStages.join(', ')}. Pehle child records/reversal complete karein.`, 409);
      }
      await tx.gRN.delete({ where: { id: req.params.id } });
    });
    res.json({ success: true, message: 'Deleted' });
  } catch(e){ res.status(e.statusCode || 500).json({success:false,message:e.message}); }
});
module.exports = router;
