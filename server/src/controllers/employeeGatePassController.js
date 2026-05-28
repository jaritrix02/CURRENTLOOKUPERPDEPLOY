const { PrismaClient } = require('@prisma/client');
const { assertActiveEmployee } = require('../utils/employeeStatus');
const { assertCanAccessEmployee, scopedEmployeeWhere } = require('../utils/accessScope');
const prisma = new PrismaClient();
const GATE_PASS_STATUSES = ['PENDING', 'APPROVED', 'OUT', 'RETURNED', 'DECLINED'];

const pad2 = (value) => String(value).padStart(2, '0');

const localDateKey = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
};

const todayKey = () => localDateKey(new Date());
const CURRENT_TIME_TOLERANCE_MS = 90 * 1000;

const todayDate = () => {
  const [year, month, day] = todayKey().split('-').map(Number);
  return new Date(year, month - 1, day);
};

const localMinuteKey = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${localDateKey(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

const assertTodayDate = (value) => {
  if (!value) return;
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || localDateKey(date) !== todayKey()) {
    const error = new Error('Gate authorization date must be today only');
    error.statusCode = 400;
    throw error;
  }
};

const parseTodayGateTime = (value, label, { required = false, currentOnly = false } = {}) => {
  if (!value) {
    if (!required) return null;
    const error = new Error(`${label} is required`);
    error.statusCode = 400;
    throw error;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    const error = new Error(`${label} is invalid`);
    error.statusCode = 400;
    throw error;
  }
  if (localDateKey(date) !== todayKey()) {
    const error = new Error(`${label} must be for today only`);
    error.statusCode = 400;
    throw error;
  }
  if (currentOnly && date.getTime() > Date.now() + CURRENT_TIME_TOLERANCE_MS) {
    const error = new Error(`Future ${label.toLowerCase()} is not allowed`);
    error.statusCode = 400;
    throw error;
  }
  if (currentOnly && date.getTime() < Date.now() - CURRENT_TIME_TOLERANCE_MS) {
    const error = new Error(`Past ${label.toLowerCase()} is not allowed`);
    error.statusCode = 400;
    throw error;
  }
  return date;
};

const normalizeReason = (reason) => {
  const value = String(reason || '').trim();
  if (!value || value.toUpperCase() === 'OTHER') {
    const error = new Error('Justification reason is required');
    error.statusCode = 400;
    throw error;
  }
  return value;
};

const normalizeGatePassStatus = (status) => {
  const normalized = String(status || 'PENDING').trim().toUpperCase();
  const mapped = normalized === 'REJECTED' ? 'DECLINED' : normalized;
  if (!GATE_PASS_STATUSES.includes(mapped)) {
    const error = new Error('Invalid gate pass status');
    error.statusCode = 400;
    throw error;
  }
  return mapped;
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

const emitEmployeeGatePassUpdated = (req, payload = {}) => {
  req.app.get('io')?.emit('employee-gate-pass:updated', {
    at: new Date().toISOString(),
    ...payload
  });
};

// Generate GP number like GP-2024-0001
const generateGatePassNo = async () => {
  const year = new Date().getFullYear();
  const count = await prisma.employeeGatePass.count();
  return `GP-${year}-${String(count + 1).padStart(4, '0')}`;
};

const getGatePasses = async (req, res) => {
  try {
    const passes = await prisma.employeeGatePass.findMany({
      where: {
        employee: scopedEmployeeWhere(req.user)
      },
      include: { employee: true },
      orderBy: { date: 'desc' }
    });
    res.json({ success: true, data: passes });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const createGatePass = async (req, res) => {
  try {
    const { employeeId, date, outTime, inTime, reason, passType } = req.body;

    if (!employeeId) return res.status(400).json({ success: false, message: 'Employee is required' });
    assertTodayDate(date || new Date());
    await assertCanAccessEmployee(prisma, req.user, employeeId);
    await assertActiveEmployee(prisma, employeeId);
    const exitTime = parseTodayGateTime(outTime, 'Exit time', { required: true, currentOnly: true });
    const entryTime = parseTodayGateTime(inTime, 'Entry time');
    if (entryTime && entryTime.getTime() < exitTime.getTime()) {
      return res.status(400).json({ success: false, message: 'Entry time cannot be before exit time' });
    }
    const finalReason = normalizeReason(reason);

    const gatePassNo = await generateGatePassNo();

    const pass = await prisma.employeeGatePass.create({
      data: {
        employeeId,
        gatePassNo,
        passType: passType || 'Personal',
        date: todayDate(),
        outTime: exitTime,
        inTime: entryTime,
        reason: finalReason,
        approvedBy: null,
        status: 'PENDING',
        modifyHistory: JSON.stringify([{ when: new Date(), reason: 'Created', by: req.user.name }])
      },
      include: { employee: true }
    });

    // Create Notification for Gate & HR
    try {
      const targetUsers = await prisma.user.findMany({ 
        where: { role: { in: ['GATE', 'HR'] } } 
      });
      const io = req.app.get('io');
      
      for (const u of targetUsers) {
        const notification = await prisma.notification.create({
          data: {
            userId: u.id,
            title: 'New Gate Pass Issued',
            message: `${pass.employee.name} - ${pass.passType} Pass: ${pass.gatePassNo}`,
            type: 'GATE_PASS',
            link: '/gate/employee'
          }
        });
        if (io) {
          io.emit(`notification:${u.id}`, notification);
        }
      }
    } catch (notifyError) {
      console.error('Notification Error:', notifyError);
    }

    emitEmployeeGatePassUpdated(req, { action: 'created', id: pass.id, employeeId });
    res.status(201).json({ success: true, data: pass });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const updateGatePass = async (req, res) => {
  try {
    const { inTime, status, approvedBy, modifyReason } = req.body;
    
    const existing = await prisma.employeeGatePass.findUnique({
      where: { id: req.params.id },
      include: { employee: { select: { id: true, name: true, employeeCode: true, userId: true } } }
    });
    if (!existing) return res.status(404).json({ success: false, message: 'Gate pass not found' });
    await assertCanAccessEmployee(prisma, req.user, existing.employeeId);
    const nextStatus = status ? normalizeGatePassStatus(status) : undefined;

    const hasInTime = Object.prototype.hasOwnProperty.call(req.body, 'inTime') && inTime;
    const inTimeChanged = hasInTime && localMinuteKey(inTime) !== localMinuteKey(existing.inTime);
    const nextInTime = hasInTime
      ? (inTimeChanged ? parseTodayGateTime(inTime, 'Entry time') : new Date(inTime))
      : existing.inTime;

    if (nextInTime && existing.outTime && nextInTime.getTime() <= existing.outTime.getTime()) {
      return res.status(400).json({ success: false, message: 'Entry time cannot be before exit time' });
    }

    const history = JSON.parse(existing.modifyHistory || '[]');
    history.push({
      when: new Date(),
      reason: modifyReason || (nextStatus ? `Approval action: ${nextStatus}` : 'Approval data updated'),
      by: req.user.name
    });

    const pass = await prisma.employeeGatePass.update({
      where: { id: req.params.id },
      data: {
        inTime: hasInTime ? nextInTime : undefined,
        status: nextStatus,
        approvedBy: approvedBy || req.user?.name || undefined,
        modifyHistory: JSON.stringify(history)
      },
      include: { employee: true }
    });
    if (nextStatus && nextStatus !== existing.status && ['APPROVED', 'OUT', 'DECLINED'].includes(nextStatus)) {
      try {
        const approved = ['APPROVED', 'OUT'].includes(nextStatus);
        await notifyEmployeeApproval(req, pass.employee, {
          title: approved ? 'Gate Pass Approved' : 'Gate Pass Declined',
          message: `${pass.employee.name}, your gate pass ${pass.gatePassNo || ''} is ${approved ? 'approved' : 'declined'}.`,
          type: 'GATE_PASS',
          link: '/gate/employee'
        });
      } catch (notifyError) {
        console.error('Gate pass employee notification error:', notifyError);
      }
    }
    emitEmployeeGatePassUpdated(req, { action: 'updated', id: pass.id, employeeId: pass.employeeId, status: pass.status });
    res.json({ success: true, data: pass });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const deleteGatePass = async (req, res) => {
  try {
    const existing = await prisma.employeeGatePass.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'GATE PASS RECORD NOT FOUND' });
    await assertCanAccessEmployee(prisma, req.user, existing.employeeId);
    await prisma.employeeGatePass.delete({ where: { id: req.params.id } });
    emitEmployeeGatePassUpdated(req, { action: 'deleted', id: req.params.id, employeeId: existing.employeeId });
    res.json({ success: true, message: 'GATE PASS RECORD DELETED' });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message.toUpperCase() });
  }
};

const importGatePasses = async (req, res) => {
  try {
    const list = req.body;
    let count = 0;
    for (const item of list) {
        if (!item.employeeId) continue;
        await assertCanAccessEmployee(prisma, req.user, item.employeeId);
        await assertActiveEmployee(prisma, item.employeeId);
        const gpNo = await generateGatePassNo();
        await prisma.employeeGatePass.create({
            data: {
                employeeId: item.employeeId,
                gatePassNo: gpNo,
                date: new Date(item.date),
                outTime: item.outTime ? new Date(item.outTime) : null,
                inTime: item.inTime ? new Date(item.inTime) : null,
                reason: item.reason || null,
                passType: item.type || 'PERSONAL',
                status: 'PENDING'
            }
        });
        count++;
    }
    emitEmployeeGatePassUpdated(req, { action: 'imported', count });
    res.json({ success: true, message: `IMPORTED ${count} GATE PASSES SUCCESSFULLY` });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message.toUpperCase() });
  }
};

module.exports = { getGatePasses, createGatePass, updateGatePass, deleteGatePass, importGatePasses };
