const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect } = require('../middleware/auth');
const prisma = new PrismaClient();

router.use(protect);

const includeReturn = {
  grn: {
    include: {
      gatePass: true,
      po: { include: { vendor: true, items: { include: { item: { include: { unit: true } } } } } },
      incomingInspections: { include: { item: { include: { unit: true } } } },
      purchaseBills: { select: { billNo: true, status: true, itemId: true } }
    }
  }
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

const getReturnUsedQty = async (tx, grnId, excludeId = null) => {
  const rows = await tx.purchaseReturn.findMany({
    where: {
      grnId,
      status: { not: 'REJECTED' },
      ...(excludeId ? { id: { not: excludeId } } : {})
    },
    select: { returnQty: true }
  });
  return qty3(rows.reduce((sum, row) => sum + number(row.returnQty), 0));
};

const decorateReturn = async (tx, row) => {
  if (!row?.grn) return row;
  const usedQty = await getReturnUsedQty(tx, row.grnId, row.id);
  const rejectedQty = qty3(row.grn.rejectedQty);
  return {
    ...row,
    rejectedQty,
    returnBalanceBeforeThis: qty3(Math.max(0, rejectedQty - usedQty)),
    returnBalanceAfterThis: qty3(Math.max(0, rejectedQty - usedQty - number(row.returnQty)))
  };
};

const nextReturnNo = async (tx = prisma) => {
  const count = await tx.purchaseReturn.count();
  return `RET${String(count + 1).padStart(5, '0')}`;
};

router.get('/', async (req, res) => {
  try {
    const rows = await prisma.purchaseReturn.findMany({
      include: includeReturn,
      orderBy: { date: 'desc' }
    });
    const data = await Promise.all(rows.map(row => decorateReturn(prisma, row)));
    res.json({ success: true, data });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const grnId = String(req.body.grnId || '').trim();
    const returnQty = qty3(req.body.returnQty);
    const reason = String(req.body.reason || '').trim();
    if (!grnId) throw buildHttpError('GRN reference select karein.');
    if (returnQty <= 0) throw buildHttpError('Return qty valid honi chahiye.');
    if (!reason) throw buildHttpError('Return reason required hai.');

    const data = await prisma.$transaction(async (tx) => {
      const grn = await tx.gRN.findUnique({
        where: { id: grnId },
        include: includeReturn.grn.include
      });
      if (!grn) throw buildHttpError('GRN record nahi mila.', 404);
      if (number(grn.rejectedQty) <= 0) throw buildHttpError('Is GRN me rejected qty nahi hai. Purchase Return sirf rejected qty par banega.', 409);
      const hasApprovedBillReceiving = (grn.purchaseBills || []).some(bill => bill.status === 'APPROVED');
      if (!hasApprovedBillReceiving) {
        throw buildHttpError('Purchase Return se pehle Purchase Bill Receiving approve/post hona zaroori hai.', 409);
      }

      const usedQty = await getReturnUsedQty(tx, grnId);
      const balanceQty = qty3(number(grn.rejectedQty) - usedQty);
      if (returnQty > balanceQty + 0.0001) {
        throw buildHttpError(`Return qty rejected balance se zyada hai. Available return balance: ${formatQty(balanceQty)}.`, 409);
      }

      const row = await tx.purchaseReturn.create({
        data: {
          returnNo: await nextReturnNo(tx),
          grnId,
          returnQty,
          reason,
          status: 'PENDING'
        },
        include: includeReturn
      });
      return decorateReturn(tx, row);
    });

    res.status(201).json({ success: true, data });
  } catch (e) {
    res.status(e.statusCode || 500).json({ success: false, message: e.message });
  }
});

const approveReturn = async (req, res) => {
  try {
    const status = String(req.body.status || '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) throw buildHttpError('Valid approval status select karein.');
    const data = await prisma.$transaction(async (tx) => {
      const current = await tx.purchaseReturn.findUnique({ where: { id: req.params.id }, include: includeReturn });
      if (!current) throw buildHttpError('Purchase Return record nahi mila.', 404);
      if (current.status === 'APPROVED' && status !== 'APPROVED') {
        throw buildHttpError(`Purchase Return ${current.returnNo} approved ho chuka hai. Approved return reopen/reject nahi kar sakte.`, 409);
      }
      if (status !== 'REJECTED') {
        const usedQty = await getReturnUsedQty(tx, current.grnId, current.id);
        const balanceQty = qty3(number(current.grn?.rejectedQty) - usedQty);
        if (number(current.returnQty) > balanceQty + 0.0001) {
          throw buildHttpError(`Rejected balance available nahi hai. Balance: ${formatQty(balanceQty)}.`, 409);
        }
      }
      const row = await tx.purchaseReturn.update({
        where: { id: req.params.id },
        data: {
          status,
          approvedById: req.user.id,
          approvalDate: new Date(),
          approvalRemark: req.body.approvalRemark || null
        },
        include: includeReturn
      });
      return decorateReturn(tx, row);
    });
    res.json({ success: true, data });
  } catch (e) {
    res.status(e.statusCode || 500).json({ success: false, message: e.message });
  }
};

router.post('/:id/approve', approveReturn);
router.put('/:id/approve', approveReturn);

router.post('/:id/cancel', async (req, res) => {
  try {
    const reason = String(req.body.reason || '').trim();
    if (!reason) throw buildHttpError('Approved return cancel karne ke liye reason required hai.');
    const data = await prisma.$transaction(async (tx) => {
      const current = await tx.purchaseReturn.findUnique({ where: { id: req.params.id }, include: includeReturn });
      if (!current) throw buildHttpError('Purchase Return record nahi mila.', 404);
      if (current.status !== 'APPROVED') {
        throw buildHttpError(`Sirf approved Purchase Return cancel/reverse ho sakta hai. Current status: ${current.status}.`, 409);
      }
      const row = await tx.purchaseReturn.update({
        where: { id: req.params.id },
        data: {
          status: 'REJECTED',
          approvalRemark: `CANCELLED / REVERSED: ${reason}`,
          approvalDate: new Date(),
          approvedById: req.user.id
        },
        include: includeReturn
      });
      return decorateReturn(tx, row);
    });
    res.json({ success: true, data, message: 'Purchase Return cancelled/reversed' });
  } catch (e) {
    res.status(e.statusCode || 500).json({ success: false, message: e.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const row = await prisma.purchaseReturn.findUnique({ where: { id: req.params.id }, select: { status: true, returnNo: true } });
    if (!row) throw buildHttpError('Purchase Return record nahi mila.', 404);
    if (row.status === 'APPROVED') throw buildHttpError(`Approved Purchase Return ${row.returnNo} delete nahi ho sakta.`, 409);
    await prisma.purchaseReturn.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Deleted' });
  } catch (e) {
    res.status(e.statusCode || 500).json({ success: false, message: e.message });
  }
});

module.exports = router;
