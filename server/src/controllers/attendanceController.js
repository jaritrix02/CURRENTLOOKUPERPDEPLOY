const { PrismaClient } = require('@prisma/client');
const { randomUUID } = require('crypto');
const { clearAuditLogs, listAuditLogs, writeAuditLog } = require('../utils/auditLogger');
const { assertActiveEmployee } = require('../utils/employeeStatus');
const prisma = new PrismaClient();

const ensureDeleteAuditTable = async (client = prisma) => {
  await client.$executeRaw`
    CREATE TABLE IF NOT EXISTS attendance_delete_audit (
      id TEXT PRIMARY KEY,
      attendance_id TEXT NOT NULL,
      employee_id TEXT,
      employee_code TEXT,
      employee_name TEXT,
      department TEXT,
      attendance_date DATE,
      status TEXT,
      check_in TIMESTAMP(3),
      check_out TIMESTAMP(3),
      hours_worked DOUBLE PRECISION,
      reason TEXT NOT NULL,
      deleted_by_id TEXT,
      deleted_by_name TEXT,
      deleted_by_email TEXT,
      deleted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `;
};

const parseDateParam = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const failValidation = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  throw error;
};

const isBlank = (value) => value === null || value === undefined || String(value).trim() === '';

const getDateKey = (value) => {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
};

const parseRequiredDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) failValidation('Attendance date is invalid');
  return date;
};

const parseOptionalDateTime = (value, label) => {
  if (isBlank(value)) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) failValidation(`${label} format invalid hai`);
  return date;
};

const validateAttendanceTimes = ({ date, checkIn, checkOut }) => {
  const attendanceDate = parseRequiredDate(date);
  const attendanceDateKey = getDateKey(date);
  const checkInDate = parseOptionalDateTime(checkIn, 'Entry time');
  const checkOutDate = parseOptionalDateTime(checkOut, 'Exit time');
  const now = new Date();

  if (!checkInDate && checkOutDate) failValidation('Exit time add karne se pehle entry time add karein');
  if (checkInDate && getDateKey(checkIn) !== attendanceDateKey) failValidation('Entry time attendance date ke same day ka hona chahiye');
  if (checkOutDate && getDateKey(checkOut) !== attendanceDateKey) failValidation('Exit time attendance date ke same day ka hona chahiye');
  if (checkInDate && checkInDate > now) failValidation('Entry time current time se future nahi ho sakta');
  if (checkOutDate && checkOutDate > now) failValidation('Exit time current time se future nahi ho sakta');
  if (checkInDate && checkOutDate && checkOutDate <= checkInDate) failValidation('Exit time entry time ke baad hona chahiye');

  const hoursWorked = checkInDate && checkOutDate ? (checkOutDate - checkInDate) / 3600000 : null;
  return { attendanceDate, checkInDate, checkOutDate, hoursWorked };
};

const buildModifyReasonData = (reason, user) => {
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) return {};
  return {
    modifiedBy: user?.id || null,
    modifyReason: JSON.stringify([{ reason: cleanReason, date: new Date(), by: user?.name || user?.email || 'HR' }])
  };
};

const createDeleteAudit = async (client, record, reason, user) => {
  await client.$executeRaw`
    INSERT INTO attendance_delete_audit (
      id, attendance_id, employee_id, employee_code, employee_name, department,
      attendance_date, status, check_in, check_out, hours_worked, reason,
      deleted_by_id, deleted_by_name, deleted_by_email, deleted_at
    ) VALUES (
      ${randomUUID()},
      ${record.id},
      ${record.employeeId},
      ${record.employee?.employeeCode || null},
      ${record.employee?.name || null},
      ${record.employee?.department || null},
      ${record.date},
      ${record.status},
      ${record.checkIn},
      ${record.checkOut},
      ${record.hoursWorked},
      ${reason},
      ${user?.id || null},
      ${user?.name || null},
      ${user?.email || null},
      ${new Date()}
    )
  `;
};

// GET /api/attendance?from=&to=&employeeId=
const getAttendance = async (req, res) => {
  try {
    const { from, to, employeeId, department, status, search, activeOnly } = req.query;
    const where = {};
    if (employeeId) where.employeeId = employeeId;
    if (status) where.status = status;
    const employeeWhere = {};
    if (department) employeeWhere.department = department;
    if (String(activeOnly || '').toLowerCase() === 'true') employeeWhere.isActive = true;
    if (Object.keys(employeeWhere).length) where.employee = employeeWhere;
    if (from || to) {
      where.date = {};
      const fromDate = parseDateParam(from);
      const toDate = parseDateParam(to);
      if (fromDate) where.date.gte = fromDate;
      if (toDate)   where.date.lte = toDate;
    }
    const q = String(search || '').trim();
    if (q) {
      where.OR = [
        { employee: { name: { contains: q, mode: 'insensitive' } } },
        { employee: { employeeCode: { contains: q, mode: 'insensitive' } } }
      ];
    }
    const records = await prisma.attendance.findMany({
      where,
      include: { employee: { select: { name: true, employeeCode: true, department: true } } },
      orderBy: { date: 'desc' }
    });
    res.json({ success: true, data: records });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/attendance/summary  — daily summary
const getDailySummary = async (req, res) => {
  try {
    const { date, activeOnly } = req.query;
    const target = date ? new Date(date) : new Date();
    const where = { date: target };
    if (String(activeOnly || '').toLowerCase() === 'true') where.employee = { isActive: true };
    const records = await prisma.attendance.findMany({
      where,
      include: { employee: true }
    });
    const present = records.filter(r => r.status === 'PRESENT' || r.status === 'HALF_DAY');
    const totalHours = present.reduce((sum, r) => sum + (r.hoursWorked || 0), 0);
    res.json({ success: true, data: { date: target, totalPresent: present.length, totalAbsent: records.filter(r => r.status === 'ABSENT').length, totalHours, records } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/attendance
const markAttendance = async (req, res) => {
  try {
    const { employeeId, date, status, checkIn, checkOut, modifyReason } = req.body;
    await assertActiveEmployee(prisma, employeeId);
    const { attendanceDate, checkInDate, checkOutDate, hoursWorked } = validateAttendanceTimes({ date, checkIn, checkOut });
    const modifyReasonData = buildModifyReasonData(modifyReason, req.user);
    const record = await prisma.attendance.upsert({
      where: { employeeId_date: { employeeId, date: attendanceDate } },
      create: { employeeId, date: attendanceDate, status, checkIn: checkInDate, checkOut: checkOutDate, hoursWorked, ...modifyReasonData },
      update: { status, checkIn: checkInDate, checkOut: checkOutDate, hoursWorked, ...modifyReasonData }
    });
    req.app.get('io')?.emit('attendance:updated', { date, employeeId });
    res.json({ success: true, data: record });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

// POST /api/attendance/bulk
const markBulkAttendance = async (req, res) => {
  try {
    const records = req.body; // Array of { employeeId, date, status, checkIn, checkOut }
    if (!Array.isArray(records)) return res.status(400).json({ success: false, message: 'Expected an array' });
    
    let count = 0;
    for (const [index, data] of records.entries()) {
      if (!data.employeeId || !data.date || !data.status) continue;
      await assertActiveEmployee(prisma, data.employeeId);
      let attendanceTime;
      try {
        attendanceTime = validateAttendanceTimes(data);
      } catch (error) {
        error.message = `Record ${index + 1}: ${error.message}`;
        throw error;
      }
      await prisma.attendance.upsert({
        where: { employeeId_date: { employeeId: data.employeeId, date: attendanceTime.attendanceDate } },
        create: { employeeId: data.employeeId, date: attendanceTime.attendanceDate, status: data.status, checkIn: attendanceTime.checkInDate, checkOut: attendanceTime.checkOutDate, hoursWorked: attendanceTime.hoursWorked },
        update: { status: data.status, checkIn: attendanceTime.checkInDate, checkOut: attendanceTime.checkOutDate, hoursWorked: attendanceTime.hoursWorked }
      });
      count++;
    }
    req.app.get('io')?.emit('attendance:updated', { bulk: true });
    res.json({ success: true, message: `Marked attendance for ${count} employees` });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

// PUT /api/attendance/:id  — HR modifies with reason
const deleteAttendanceRecords = async (ids, reason, req) => {
  req.skipGenericAudit = true;
  const cleanIds = [...new Set((ids || []).filter(Boolean))];
  const cleanReason = String(reason || '').trim();
  if (!cleanIds.length) {
    const error = new Error('Please select attendance record(s) to delete');
    error.statusCode = 400;
    throw error;
  }
  if (!cleanReason) {
    const error = new Error('Delete reason is required');
    error.statusCode = 400;
    throw error;
  }

  await ensureDeleteAuditTable();
  const records = await prisma.attendance.findMany({
    where: { id: { in: cleanIds } },
    include: { employee: { select: { name: true, employeeCode: true, department: true } } }
  });

  if (records.length !== cleanIds.length) {
    const error = new Error('Some selected attendance records were not found');
    error.statusCode = 404;
    throw error;
  }

  await prisma.$transaction(async (tx) => {
    for (const record of records) {
      await createDeleteAudit(tx, record, cleanReason, req.user);
      await writeAuditLog({
        module: 'Attendance',
        action: 'DELETE',
        method: req.method,
        route: req.originalUrl,
        recordId: record.id,
        recordLabel: `${record.employee?.employeeCode || ''} - ${record.employee?.name || ''}`.trim(),
        summary: cleanIds.length > 1 ? 'Multiple attendance record delete' : 'Attendance record delete',
        reason: cleanReason,
        statusCode: 200,
        user: req.user,
        requestPayload: { ids: cleanIds, reason: cleanReason },
        beforeSnapshot: record
      }, tx);
    }
    await tx.attendance.deleteMany({ where: { id: { in: cleanIds } } });
  });

  req.app.get('io')?.emit('attendance:updated', { deleted: cleanIds });
  return records.length;
};

// DELETE /api/attendance/:id
const deleteAttendance = async (req, res) => {
  try {
    const count = await deleteAttendanceRecords([req.params.id], req.body?.reason, req);
    res.json({ success: true, message: `Deleted ${count} attendance record`, data: { deleted: count } });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

// POST /api/attendance/delete-bulk
const deleteBulkAttendance = async (req, res) => {
  try {
    const count = await deleteAttendanceRecords(req.body?.ids, req.body?.reason, req);
    res.json({ success: true, message: `Deleted ${count} attendance records`, data: { deleted: count } });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

// GET /api/attendance/delete-audit
const getDeleteAudit = async (req, res) => {
  try {
    const data = await listAuditLogs(req.query);
    res.json({ success: true, data });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const clearDeleteAudit = async (req, res) => {
  try {
    req.skipGenericAudit = true;
    await clearAuditLogs();
    res.json({ success: true, message: 'Audit register cleaned successfully' });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const modifyAttendance = async (req, res) => {
  try {
    const { checkIn, checkOut, status, modifyReason } = req.body;
    // Get existing record to append history
    const existing = await prisma.attendance.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Record not found' });
    const { checkInDate, checkOutDate, hoursWorked } = validateAttendanceTimes({ date: existing.date, checkIn, checkOut });
    req.auditBeforeSnapshot = existing;
    
    let history = [];
    if (existing.modifyReason) {
      try { history = JSON.parse(existing.modifyReason); } catch(e) { history = [{ reason: existing.modifyReason, date: existing.updatedAt }]; }
    }
    history.push({ reason: modifyReason, date: new Date(), by: req.user?.name || req.user?.email || 'HR' });
    
    const record = await prisma.attendance.update({
      where: { id: req.params.id },
      data: {
        checkIn:  checkInDate,
        checkOut: checkOutDate,
        status, hoursWorked,
        modifiedBy:   req.user?.id,
        modifyReason: JSON.stringify(history)
      }
    });
    req.auditAfterSnapshot = record;
    req.auditRecordId = record.id;
    req.auditRecordLabel = record.employeeId;
    req.app.get('io')?.emit('attendance:updated', { id: req.params.id, date: record.date });
    res.json({ success: true, data: record });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

module.exports = {
  getAttendance,
  getDailySummary,
  markAttendance,
  modifyAttendance,
  markBulkAttendance,
  deleteAttendance,
  deleteBulkAttendance,
  getDeleteAudit,
  clearDeleteAudit
};
