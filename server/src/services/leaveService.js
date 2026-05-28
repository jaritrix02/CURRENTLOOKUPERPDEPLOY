const RETURN_ATTENDANCE_STATUSES = new Set(['PRESENT', 'HALF_DAY', 'LATE']);
const LEAVE_OVERDUE_NOTIFICATION_TYPE = 'LEAVE_RETURN_OVERDUE';
const LEAVE_OVERDUE_NOTIFICATION_LINK = '/hr/leave';

let leaveReturnTimer = null;

const createDbDate = (year, month, day) => {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  const date = new Date(Date.UTC(year, month, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
};

const getKolkataDateParts = (value = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(value);
  const map = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return {
    year: Number(map.year),
    month: Number(map.month) - 1,
    day: Number(map.day)
  };
};

const getTodayDbDate = (value = new Date()) => {
  const { year, month, day } = getKolkataDateParts(value);
  return createDbDate(year, month, day);
};

const parseLeaveDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) {
    return createDbDate(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
  }

  const text = String(value).trim();
  const isoDate = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/);
  if (isoDate) {
    return createDbDate(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]));
  }

  const displayDate = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (displayDate) {
    return createDbDate(Number(displayDate[3]), Number(displayDate[2]) - 1, Number(displayDate[1]));
  }

  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return null;
  return createDbDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
};

const formatDbDate = (value) => {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const compareDbDates = (left, right) => {
  const leftValue = formatDbDate(left);
  const rightValue = formatDbDate(right);
  if (!leftValue || !rightValue) return 0;
  return leftValue.localeCompare(rightValue);
};

const shiftDbDate = (value, days = 0) => {
  const date = parseLeaveDate(value);
  if (!date) return null;
  const shifted = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + Number(days || 0)));
  return createDbDate(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
};

const countInclusiveDays = (startValue, endValue) => {
  const start = parseLeaveDate(startValue);
  const end = parseLeaveDate(endValue);
  if (!start || !end || compareDbDates(end, start) < 0) return 0;
  return Math.floor((end - start) / 86400000) + 1;
};

const isReturnAttendance = (record) => {
  if (!record) return false;
  return RETURN_ATTENDANCE_STATUSES.has(String(record.status || '').toUpperCase()) || Boolean(record.checkIn) || Boolean(record.checkOut);
};

const resolveApprovedRange = (leave) => {
  const startDate = parseLeaveDate(
    leave?.approvedFromDate || leave?.approvedStartDate || leave?.requestedFromDate || leave?.fromDate || leave?.startDate
  );
  const endDate = parseLeaveDate(
    leave?.approvedToDate || leave?.approvedEndDate || leave?.requestedToDate || leave?.toDate || leave?.endDate
  );
  return {
    startDate,
    endDate,
    totalDays: Number(leave?.approvedDays || leave?.totalDays || countInclusiveDays(startDate, endDate) || 0),
    expectedReturnDate: endDate ? shiftDbDate(endDate, 1) : null
  };
};

const buildReturnSnapshot = (leave, attendanceRows = [], today = getTodayDbDate()) => {
  const approved = String(leave?.status || '').toUpperCase() === 'APPROVED';
  const { startDate, endDate, totalDays, expectedReturnDate } = resolveApprovedRange(leave);

  const base = {
    plannedLeaveStartDate: formatDbDate(startDate),
    plannedLeaveEndDate: formatDbDate(endDate),
    plannedLeaveDays: totalDays,
    actualLeaveStartDate: formatDbDate(startDate),
    actualLeaveEndDate: formatDbDate(endDate),
    actualLeaveDays: totalDays,
    expectedReturnDate: formatDbDate(expectedReturnDate),
    actualReturnDate: '',
    actualReturnStatus: '',
    returnedEarly: false,
    returnedOnExpectedDate: false,
    returnedLate: false,
    overdueReturn: false,
    overdueDays: 0,
    returnTrackingState: approved ? 'AWAITING_RETURN' : 'NOT_APPLICABLE'
  };

  if (!approved || !startDate || !endDate) return base;

  const firstReturnRecord = attendanceRows
    .filter(row => compareDbDates(row.date, startDate) >= 0)
    .find(isReturnAttendance);

  if (!firstReturnRecord) {
    const overdueReturn = compareDbDates(today, endDate) > 0;
    return {
      ...base,
      overdueReturn,
      overdueDays: overdueReturn ? countInclusiveDays(expectedReturnDate, today) : 0,
      returnTrackingState: overdueReturn ? 'OVERDUE' : (compareDbDates(today, startDate) < 0 ? 'SCHEDULED' : 'AWAITING_RETURN')
    };
  }

  const returnedEarly = compareDbDates(firstReturnRecord.date, endDate) <= 0;
  const returnedOnExpectedDate = expectedReturnDate && compareDbDates(firstReturnRecord.date, expectedReturnDate) === 0;
  const returnedLate = expectedReturnDate && compareDbDates(firstReturnRecord.date, expectedReturnDate) > 0;
  const earlyLeaveEndDate = returnedEarly ? shiftDbDate(firstReturnRecord.date, -1) : endDate;
  const actualLeaveDays = returnedEarly ? countInclusiveDays(startDate, earlyLeaveEndDate) : totalDays;

  return {
    ...base,
    actualLeaveEndDate: formatDbDate(earlyLeaveEndDate),
    actualLeaveDays,
    actualReturnDate: formatDbDate(firstReturnRecord.date),
    actualReturnStatus: firstReturnRecord.status || '',
    returnedEarly,
    returnedOnExpectedDate,
    returnedLate,
    overdueDays: returnedLate ? countInclusiveDays(expectedReturnDate, shiftDbDate(firstReturnRecord.date, -1)) : 0,
    returnTrackingState: returnedEarly
      ? 'RETURNED_EARLY'
      : returnedLate
      ? 'RETURNED_LATE'
      : 'RETURNED'
  };
};

const enrichLeaveRequestsWithAttendance = async (client, leaves = [], { today = getTodayDbDate() } = {}) => {
  if (!client || !Array.isArray(leaves) || !leaves.length) return Array.isArray(leaves) ? leaves : [];

  const normalizedLeaves = leaves.map((leave) => ({
    ...leave,
    employeeId: leave.employeeId || leave.employee?.id || ''
  }));

  const scopedLeaves = normalizedLeaves.filter((leave) => {
    if (!leave.employeeId) return false;
    const { startDate } = resolveApprovedRange(leave);
    return Boolean(startDate);
  });

  if (!scopedLeaves.length) {
    return normalizedLeaves.map((leave) => ({
      ...leave,
      ...buildReturnSnapshot(leave, [], today)
    }));
  }

  let minStartDate = null;
  const employeeIds = [...new Set(scopedLeaves.map(leave => leave.employeeId))];
  for (const leave of scopedLeaves) {
    const { startDate } = resolveApprovedRange(leave);
    if (!startDate || (minStartDate && compareDbDates(startDate, minStartDate) >= 0)) continue;
    minStartDate = startDate;
  }

  const attendanceRows = await client.attendance.findMany({
    where: {
      employeeId: { in: employeeIds },
      ...(minStartDate ? { date: { gte: minStartDate } } : {})
    },
    select: {
      employeeId: true,
      date: true,
      status: true,
      checkIn: true,
      checkOut: true
    },
    orderBy: [{ employeeId: 'asc' }, { date: 'asc' }]
  });

  const attendanceByEmployee = attendanceRows.reduce((map, record) => {
    if (!map.has(record.employeeId)) map.set(record.employeeId, []);
    map.get(record.employeeId).push(record);
    return map;
  }, new Map());

  return normalizedLeaves.map((leave) => ({
    ...leave,
    ...buildReturnSnapshot(leave, attendanceByEmployee.get(leave.employeeId) || [], today)
  }));
};

const createNotificationRecord = async (client, io, payload) => {
  const notification = await client.notification.create({ data: payload });
  if (io) io.emit(`notification:${payload.userId}`, notification);
  return notification;
};

const findOverdueRecipients = async (client, leave) => {
  const department = String(leave?.employee?.department || '').trim();
  const recipientIds = new Set();
  if (leave?.employee?.userId) recipientIds.add(leave.employee.userId);

  if (!department) return [...recipientIds];

  const departmentWatchers = await client.user.findMany({
    where: {
      isActive: true,
      OR: [
        {
          role: { in: ['HOD', 'SUPERVISOR'] },
          employee: { is: { department } }
        },
        {
          role: { in: ['HOD', 'SUPERVISOR'] },
          permissions: { some: { moduleName: `record_department:${department}` } }
        }
      ]
    },
    select: { id: true }
  });

  for (const watcher of departmentWatchers) recipientIds.add(watcher.id);
  return [...recipientIds];
};

const buildOverdueMessage = (leave) => {
  const employeeName = leave?.employee?.name || 'Employee';
  const employeeCode = leave?.employee?.employeeCode ? ` (${leave.employee.employeeCode})` : '';
  const approvedUntil = formatDbDate(leave?.approvedToDate || leave?.plannedLeaveEndDate || leave?.toDate || leave?.endDate);
  return `${employeeName}${employeeCode} has not returned after approved leave until ${approvedUntil}.`;
};

const runLeaveReturnNotificationSweep = async (client, { io, logger = console, now = new Date(), preloadedLeaves } = {}) => {
  if (!client || process.env.AUTO_LEAVE_RETURN_NOTIFICATIONS === 'false') return { overdueLeaves: 0, notificationsSent: 0 };

  const today = getTodayDbDate(now);
  const sourceLeaves = Array.isArray(preloadedLeaves)
    ? preloadedLeaves
    : await client.leaveRequest.findMany({
        where: { status: 'APPROVED' },
        include: {
          employee: {
            select: {
              id: true,
              userId: true,
              name: true,
              employeeCode: true,
              department: true,
              designation: true
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      });

  const enrichedLeaves = Array.isArray(preloadedLeaves)
    ? preloadedLeaves
    : await enrichLeaveRequestsWithAttendance(client, sourceLeaves, { today });

  let notificationsSent = 0;
  const overdueLeaves = enrichedLeaves.filter((leave) => leave.overdueReturn);

  for (const leave of overdueLeaves) {
    const recipientIds = await findOverdueRecipients(client, leave);
    const message = buildOverdueMessage(leave);
    for (const userId of recipientIds) {
      const exists = await client.notification.findFirst({
        where: {
          userId,
          type: LEAVE_OVERDUE_NOTIFICATION_TYPE,
          link: LEAVE_OVERDUE_NOTIFICATION_LINK,
          message
        },
        select: { id: true }
      });
      if (exists) continue;
      await createNotificationRecord(client, io, {
        userId,
        title: 'Leave Return Overdue',
        message,
        type: LEAVE_OVERDUE_NOTIFICATION_TYPE,
        link: LEAVE_OVERDUE_NOTIFICATION_LINK
      });
      notificationsSent += 1;
    }
  }

  if (notificationsSent && logger?.info) {
    logger.info(`Leave return sweep sent ${notificationsSent} notification(s).`);
  }

  return {
    overdueLeaves: overdueLeaves.length,
    notificationsSent
  };
};

const startLeaveReturnScheduler = ({ prisma, io, logger = console } = {}) => {
  if (!prisma || process.env.AUTO_LEAVE_RETURN_NOTIFICATIONS === 'false') {
    if (logger?.info) logger.info('Leave return scheduler skipped. Set AUTO_LEAVE_RETURN_NOTIFICATIONS=true or leave it unset to enable.');
    return null;
  }
  if (leaveReturnTimer) return leaveReturnTimer;

  const interval = Number(process.env.AUTO_LEAVE_RETURN_CHECK_INTERVAL_MS || (60 * 60 * 1000));
  const run = () => runLeaveReturnNotificationSweep(prisma, { io, logger }).catch(() => {});

  setTimeout(run, 45000);
  leaveReturnTimer = setInterval(run, interval);
  if (leaveReturnTimer.unref) leaveReturnTimer.unref();

  if (logger?.info) {
    logger.info(`Leave return scheduler active. Check interval: ${Math.round(interval / 60000)} minute(s).`);
  }
  return leaveReturnTimer;
};

module.exports = {
  LEAVE_OVERDUE_NOTIFICATION_LINK,
  LEAVE_OVERDUE_NOTIFICATION_TYPE,
  buildReturnSnapshot,
  countInclusiveDays,
  enrichLeaveRequestsWithAttendance,
  formatDbDate,
  getTodayDbDate,
  parseLeaveDate,
  runLeaveReturnNotificationSweep,
  startLeaveReturnScheduler
};
