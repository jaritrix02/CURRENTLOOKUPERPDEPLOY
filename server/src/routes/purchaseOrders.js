const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect } = require('../middleware/auth');
const prisma = new PrismaClient();
router.use(protect);

const purchaseOrderInclude = {
  vendor: true,
  indent: {
    include: {
      requestedBy: { select: { name: true, employeeCode: true, department: true } },
      items: { include: { item: { include: { unit: true, gst: true } } } }
    }
  },
  items: { include: { item: { include: { unit: true, gst: true } } } },
  gatePasses: true,
  grns: { include: { qcReports: true, incomingInspections: true, purchaseReturns: true } },
  purchaseBills: true
};

const purchaseOrderListInclude = {
  vendor: true,
  indent: {
    include: {
      requestedBy: { select: { name: true, employeeCode: true, department: true } }
    }
  },
  items: { include: { item: { include: { unit: true, gst: true } } } },
  gatePasses: true,
  grns: { include: { qcReports: true, incomingInspections: true, purchaseReturns: true } },
  purchaseBills: true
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

const linkedStageText = (po) => {
  const stages = [
    ...(po.gatePasses || []).map(gate => `Gate Pass ${gate.gatePassNo || ''}`.trim()),
    ...(po.grns || []).map(grn => `GRN ${grn.grnNo || ''}`.trim()),
    ...(po.purchaseBills || []).map(bill => `Purchase Bill ${bill.billNo || ''}`.trim())
  ].filter(Boolean);
  return stages.join(', ');
};

const normalizeRequestMode = (value) => {
  const normalized = String(value || 'BOTH_LEVEL').trim().toUpperCase();
  return ['PURCHASE_PROCESS', 'INTERNAL_REQUESTED', 'BOTH_LEVEL'].includes(normalized) ? normalized : 'BOTH_LEVEL';
};

const getIndentPurchaseQty = (item, requestMode) => {
  const requested = Number(item.requestQty || 0) - Number(item.shortQty || 0) - Number(item.closedQty || 0);
  if (requestMode === 'INTERNAL_REQUESTED') return 0;
  if (requestMode === 'BOTH_LEVEL') return Math.max(0, requested - Number(item.stockInHand || 0));
  return Math.max(0, requested);
};

const normalizePoItems = (items = []) => items
  .map(i => ({
    itemId: i.itemId,
    qty: Number(i.qty || i.requestQty || 0),
    rate: Number(i.rate || i.lastPrice || 0),
    cgst: Number(i.cgst || 0),
    sgst: Number(i.sgst || 0),
    igst: Number(i.igst || 0)
  }))
  .filter(i => i.itemId && i.qty > 0)
  .map(i => ({ ...i, amount: i.qty * i.rate }));

const lineGrossAmount = (line) => {
  const taxable = Number(line.amount || 0);
  const gstRate = Number(line.cgst || 0) + Number(line.sgst || 0) + Number(line.igst || 0);
  return taxable + (taxable * gstRate / 100);
};

const normalizeOptionalString = (value) => {
  const text = value === undefined || value === null ? '' : String(value).trim();
  return text || null;
};

const normalizeChargesBreakup = (value = {}) => {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    discount: Number(source.discount || 0),
    freightCharge: Number(source.freightCharge || 0),
    packingCharge: Number(source.packingCharge || 0),
    insuranceCharge: Number(source.insuranceCharge || 0),
    otherCharge: Number(source.otherCharge || 0),
    roundOff: Number(source.roundOff || 0)
  };
};

const chargesNetAmount = (charges = {}) =>
  Number(charges.freightCharge || 0)
  + Number(charges.packingCharge || 0)
  + Number(charges.insuranceCharge || 0)
  + Number(charges.otherCharge || 0)
  + Number(charges.roundOff || 0)
  - Number(charges.discount || 0);

const generatePurchaseOrderNo = async (tx = prisma) => {
  const prefix = 'NU/CRK/';
  const rows = await tx.purchaseOrder.findMany({
    where: { poNo: { startsWith: prefix } },
    select: { poNo: true }
  });
  const highest = rows.reduce((max, row) => {
    const suffix = Number(String(row.poNo || '').replace(prefix, ''));
    return Number.isFinite(suffix) ? Math.max(max, suffix) : max;
  }, 0);

  for (let next = highest + 1; next < highest + 1000; next += 1) {
    const candidate = `${prefix}${String(next).padStart(3, '0')}`;
    const exists = await tx.purchaseOrder.findUnique({ where: { poNo: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }
  throw buildHttpError('Purchase Order number generate nahi ho paaya. Please retry.', 500);
};

const getBilledQtyByItem = (po) => {
  const totals = new Map();
  (po.purchaseBills || []).forEach(bill => {
    if (bill.status === 'REJECTED') return;
    totals.set(bill.itemId, (totals.get(bill.itemId) || 0) + Number(bill.qty || 0));
  });
  return totals;
};

const getGrnQtyByPoItem = (po) => {
  const totals = new Map();
  (po.grns || []).forEach(grn => {
    if (grn.status !== 'APPROVED' || !Array.isArray(grn.lineItems)) return;
    grn.lineItems.forEach(line => {
      const key = line.poItemId || line.itemId;
      if (!key) return;
      const current = totals.get(key) || { receivedQty: 0, acceptedQty: 0, rejectedQty: 0 };
      totals.set(key, {
        receivedQty: qty3(current.receivedQty + Number(line.receivedQty || 0)),
        acceptedQty: current.acceptedQty,
        rejectedQty: current.rejectedQty
      });
    });
    (grn.incomingInspections || []).forEach(inspection => {
      if (!inspection.itemId || inspection.status === 'PENDING') return;
      const poLine = (po.items || []).find(item => item.itemId === inspection.itemId);
      const key = poLine?.id || inspection.itemId;
      const current = totals.get(key) || { receivedQty: 0, acceptedQty: 0, rejectedQty: 0 };
      totals.set(key, {
        receivedQty: current.receivedQty,
        acceptedQty: qty3(current.acceptedQty + Number(inspection.acceptedQty || 0)),
        rejectedQty: qty3(current.rejectedQty + Number(inspection.rejectedQty || 0))
      });
    });
  });
  return totals;
};

const getApprovedReturnQtyByItem = (po) => {
  const totals = new Map();
  (po.grns || []).forEach(grn => {
    const returns = (grn.purchaseReturns || []).filter(row => row.status === 'APPROVED');
    if (!returns.length) return;
    const returnQty = returns.reduce((sum, row) => sum + number(row.returnQty), 0);
    const inspections = (grn.incomingInspections || [])
      .filter(inspection => inspection.status !== 'PENDING' && inspection.itemId && number(inspection.rejectedQty) > 0);
    const totalRejected = inspections.reduce((sum, inspection) => sum + number(inspection.rejectedQty), 0);
    if (totalRejected > 0) {
      inspections.forEach(inspection => {
        const poLine = (po.items || []).find(item => item.itemId === inspection.itemId);
        const key = poLine?.id || inspection.itemId;
        const shareQty = returnQty * (number(inspection.rejectedQty) / totalRejected);
        totals.set(key, qty3((totals.get(key) || 0) + shareQty));
      });
      return;
    }
    const lines = Array.isArray(grn.lineItems) ? grn.lineItems.filter(line => line.itemId) : [];
    if (lines.length === 1) {
      const key = lines[0].poItemId || lines[0].itemId;
      totals.set(key, qty3((totals.get(key) || 0) + returnQty));
    }
  });
  return totals;
};

const hasOpenBillableQty = (po) => {
  if (!['APPROVED', 'COMPLETED'].includes(po.status)) return false;
  const billed = getBilledQtyByItem(po);
  return (po.items || []).some(line => Number(line.qty || 0) > (billed.get(line.itemId) || 0));
};

const attachReceivingSummary = (po) => {
  const grnQty = getGrnQtyByPoItem(po);
  const returnQty = getApprovedReturnQtyByItem(po);
  let orderedTotal = 0;
  let receivedTotal = 0;
  let acceptedTotal = 0;
  let rejectedTotal = 0;
  let returnedTotal = 0;
  return {
    ...po,
    items: (po.items || []).map(line => {
      const received = grnQty.get(line.id) || grnQty.get(line.itemId) || {};
      const returnedQty = qty3(returnQty.get(line.id) || returnQty.get(line.itemId) || 0);
      const orderQty = qty3(line.qty);
      const receivedQty = qty3(received.receivedQty);
      const acceptedQty = qty3(received.acceptedQty);
      const rejectedQty = qty3(received.rejectedQty);
      const balanceQty = qty3(Math.max(0, orderQty - acceptedQty));
      orderedTotal = qty3(orderedTotal + orderQty);
      receivedTotal = qty3(receivedTotal + receivedQty);
      acceptedTotal = qty3(acceptedTotal + acceptedQty);
      rejectedTotal = qty3(rejectedTotal + rejectedQty);
      returnedTotal = qty3(returnedTotal + returnedQty);
      return { ...line, receivedQty, acceptedQty, rejectedQty, returnedQty, balanceQty };
    }),
    receivingSummary: {
      orderedQty: orderedTotal,
      receivedQty: receivedTotal,
      acceptedQty: acceptedTotal,
      rejectedQty: rejectedTotal,
      returnedQty: returnedTotal,
      gatePassAllowedQty: qty3(orderedTotal + returnedTotal),
      balanceQty: qty3(Math.max(0, orderedTotal - acceptedTotal)),
      fulfillmentStatus: acceptedTotal <= 0 ? 'NOT_RECEIVED' : acceptedTotal >= orderedTotal ? 'FULLY_RECEIVED' : 'PARTIAL_RECEIVED'
    },
    isBillingComplete: !hasOpenBillableQty(po)
  };
};

router.get('/', async (req,res) => {
  try {
    const { status, search, billable } = req.query;
    const where = {};
    if (status) where.status = status;
    if (search) where.poNo = { contains: search, mode:'insensitive' };
    const d = await prisma.purchaseOrder.findMany({
      where, 
      include: purchaseOrderListInclude,

      orderBy:{createdAt:'desc'}
    });

    const enriched = d.map(attachReceivingSummary);
    res.json({success:true,data: billable === 'true' ? enriched.filter(hasOpenBillableQty) : enriched});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});
router.post('/', async (req,res) => {
  try {
    const {
      indentId,
      vendorId,
      transporterId,
      transporterName,
      deliveryDate,
      deliveryTime,
      orderReferenceNo,
      quotationNo,
      modeOfDispatch,
      paymentMode,
      deliveryTerms,
      orderSchedule,
      termsConditions,
      attachmentRefs,
      chargesBreakup,
      paymentTerms,
      validity,
      warranty,
      freight,
      packing,
      remarks
    } = req.body;
    if (!vendorId) throw buildHttpError('Procurement partner required. Vendor select karein.');

    const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { id: true } });
    if (!vendor) throw buildHttpError('Selected vendor record nahi mila.', 404);
    const cleanTransporterId = transporterId ? String(transporterId).trim() : null;
    const cleanTransporterName = transporterName ? String(transporterName).trim().toUpperCase() : null;

    let poItems = [];
    if (indentId) {
      const indent = await prisma.indent.findUnique({
        where: { id: indentId },
        include: {
          items: true,
          purchaseOrders: { select: { id: true, poNo: true, status: true } }
        }
      });
      if (!indent) throw buildHttpError('Material Acquisition record not found', 404);
      if (indent.status !== 'APPROVED') throw buildHttpError('Purchase Order sirf approved Material Acquisition se create hoga.');
      const existingPo = indent.purchaseOrders.find(po => po.status !== 'REJECTED');
      if (existingPo) throw buildHttpError(`Is Material Acquisition ke liye Purchase Order already created hai: ${existingPo.poNo}`, 409);

      const requestMode = normalizeRequestMode(indent.requestMode);
      if (requestMode === 'INTERNAL_REQUESTED') {
        throw buildHttpError('Internal Requested indent ke liye Purchase Order create nahi hoga. Stock issue workflow use karein.');
      }
      const requestedItems = new Map(
        normalizePoItems(req.body.items || []).map(item => [item.itemId, item])
      );
      poItems = normalizePoItems(indent.items.map(item => ({
        itemId: item.itemId,
        qty: getIndentPurchaseQty(item, requestMode),
        rate: requestedItems.get(item.itemId)?.rate ?? Number(item.lastPrice || 0),
        cgst: requestedItems.get(item.itemId)?.cgst || 0,
        sgst: requestedItems.get(item.itemId)?.sgst || 0,
        igst: requestedItems.get(item.itemId)?.igst || 0
      })));
    } else {
      poItems = normalizePoItems(req.body.items || []);
    }

    if (!poItems.length) {
      throw buildHttpError(
        indentId
          ? 'Selected indent current stock se covered hai. Purchase Order create nahi hoga; stock issue/close workflow use karein.'
          : 'At least one valid material line required.'
      );
    }

    let poNo = req.body.poNo ? String(req.body.poNo).trim() : null;
    if (poNo) {
      const exists = await prisma.purchaseOrder.findUnique({ where: { poNo }, select: { id: true } });
      if (exists) throw buildHttpError(`Purchase Order number "${poNo}" already exists in the system.`, 409);
    } else {
      poNo = await generatePurchaseOrderNo();
    }

    const status = req.body.status === 'APPROVED' ? 'APPROVED' : 'PENDING';
    const normalizedCharges = normalizeChargesBreakup(chargesBreakup);
    const totalAmount = poItems.reduce((s,i) => s + lineGrossAmount(i), 0) + chargesNetAmount(normalizedCharges);
    const d = await prisma.purchaseOrder.create({
      data:{ poNo, indentId: indentId || null, vendorId, transporterId: cleanTransporterId, transporterName: cleanTransporterName, totalAmount, status,
        expectedDeliveryDate: deliveryDate ? new Date(deliveryDate) : null,
        deliveryTime: normalizeOptionalString(deliveryTime),
        orderReferenceNo: normalizeOptionalString(orderReferenceNo),
        quotationNo: normalizeOptionalString(quotationNo),
        modeOfDispatch: normalizeOptionalString(modeOfDispatch),
        paymentMode: normalizeOptionalString(paymentMode),
        deliveryTerms: normalizeOptionalString(deliveryTerms),
        orderSchedule: normalizeOptionalString(orderSchedule),
        termsConditions: normalizeOptionalString(termsConditions),
        attachmentRefs: normalizeOptionalString(attachmentRefs),
        chargesBreakup: normalizedCharges,
        paymentTerms: normalizeOptionalString(paymentTerms),
        validity: normalizeOptionalString(validity),
        warranty: normalizeOptionalString(warranty),
        freight: normalizeOptionalString(freight),
        packing: normalizeOptionalString(packing),
        remarks: normalizeOptionalString(remarks),
        items:{ create: poItems }
      },
      include: purchaseOrderInclude
    });
    req.app.get('io')?.emit('po:created', {poNo, vendorId, indentId: indentId || null});
    res.status(201).json({success:true,data:d});
  } catch(e){ res.status(e.statusCode || 500).json({success:false,message:e.message}); }
});
const approvePurchaseOrder = async (req,res) => {
  try {
    const normalizedStatus = String(req.body.status || '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(normalizedStatus)) {
      throw buildHttpError('Valid PO approval status select karein.');
    }
    const d = await prisma.purchaseOrder.update({
      where:{id:req.params.id},
      data:{ status:normalizedStatus, approvedById:req.user.id, approvalDate:new Date(), approvalRemark:req.body.approvalRemark },
      include: purchaseOrderInclude
    });
    req.app.get('io')?.emit('po:approved', {poNo:d.poNo, status:d.status});
    res.json({success:true,data:d});
  } catch(e){ res.status(e.statusCode || 500).json({success:false,message:e.message}); }
};

router.put('/:id/approve', approvePurchaseOrder);
router.post('/:id/approve', approvePurchaseOrder);
router.delete('/:id', async (req, res) => {
  try {
    await prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.findUnique({
        where: { id: req.params.id },
        include: {
          gatePasses: { select: { gatePassNo: true } },
          grns: { select: { grnNo: true } },
          purchaseBills: { select: { billNo: true } }
        }
      });
      if (!po) throw buildHttpError('Purchase Order record nahi mila.', 404);
      const linked = linkedStageText(po);
      if (linked) {
        throw buildHttpError(`Purchase Order delete blocked. Is PO se linked record maujood hai: ${linked}. Pehle child records ko proper sequence me delete karein.`, 409);
      }
      await tx.purchaseOrder.delete({ where: { id: req.params.id } });
    });
    res.json({ success: true, message: 'Deleted' });
  } catch (e) { res.status(e.statusCode || 500).json({ success: false, message: e.message }); }
});
module.exports = router;
