const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect } = require('../middleware/auth');
const { resolvePermission } = require('../services/moduleCatalog');
const { generateUniqueCode } = require('../utils/codeGenerator');
const prisma = new PrismaClient();
router.use(protect);

const todayDateOnly = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

const emitPurchaseGatePassUpdated = (req, payload = {}) => {
  req.app.get('io')?.emit('purchase-gate-pass:updated', {
    at: new Date().toISOString(),
    ...payload
  });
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

const getApprovedReturnQtyForPo = async (tx, poId) => {
  if (!poId) return 0;
  const result = await tx.purchaseReturn.aggregate({
    where: {
      status: 'APPROVED',
      grn: { poId }
    },
    _sum: { returnQty: true }
  });
  return qty3(result._sum.returnQty || 0);
};

const getPoGateBalance = async (tx, poId, excludeGateId = null) => {
  const po = await tx.purchaseOrder.findUnique({
    where: { id: poId },
    include: { items: true }
  });
  if (!po) return null;
  const totalPoQty = qty3(po.items.reduce((sum, item) => sum + number(item.qty), 0));
  const approvedReturnQty = await getApprovedReturnQtyForPo(tx, poId);
  const gateQty = await tx.gatePass.aggregate({
    where: {
      poId,
      ...(excludeGateId ? { id: { not: excludeGateId } } : {})
    },
    _sum: { receivedQty: true }
  });
  const usedGateQty = qty3(gateQty._sum.receivedQty || 0);
  const allowedQty = qty3(totalPoQty + approvedReturnQty);
  return {
    po,
    totalPoQty,
    approvedReturnQty,
    usedGateQty,
    allowedQty,
    balanceQty: qty3(Math.max(0, allowedQty - usedGateQty))
  };
};

const checkAnyPermission = (modules, action) => (req, res, next) => {
  if (req.user.role === 'ADMIN') return next();
  const allowed = modules.some(moduleName => {
    const perm = resolvePermission(req.user.permissions, moduleName);
    return action === 'read' ? perm?.canRead :
      action === 'write' ? perm?.canWrite :
      action === 'execute' ? perm?.canExecute :
      action === 'import' ? perm?.canImport :
      action === 'export' ? perm?.canExport :
      action === 'deleteSingle' ? (perm?.canDeleteSingle || perm?.canDeleteMulti) :
      action === 'deleteMulti' ? perm?.canDeleteMulti : false;
  });
  if (!allowed) return res.status(403).json({ success: false, message: `No ${action} permission for ${modules.join(' or ')}` });
  return next();
};

router.get('/', checkAnyPermission(['purchase_gate_pass', 'gate_inward'], 'read'), async (req,res) => {
  try {
    const d = await prisma.gatePass.findMany({
      include:{
        po:{include:{vendor:true, items:{include:{item:{include:{unit:true}}}}}},
        vendor:true,
        grns:{include:{incomingInspections:true, purchaseBills:true}}
      },
      orderBy:{date:'desc'}
    });
    res.json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});
router.post('/', checkAnyPermission(['purchase_gate_pass', 'gate_inward'], 'write'), async (req,res) => {
  try {
    const { date, poId, vendorId, receivedQty, manualPoRefNo, manualPoDate, manualQty, manualRate, ...rest } = req.body;
    let resolvedVendorId = vendorId || null;
    const received = qty3(receivedQty);
    if (poId) {
      const balance = await getPoGateBalance(prisma, poId);
      if (!balance?.po) return res.status(404).json({ success: false, message: 'Selected Purchase Order nahi mila.' });
      const { po, balanceQty, approvedReturnQty } = balance;
      if (po.status !== 'APPROVED') return res.status(400).json({ success: false, message: 'Gate Pass sirf approved Purchase Order par banega.' });
      if (balanceQty <= 0) {
        return res.status(400).json({ success: false, message: 'Selected Purchase Order ka balance qty 0 hai. Gate Pass nahi banega.' });
      }
      if (received > balanceQty + 0.0001) {
        const replacementText = approvedReturnQty > 0 ? ` Approved return replacement allowance: ${formatQty(approvedReturnQty)}.` : '';
        return res.status(400).json({ success: false, message: `Gate Pass received qty PO balance se zyada nahi ho sakti. Balance qty: ${formatQty(balanceQty)}.${replacementText}` });
      }
      resolvedVendorId = po.vendorId;
    }
    if (!poId && !resolvedVendorId) {
      return res.status(400).json({ success: false, message: 'Direct Gate Pass ke liye vendor select karein.' });
    }
    const manualPurchaseQty = manualQty === undefined || manualQty === null || manualQty === '' ? null : Number(manualQty);
    const manualPurchaseRate = manualRate === undefined || manualRate === null || manualRate === '' ? null : Number(manualRate);
    if (!poId && manualPurchaseQty !== null && manualPurchaseQty <= 0) {
      return res.status(400).json({ success: false, message: 'Direct PO quantity zero se greater honi chahiye.' });
    }
    if (!poId && manualPurchaseRate !== null && manualPurchaseRate < 0) {
      return res.status(400).json({ success: false, message: 'Direct PO rate negative nahi ho sakta.' });
    }
    if (received <= 0) {
      return res.status(400).json({ success: false, message: 'Received quantity zero se greater honi chahiye.' });
    }
    const gatePassNo = await generateUniqueCode({
      prisma,
      model: 'gatePass',
      field: 'gatePassNo',
      prefix: 'GP',
      length: 6
    });
    const d = await prisma.gatePass.create({ 
      data:{
        ...rest, 
        poId: poId || null,
        vendorId: resolvedVendorId,
        receivedQty: qty3(received),
        manualPoRefNo: !poId && manualPoRefNo ? String(manualPoRefNo).trim().toUpperCase() : null,
        manualPoDate: !poId && manualPoDate ? new Date(manualPoDate) : null,
        manualQty: !poId ? manualPurchaseQty : null,
        manualRate: !poId ? manualPurchaseRate : null,
        gatePassNo,
        date: todayDateOnly()
      }, 
      include:{po:{include:{vendor:true, items:{include:{item:{include:{unit:true}}}}}},vendor:true} 
    });
    emitPurchaseGatePassUpdated(req, { action: 'created', id: d.id });
    res.status(201).json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});

router.put('/:id', checkAnyPermission(['purchase_gate_pass', 'gate_inward'], 'write'), async (req,res) => {
  try {
    const existing = await prisma.gatePass.findUnique({
      where: { id: req.params.id },
      include: { po: { include: { items: true } }, grns: true }
    });
    if (!existing) return res.status(404).json({ success:false, message:'Gate Pass record nahi mila.' });
    if (existing.grns?.some(grn => grn.status !== 'REJECTED')) {
      return res.status(400).json({ success:false, message:'GRN banne ke baad Gate Pass edit nahi ho sakta.' });
    }
    const received = qty3(req.body.receivedQty ?? existing.receivedQty ?? 0);
    if (received <= 0) return res.status(400).json({ success:false, message:'Received quantity zero se greater honi chahiye.' });
    if (existing.poId) {
      const balance = await getPoGateBalance(prisma, existing.poId, existing.id);
      const balanceQty = balance?.balanceQty || 0;
      if (balanceQty <= 0) {
        return res.status(400).json({ success:false, message:'Selected Purchase Order ka balance qty 0 hai. Gate Pass nahi banega.' });
      }
      if (received > balanceQty + 0.0001) {
        return res.status(400).json({ success:false, message:`Received qty PO balance se zyada nahi ho sakti. Balance qty: ${formatQty(balanceQty)}` });
      }
    }
    const d = await prisma.gatePass.update({
      where: { id: req.params.id },
      data: {
        vendorId: existing.poId ? existing.vendorId : (req.body.vendorId || existing.vendorId),
        vehicleNo: req.body.vehicleNo || null,
        driverName: req.body.driverName || null,
        receivedQty: qty3(received),
        remark: req.body.remark || null,
        manualPoRefNo: existing.poId ? null : (req.body.manualPoRefNo || null),
        manualPoDate: existing.poId ? null : (req.body.manualPoDate ? new Date(req.body.manualPoDate) : null),
        manualQty: existing.poId || req.body.manualQty === '' || req.body.manualQty === undefined ? null : Number(req.body.manualQty),
        manualRate: existing.poId || req.body.manualRate === '' || req.body.manualRate === undefined ? null : Number(req.body.manualRate)
      },
      include:{po:{include:{vendor:true, items:{include:{item:{include:{unit:true}}}}}},vendor:true}
    });
    emitPurchaseGatePassUpdated(req, { action: 'updated', id: d.id });
    res.json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});

router.delete('/:id', checkAnyPermission(['purchase_gate_pass', 'gate_inward'], 'deleteSingle'), async (req, res) => {
  try {
    await prisma.$transaction(async (tx) => {
      const gatePass = await tx.gatePass.findUnique({
        where: { id: req.params.id },
        include: { grns: { select: { grnNo: true, status: true } } }
      });
      if (!gatePass) throw buildHttpError('Gate Pass record nahi mila.', 404);
      const linkedGrns = (gatePass.grns || []).filter(grn => grn.status !== 'REJECTED');
      if (linkedGrns.length) {
        const linkedText = linkedGrns.map(grn => `GRN ${grn.grnNo || ''}`.trim()).join(', ');
        throw buildHttpError(`Gate Pass delete blocked. Is Gate Pass se linked ${linkedText} maujood hai. Pehle linked GRN delete/reject karein.`, 409);
      }
      await tx.gatePass.delete({ where: { id: req.params.id } });
    });
    emitPurchaseGatePassUpdated(req, { action: 'deleted', id: req.params.id });
    res.json({ success: true, message: 'Deleted' });
  } catch(e){ res.status(e.statusCode || 500).json({success:false,message:e.message}); }
});

module.exports = router;
