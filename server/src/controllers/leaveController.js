const { PrismaClient } = require('@prisma/client');
const { assertActiveEmployee } = require('../utils/employeeStatus');
const { assertCanAccessEmployee, scopedEmployeeWhere } = require('../utils/accessScope');
const {
  enrichLeaveRequestsWithAttendance,
  formatDbDate,
  getTodayDbDate,
  parseLeaveDate,
  runLeaveReturnNotificationSweep
} = require('../services/leaveService');
const prisma = new PrismaClient();

const serializeLeaveRequest = (leave) => {
  if (!leave) return leave;
  const requestStartDate = formatDbDate(leave.requestedFromDate || leave.fromDate);
  const requestEndDate = formatDbDate(leave.requestedToDate || leave.toDate);
  const approvedStartDate = formatDbDate(leave.approvedFromDate || (leave.status === 'APPROVED' ? leave.fromDate : null));
  const approvedEndDate = formatDbDate(leave.approvedToDate || (leave.status === 'APPROVED' ? leave.toDate : null));
  return {
    ...leave,
    requestedStartDate: requestStartDate,
    requestedEndDate: requestEndDate,
    requestStartDate,
    requestEndDate,
    startDate: requestStartDate,
    endDate: requestEndDate,
    approvedStartDate,
    approvedEndDate
  };
};

const validateLeaveDates = (startDate, endDate, { allowPast = false } = {}) => {
  const start = parseLeaveDate(startDate);
  const end = parseLeaveDate(endDate);
  if (!start || !end) return { error: 'Valid start date and end date are required' };

  const today = getTodayDbDate();

  if (!allowPast && start < today) return { error: 'Leave start date cannot be in the past' };
  if (!allowPast && end < today) return { error: 'Leave until date cannot be in the past' };
  if (end < start) return { error: 'Leave until date cannot be before leave start date' };

  const totalDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
  return { start, end, totalDays };
};

const normalizeLeaveStatus = (status) => {
  const normalized = String(status || '').trim().toUpperCase();
  if (!['PENDING', 'APPROVED', 'REJECTED', 'DECLINED'].includes(normalized)) {
    return null;
  }
  return normalized === 'DECLINED' ? 'REJECTED' : normalized;
};

const resolveActionTimestamp = (value) => {
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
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

const emitLeaveUpdated = (req, payload = {}) => {
  req.app.get('io')?.emit('leave:updated', {
    at: new Date().toISOString(),
    ...payload
  });
};

const resolveLeavePolicy = async (leaveType = 'CASUAL') => {
  let policy = await prisma.leavePolicy.findFirst({ where: { name: leaveType } });
  if (!policy) {
    policy = await prisma.leavePolicy.create({
      data: { name: leaveType, description: `${leaveType} Policy` }
    });
  }
  return policy;
};

const rangesOverlap = (leftStart, leftEnd, rightStart, rightEnd) => (
  leftStart && leftEnd && rightStart && rightEnd && leftStart <= rightEnd && leftEnd >= rightStart
);

const findBlockingApprovedLeave = async (employeeId, startDate, endDate, excludeId) => {
  const start = parseLeaveDate(startDate);
  const end = parseLeaveDate(endDate);
  if (!employeeId || !start || !end) return null;

  const approvedLeaves = await prisma.leaveRequest.findMany({
    where: {
      employeeId,
      status: 'APPROVED',
      id: excludeId ? { not: excludeId } : undefined
    },
    include: {
      employee: { select: { id: true, name: true, employeeCode: true } }
    }
  });

  const enrichedLeaves = await enrichLeaveRequestsWithAttendance(prisma, approvedLeaves);

  return enrichedLeaves.find((leave) => {
    const approvedStart = parseLeaveDate(leave.approvedFromDate || leave.approvedStartDate || leave.fromDate || leave.startDate);
    const approvedEnd = parseLeaveDate(leave.actualLeaveEndDate || leave.approvedToDate || leave.approvedEndDate || leave.toDate || leave.endDate);
    return rangesOverlap(start, end, approvedStart, approvedEnd);
  }) || null;
};

const buildLeaveOverlapMessage = (leave) => {
  const employeeName = leave?.employee?.name || 'Employee';
  const from = formatDbDate(leave?.approvedFromDate || leave?.approvedStartDate || leave?.fromDate || leave?.startDate);
  const until = formatDbDate(leave?.actualLeaveEndDate || leave?.approvedToDate || leave?.approvedEndDate || leave?.toDate || leave?.endDate);
  return `${employeeName} already approved leave par hai (${from} to ${until}). Current leave complete/early close hone se pehle new leave add nahi kar sakte.`;
};

// GET /api/leaves
exports.getLeaveRequests = async (req, res) => {
  try {
    const { employeeId, status } = req.query;
    if (employeeId) await assertCanAccessEmployee(prisma, req.user, employeeId);
    const today = getTodayDbDate();
    await prisma.leaveRequest.updateMany({
      where: {
        employee: scopedEmployeeWhere(req.user),
        status: 'PENDING',
        OR: [
          { requestedToDate: { lt: today } },
          { requestedToDate: null, toDate: { lt: today } }
        ]
      },
      data: {
        status: 'REJECTED',
        approvedAt: new Date(),
        approvedBy: 'System Auto Reject',
        rejectionReason: 'Requested leave date expired before approval'
      }
    });
    const leaves = await prisma.leaveRequest.findMany({
      where: {
        employee: scopedEmployeeWhere(req.user),
        employeeId: employeeId || undefined,
        status: status || undefined,
      },
      include: {
        employee: {
          select: { id: true, name: true, employeeCode: true, department: true, designation: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    const serializedLeaves = leaves.map(serializeLeaveRequest);
    const enrichedLeaves = await enrichLeaveRequestsWithAttendance(prisma, serializedLeaves, {
      today
    });
    await runLeaveReturnNotificationSweep(prisma, {
      io: req.app.get('io'),
      preloadedLeaves: enrichedLeaves
    });
    res.json({ success: true, data: enrichedLeaves });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

// POST /api/leaves
exports.createLeaveRequest = async (req, res) => {
  try {
    const { employeeId, leaveType, startDate, endDate, reason } = req.body;

    if (!employeeId || !startDate || !endDate) {
      return res.status(400).json({ success: false, message: 'Employee, start date, and end date are required' });
    }
    await assertCanAccessEmployee(prisma, req.user, employeeId);
    await assertActiveEmployee(prisma, employeeId);

    const policy = await resolveLeavePolicy(leaveType);
    const validation = validateLeaveDates(startDate, endDate);
    if (validation.error) return res.status(400).json({ success: false, message: validation.error });
    const blockingLeave = await findBlockingApprovedLeave(employeeId, validation.start, validation.end);
    if (blockingLeave) return res.status(400).json({ success: false, message: buildLeaveOverlapMessage(blockingLeave) });

    const leave = await prisma.leaveRequest.create({
      data: {
        employeeId,
        leavePolicyId: policy.id,
        fromDate: validation.start,
        toDate: validation.end,
        totalDays: validation.totalDays,
        requestedFromDate: validation.start,
        requestedToDate: validation.end,
        reason,
        status: 'PENDING'
      },
      include: { employee: true }
    });

    // Create Notification for HR
    try {
      const hrUsers = await prisma.user.findMany({ where: { role: 'HR' } });
      const io = req.app.get('io');
      
      for (const hr of hrUsers) {
        await prisma.notification.create({
          data: {
            userId: hr.id,
            title: 'New Leave Request',
            message: `${leave.employee.name} has applied for ${leaveType} leave from ${startDate} to ${endDate} (${validation.totalDays} days)`,
            type: 'LEAVE',
            link: '/hr/leave'
          }
        });
        if (io) {
          io.emit(`notification:${hr.id}`, {
            title: 'New Leave Request',
            message: `${leave.employee.name} - ${leaveType} Leave`,
          });
        }
      }
    } catch (notifyError) {
      console.error('Notification Error:', notifyError);
    }

    emitLeaveUpdated(req, { action: 'created', id: leave.id, employeeId });
    res.status(201).json({ success: true, data: serializeLeaveRequest(leave) });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

// PUT /api/leaves/:id
exports.updateLeaveRequest = async (req, res) => {
  try {
    const { status, rejectionReason, approvedBy, approvedAt, approvalDate, approvedFromDate, approvedStartDate, approvedToDate, approvedEndDate } = req.body;
    const existing = await prisma.leaveRequest.findUnique({
      where: { id: req.params.id },
      include: { employee: { select: { id: true, name: true, employeeCode: true, userId: true } } }
    });
    if (!existing) return res.status(404).json({ success: false, message: 'Leave record not found' });
    await assertCanAccessEmployee(prisma, req.user, existing.employeeId);

    const data = {};
    const nextStatus = normalizeLeaveStatus(status);
    if (status && !nextStatus) {
      return res.status(400).json({ success: false, message: 'Invalid leave status' });
    }

    const approvalFrom = approvedFromDate || approvedStartDate || existing.fromDate;
    const approvalUntil = approvedToDate || approvedEndDate || existing.toDate;
    if (nextStatus === 'APPROVED') {
      const today = getTodayDbDate();
      const requestedFrom = existing.requestedFromDate || existing.fromDate;
      const requestedUntil = existing.requestedToDate || existing.toDate;
      const approvalStart = parseLeaveDate(approvalFrom);
      const approvalEnd = parseLeaveDate(approvalUntil);
      if (!approvalStart || !approvalEnd) {
        return res.status(400).json({ success: false, message: 'Valid approved from and until date are required' });
      }
      if (requestedUntil < today) {
        return res.status(400).json({ success: false, message: 'Expired leave request cannot be approved. Reject this request.' });
      }
      if (approvalStart < requestedFrom) {
        return res.status(400).json({ success: false, message: 'Approved From cannot be before employee requested from date' });
      }
      const validation = validateLeaveDates(approvalFrom, approvalUntil, { allowPast: true });
      if (validation.error) return res.status(400).json({ success: false, message: validation.error });
      const blockingLeave = await findBlockingApprovedLeave(existing.employeeId, validation.start, validation.end, existing.id);
      if (blockingLeave) return res.status(400).json({ success: false, message: buildLeaveOverlapMessage(blockingLeave) });
      data.approvedFromDate = validation.start;
      data.approvedToDate = validation.end;
      data.approvedDays = validation.totalDays;
      if (!existing.requestedFromDate) data.requestedFromDate = existing.fromDate;
      if (!existing.requestedToDate) data.requestedToDate = existing.toDate;
    }

    if (nextStatus) {
      data.status = nextStatus;
      data.approvedAt = nextStatus === 'PENDING' ? null : resolveActionTimestamp(approvedAt || approvalDate);
    }
    if (typeof rejectionReason !== 'undefined') data.rejectionReason = rejectionReason;
    data.approvedBy = approvedBy || req.user?.name || undefined;

    const leave = await prisma.leaveRequest.update({
      where: { id: req.params.id },
      data,
      include: { employee: true }
    });
    if (nextStatus && nextStatus !== existing.status && ['APPROVED', 'REJECTED'].includes(nextStatus)) {
      try {
        const days = nextStatus === 'APPROVED'
          ? data.approvedDays || existing.totalDays
          : existing.totalDays;
        const rangeText = nextStatus === 'APPROVED'
          ? `${formatDbDate(data.approvedFromDate || existing.fromDate)} to ${formatDbDate(data.approvedToDate || existing.toDate)}`
          : `${formatDbDate(existing.fromDate)} to ${formatDbDate(existing.toDate)}`;
        await notifyEmployeeApproval(req, leave.employee, {
          title: nextStatus === 'APPROVED' ? 'Leave Approved' : 'Leave Rejected',
          message: `${leave.employee.name}, your leave request for ${rangeText} (${days} day(s)) is ${nextStatus.toLowerCase()}.`,
          type: 'LEAVE',
          link: '/hr/leave'
        });
      } catch (notifyError) {
        console.error('Leave employee notification error:', notifyError);
      }
    }
    emitLeaveUpdated(req, { action: 'updated', id: leave.id, employeeId: leave.employeeId, status: leave.status });
    res.json({ success: true, data: serializeLeaveRequest(leave) });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

// DELETE /api/leaves/:id
exports.deleteLeaveRequest = async (req, res) => {
  try {
    const existing = await prisma.leaveRequest.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Leave record not found' });
    await assertCanAccessEmployee(prisma, req.user, existing.employeeId);
    await prisma.leaveRequest.delete({ where: { id: req.params.id } });
    emitLeaveUpdated(req, { action: 'deleted', id: req.params.id, employeeId: existing.employeeId });
    res.json({ success: true, message: 'Leave record deleted' });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

// Placeholder for other routes if needed
exports.getLeaveTypes = async (req, res) => { res.json({ success: true, data: [] }); };
exports.createLeaveType = async (req, res) => { res.json({ success: true, data: {} }); };
exports.updateLeaveType = async (req, res) => { res.json({ success: true, data: {} }); };
exports.deleteLeaveType = async (req, res) => { res.json({ success: true, data: {} }); };
exports.getLeaveBalances = async (req, res) => { res.json({ success: true, data: [] }); };
exports.updateLeaveBalance = async (req, res) => { res.json({ success: true, data: {} }); };
exports.approveLeaveRequest = async (req, res) => {
  req.body = { ...req.body, status: 'APPROVED' };
  return exports.updateLeaveRequest(req, res);
};
exports.rejectLeaveRequest = async (req, res) => {
  req.body = { ...req.body, status: 'REJECTED' };
  return exports.updateLeaveRequest(req, res);
};
