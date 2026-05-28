const { PrismaClient } = require('@prisma/client');
const { assertActiveEmployee } = require('../utils/employeeStatus');
const { assertCanAccessEmployee, scopedEmployeeWhere } = require('../utils/accessScope');
const prisma = new PrismaClient();
const ADVANCE_STATUSES = ['PENDING', 'APPROVED', 'DECLINED'];

const todayDateOnly = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

const normalizeAdvanceStatus = (status) => {
  const normalized = String(status || 'PENDING').trim().toUpperCase();
  const mapped = normalized === 'REJECTED' ? 'DECLINED' : normalized;
  if (!ADVANCE_STATUSES.includes(mapped)) {
    const error = new Error('Invalid advance status');
    error.statusCode = 400;
    throw error;
  }
  return mapped;
};

const resolveApprovalTimestamp = (status, explicitDate) => {
  const normalizedStatus = normalizeAdvanceStatus(status);
  if (normalizedStatus === 'PENDING') return null;
  const date = explicitDate ? new Date(explicitDate) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
};

const resolveApprovedAmount = (approvedAmount, fallbackAmount) => {
  const rawAmount = approvedAmount === undefined || approvedAmount === null || approvedAmount === ''
    ? fallbackAmount
    : approvedAmount;
  const numericAmount = Number(rawAmount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    const error = new Error('Valid approved amount is required');
    error.statusCode = 400;
    throw error;
  }
  return numericAmount;
};

const notifyEmployeeApproval = async (req, employee, { title, message, type, link }) => {
  if (!employee?.userId) return;
  const notification = await prisma.notification.create({
    data: {
      userId: employee.userId,
      title,
      message,
      type,
      link
    }
  });
  const io = req.app.get('io');
  if (io) io.emit(`notification:${employee.userId}`, notification);
};

const emitAdvanceUpdated = (req, payload = {}) => {
  req.app.get('io')?.emit('advance:updated', {
    at: new Date().toISOString(),
    ...payload
  });
};

// Generate a simple voucher number like ADV-2024-0001
const generateVoucherNo = async () => {
  const year = new Date().getFullYear();
  const count = await prisma.employeeAdvance.count();
  return `ADV-${year}-${String(count + 1).padStart(4, '0')}`;
};

const getAdvances = async (req, res) => {
  try {
    const { employeeId, status, search } = req.query;
    if (employeeId) await assertCanAccessEmployee(prisma, req.user, employeeId);
    const advances = await prisma.employeeAdvance.findMany({
      where: {
        employee: scopedEmployeeWhere(req.user),
        employeeId: employeeId || undefined,
        status: status || undefined,
        OR: search ? [
            { referenceNo: { contains: search, mode: 'insensitive' } },
            { purpose: { contains: search, mode: 'insensitive' } },
            { employee: { name: { contains: search, mode: 'insensitive' } } },
            { employee: { employeeCode: { contains: search, mode: 'insensitive' } } }
        ] : undefined
      },
      include: { 
        employee: {
            select: {
                id: true,
                name: true,
                employeeCode: true,
                department: true,
                designation: true,
                employeeAdvances: {
                    where: { status: 'APPROVED' },
                    orderBy: { date: 'desc' },
                    take: 1
                }
            }
        } 
      },
      orderBy: { date: 'desc' }
    });
    res.json({ success: true, data: advances });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const createAdvance = async (req, res) => {
  try {
    const { employeeId, amount, purpose, reason, paymentMode, referenceNo } = req.body;

    if (!employeeId) return res.status(400).json({ success: false, message: 'Employee is required' });
    if (!amount || isNaN(Number(amount))) return res.status(400).json({ success: false, message: 'Valid amount is required' });
    await assertCanAccessEmployee(prisma, req.user, employeeId);
    await assertActiveEmployee(prisma, employeeId);

    const autoRef = referenceNo && referenceNo.trim() !== '' ? referenceNo : await generateVoucherNo();
    const requestedAmount = Number(amount);

    const advance = await prisma.employeeAdvance.create({
      data: {
        employeeId,
        amount: requestedAmount,
        approvedAmount: null,
        date: todayDateOnly(),
        purpose: purpose || reason || null,
        paymentMode: paymentMode || 'Cash',
        referenceNo: autoRef,
        approvedBy: null,
        approvedAt: null,
        status: 'PENDING',
      },
      include: { employee: true }
    });

    // Create Notification for HR
    try {
      const hrUsers = await prisma.user.findMany({ where: { role: 'HR' } });
      const io = req.app.get('io');
      
      for (const hr of hrUsers) {
        const notification = await prisma.notification.create({
          data: {
            userId: hr.id,
            title: 'New Advance Request',
            message: `${advance.employee.name} has requested an advance of ₹${advance.amount}`,
            type: 'ADVANCE',
            link: '/hr/advances'
          }
        });
        if (io) {
          io.emit(`notification:${hr.id}`, notification);
        }
      }
    } catch (notifyError) {
      console.error('Notification Error:', notifyError);
    }

    emitAdvanceUpdated(req, { action: 'created', id: advance.id, employeeId });
    res.status(201).json({ success: true, data: advance });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const updateAdvance = async (req, res) => {
  try {
    const { status, approvedBy, approvedAmount, paymentMode, referenceNo, approvedAt, approvalDate, authorizedAt } = req.body;
    const existing = await prisma.employeeAdvance.findUnique({
      where: { id: req.params.id },
      include: { employee: { select: { id: true, name: true, employeeCode: true, userId: true } } }
    });
    if (!existing) return res.status(404).json({ success: false, message: 'Advance record not found' });
    await assertCanAccessEmployee(prisma, req.user, existing.employeeId);

    const normalizedStatus = status ? normalizeAdvanceStatus(status) : undefined;
    const hasApprovedAmount = Object.prototype.hasOwnProperty.call(req.body, 'approvedAmount');
    const nextApprovedAmount = hasApprovedAmount
      ? resolveApprovedAmount(approvedAmount, existing.approvedAmount || existing.amount)
      : (normalizedStatus === 'APPROVED' ? resolveApprovedAmount(existing.approvedAmount, existing.amount) : undefined);

    const advance = await prisma.employeeAdvance.update({
      where: { id: req.params.id },
      data: {
        status: normalizedStatus,
        approvedBy: approvedBy || undefined,
        approvedAt: normalizedStatus ? resolveApprovalTimestamp(normalizedStatus, approvedAt || approvalDate || authorizedAt) : undefined,
        approvedAmount: normalizedStatus === 'DECLINED' ? null : nextApprovedAmount,
        paymentMode: paymentMode || undefined,
        referenceNo: referenceNo || undefined,
      },
      include: { employee: true }
    });
    if (normalizedStatus && normalizedStatus !== existing.status && ['APPROVED', 'DECLINED'].includes(normalizedStatus)) {
      try {
        const amountText = Number(advance.approvedAmount || advance.amount || 0).toLocaleString('en-IN');
        await notifyEmployeeApproval(req, advance.employee, {
          title: normalizedStatus === 'APPROVED' ? 'Advance Approved' : 'Advance Declined',
          message: `${advance.employee.name}, your advance request ${advance.referenceNo || ''} is ${normalizedStatus.toLowerCase()}${normalizedStatus === 'APPROVED' ? ` for INR ${amountText}` : ''}.`,
          type: 'ADVANCE',
          link: '/hr/advances'
        });
      } catch (notifyError) {
        console.error('Advance employee notification error:', notifyError);
      }
    }
    emitAdvanceUpdated(req, { action: 'updated', id: advance.id, employeeId: advance.employeeId, status: advance.status });
    res.json({ success: true, data: advance });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const deleteAdvance = async (req, res) => {
  try {
    const existing = await prisma.employeeAdvance.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'ADVANCE RECORD NOT FOUND' });
    await assertCanAccessEmployee(prisma, req.user, existing.employeeId);
    await prisma.employeeAdvance.delete({ where: { id: req.params.id } });
    emitAdvanceUpdated(req, { action: 'deleted', id: req.params.id, employeeId: existing.employeeId });
    res.json({ success: true, message: 'ADVANCE RECORD DELETED' });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message.toUpperCase() });
  }
};

const importAdvances = async (req, res) => {
  try {
    const list = req.body;
    let count = 0;
    for (const item of list) {
        if (!item.employeeId) continue;
        await assertCanAccessEmployee(prisma, req.user, item.employeeId);
        await assertActiveEmployee(prisma, item.employeeId);
        const ref = await generateVoucherNo();
        const requestedAmount = Number(item.amount) || 0;
        await prisma.employeeAdvance.create({
            data: {
                employeeId: item.employeeId,
                amount: requestedAmount,
                approvedAmount: null,
                date: new Date(item.date),
                purpose: item.reason || item.purpose || null,
                referenceNo: ref,
                status: 'PENDING',
                approvedAt: null
            }
        });
        count++;
    }
    emitAdvanceUpdated(req, { action: 'imported', count });
    res.json({ success: true, message: `IMPORTED ${count} ADVANCES SUCCESSFULLY` });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message.toUpperCase() });
  }
};

module.exports = { getAdvances, createAdvance, updateAdvance, deleteAdvance, importAdvances };
