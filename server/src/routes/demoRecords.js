const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { prisma } = require('../db');
const { protect, checkPermission, adminOnly } = require('../middleware/auth');
const { deactivateEmployeeForExit } = require('../utils/employeeStatus');
const { assertCanAccessEmployee, getAccessibleEmployeeIds, scopedEmployeeWhere } = require('../utils/accessScope');
const upload = require('../middleware/upload');

const router = express.Router();
router.use(protect);

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'demo-records.json');

const today = () => {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const id = (prefix) => `${prefix}-${crypto.randomUUID()}`;

const defaultStore = () => ({
  customers: [],
  groups: [],
  transporters: [],
  jobs: [],
  trainings: [],
  performance: [],
  exits: [],
  leaves: [],
  outward: [],
});

const ensureStore = () => {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultStore(), null, 2));
  }

  const store = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  const defaults = defaultStore();
  let changed = false;
  for (const [key, value] of Object.entries(defaults)) {
    if (!Array.isArray(store[key])) {
      store[key] = value;
      changed = true;
    }
  }
  if (changed) fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
  return store;
};

const saveStore = (store) => fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
const pass = (req, res, next) => next();
const SCOPED_RECORD_KEYS = new Set(['leaves', 'exits', 'trainings', 'performance']);
const POPULATE_EMPLOYEE_KEYS = new Set(['leaves', 'performance', 'exits', 'trainings']);

const emitDemoRecordUpdated = (req, key, payload = {}) => {
  req.app.get('io')?.emit(`${key}:updated`, {
    at: new Date().toISOString(),
    ...payload
  });
};

const notifyEmployeeApproval = async (req, employeeId, { title, message, type, link }) => {
  if (!employeeId) return;
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, name: true, userId: true }
  });
  if (!employee?.userId) return;
  const notification = await prisma.notification.create({
    data: {
      userId: employee.userId,
      title,
      message: message(employee),
      type,
      link
    }
  });
  const io = req.app.get('io');
  if (io) io.emit(`notification:${employee.userId}`, notification);
};

const clampProgressPercent = (value, fallback = 0) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(0, Math.min(100, Math.round(number)));
};

const normalizeTrainingRuntime = (record = {}) => {
  const providerIds = Array.from(new Set([
    record.trainerEmployeeId,
    ...(Array.isArray(record.learnedFromEmployeeIds) ? record.learnedFromEmployeeIds : []),
  ].filter(Boolean).filter(employeeId => employeeId !== record.employeeId)));
  const currentRatings = record.trainerRatings && typeof record.trainerRatings === 'object' && !Array.isArray(record.trainerRatings)
    ? record.trainerRatings
    : {};
  record.trainerRatings = providerIds.reduce((ratings, employeeId) => {
    const current = currentRatings[employeeId] || {};
    ratings[employeeId] = {
      employeeId,
      ...current,
      rating: Number(current.rating) || 1,
    };
    return ratings;
  }, {});
  record.progressPercent = clampProgressPercent(record.progressPercent);
  if (String(record.status || '').toUpperCase() === 'COMPLETED') record.progressPercent = 100;
  return record;
};

const ensureTrainingGuide = (record = {}) => {
  const guideIds = Array.isArray(record.learnedFromEmployeeIds)
    ? Array.from(new Set(record.learnedFromEmployeeIds.filter(Boolean)))
    : [];
  if (record.employeeId && record.trainerEmployeeId === record.employeeId) {
    const error = new Error('Lead Facilitator trainee employee se alag hona chahiye');
    error.statusCode = 400;
    throw error;
  }
  if (record.employeeId && guideIds.includes(record.employeeId)) {
    const error = new Error('Learned From / Guide me trainee ko self add nahi kar sakte');
    error.statusCode = 400;
    throw error;
  }
  if (record.trainerEmployeeId && guideIds.includes(record.trainerEmployeeId)) {
    const error = new Error('Lead Facilitator already selected hai');
    error.statusCode = 400;
    throw error;
  }
  if (guideIds.length === 0) {
    const error = new Error('Learned From / Guide me kam se kam ek employee add karein');
    error.statusCode = 400;
    throw error;
  }
  const guideLearnings = record.guideLearnings && typeof record.guideLearnings === 'object' && !Array.isArray(record.guideLearnings)
    ? record.guideLearnings
    : {};
  const missingLearning = guideIds.some(employeeId => !String(guideLearnings[employeeId] || '').trim());
  if (missingLearning) {
    const error = new Error('Har guide employee ke liye What Employee Learned fill karein');
    error.statusCode = 400;
    throw error;
  }
  return guideIds;
};

const autoCloseExpiredJobs = (store) => {
  const todayKey = today();
  let changed = false;
  store.jobs = (store.jobs || []).map((job) => {
    const endDate = String(job.endDate || job.closingDate || job.lastDate || '').slice(0, 10);
    if (endDate && endDate < todayKey && job.status !== 'CLOSED') {
      const closedAt = new Date().toISOString();
      changed = true;
      return {
        ...job,
        status: 'CLOSED',
        autoClosedAt: closedAt,
        closedAt,
        closeReason: 'Auto closed after last date',
      };
    }
    return job;
  });
  return changed;
};

const getEmployees = async () => {
  try {
    return await prisma.employee.findMany({
      orderBy: { employeeCode: 'asc' },
    });
  } catch (err) {
    console.error('[DemoRecords] Failed to fetch employees:', err.message);
    return [];
  }
};

const populateEmployees = async (records) => {
  if (!Array.isArray(records)) return [];
  const employees = await getEmployees();
  const byId = new Map(employees.map(emp => [emp.id, emp]));
  
  return records.map((record, index) => {
    if (!record) return null;
    
    // 1. Try to find the actual employee assigned to this record
    let employee = record.employeeId ? byId.get(record.employeeId) : null;
    
    // 2. Only use fallback if NO employeeId exists (for legacy/sample data)
    if (!employee && !record.employeeId && employees.length > 0) {
      employee = employees[index % employees.length];
    }
    
    return {
      ...record,
      employeeId: record.employeeId || employee?.id || '',
      employee: employee || null,
    };
  }).filter(Boolean);
};

const filterScopedEmployeeRecords = async (records, user) => {
  if (!Array.isArray(records)) return [];
  const accessibleEmployeeIds = new Set(await getAccessibleEmployeeIds(prisma, user));
  return records.filter(record => record?.employeeId && accessibleEmployeeIds.has(record.employeeId));
};

const assertScopedRecordAccess = async (record, user) => {
  if (!record?.employeeId) {
    const error = new Error('Employee is required for this record');
    error.statusCode = 400;
    throw error;
  }
  await assertCanAccessEmployee(prisma, user, record.employeeId);
};

const normalizeText = (value) => String(value || '').trim().toLowerCase();

const normalizeDirectoryRecord = (key, record = {}) => {
  if (key !== 'customers') return record;
  const companyName = String(record.companyName || record.customerName || '').trim();
  const customerCode = String(record.customerCode || record.code || '').trim().toUpperCase()
    || `CUST-${Date.now().toString().slice(-6)}`;
  const gstNo = String(record.gstNo || record.gstNumber || '').trim().toUpperCase();
  const mobile = String(record.mobile || record.phone || '').trim();

  return {
    ...record,
    companyName,
    customerName: companyName,
    customerCode,
    code: customerCode,
    gstNo,
    gstNumber: gstNo,
    mobile,
    phone: record.phone || mobile,
  };
};

const getLinkedEmployeeForUser = async (user) => {
  if (!user?.id && !user?.email) return null;
  try {
    return await prisma.employee.findFirst({
      where: {
        OR: [
          user?.id ? { userId: user.id } : undefined,
          user?.email ? { email: user.email } : undefined,
        ].filter(Boolean),
      },
      select: { id: true, name: true },
    });
  } catch (err) {
    console.error('[DemoRecords] Failed to resolve linked employee:', err.message);
    return null;
  }
};

const sanitizeTrainingRatingsForUser = async (records, user) => {
  if (!Array.isArray(records)) return [];
  if (user?.role === 'ADMIN') return records;

  const employee = await getLinkedEmployeeForUser(user);
  if (!employee) return records;

  const employeeName = normalizeText(employee.name);
  return records.map((record) => {
    const providerIds = [
      record.trainerEmployeeId,
      ...(Array.isArray(record.learnedFromEmployeeIds) ? record.learnedFromEmployeeIds : []),
    ].filter(Boolean);
    const isProvider =
      providerIds.includes(employee.id)
      || (
        !record.trainerEmployeeId
        && employeeName
        && normalizeText(record.trainer) === employeeName
      );

    if (!isProvider) return record;

    const { traineeRating, traineeFeedback, trainerRatings, ...safeRecord } = record;
    return {
      ...safeRecord,
      ratingPrivate: true,
    };
  });
};

const withTree = (groups) => {
  const nodes = groups.map(group => ({ ...group, children: [] }));
  const byId = new Map(nodes.map(group => [group.id, group]));
  const roots = [];
  for (const group of nodes) {
    if (group.parentId && byId.has(group.parentId)) byId.get(group.parentId).children.push(group);
    else roots.push(group);
  }
  return roots;
};

const list = (key) => async (req, res) => {
  try {
    const store = ensureStore();
    if (key === 'jobs' && autoCloseExpiredJobs(store)) saveStore(store);
    let data = store[key] || [];
    
    // Add logging to debug registry load failures
    console.log(`[DemoRecords] Listing ${key}, count: ${data.length}`);
    
    if (POPULATE_EMPLOYEE_KEYS.has(key)) {
      try {
        data = await populateEmployees(data);
      } catch (popError) {
        console.error(`[DemoRecords] Population failed for ${key}:`, popError.message);
        // Continue with unpopulated data instead of failing the whole request
      }
    }

    if (SCOPED_RECORD_KEYS.has(key)) {
      data = await filterScopedEmployeeRecords(data, req.user);
    }

    if (key === 'trainings') {
      data = await sanitizeTrainingRatingsForUser(data, req.user);
    }
    
    if (key === 'groups') data = withTree(data);
    res.json({ success: true, data });
  } catch (e) {
    console.error(`[DemoRecords] List failed for ${key}:`, e.message);
    res.status(500).json({ success: false, message: e.message });
  }
};

const create = (key, prefix) => async (req, res) => {
  try {
    const store = ensureStore();
    if (key === 'trainings') {
      req.body.learnedFromEmployeeIds = ensureTrainingGuide(req.body);
      normalizeTrainingRuntime(req.body);
    }
    if (SCOPED_RECORD_KEYS.has(key)) {
      await assertScopedRecordAccess(req.body, req.user);
    }
    let record = {
      id: id(prefix),
      ...req.body,
      date: req.body.date || (key === 'outward' ? today() : req.body.date),
    };
    record = normalizeDirectoryRecord(key, record);
    if (key === 'outward') record.passNo = record.passNo || `OUT-${Date.now().toString().slice(-6)}`;
    
    if (key === 'exits') {
      record.status = record.status || 'PENDING';
      await deactivateEmployeeForExit(prisma, record.employeeId, record.exitDate || record.date, record.status);
    }

    store[key].unshift(record);
    saveStore(store);
    emitDemoRecordUpdated(req, key, { action: 'created', id: record.id });
    const responseRecord = key === 'trainings'
      ? (await sanitizeTrainingRatingsForUser([record], req.user))[0]
      : record;
    res.status(201).json({ success: true, data: responseRecord });
  } catch (e) {
    console.error(`[DemoRecords] Create failed for ${key}:`, e.message);
    res.status(e.statusCode || 500).json({ success: false, message: e.message });
  }
};

const update = (key) => async (req, res) => {
  try {
    const store = ensureStore();
    const index = store[key].findIndex(record => record.id === req.params.id);
    if (index === -1) return res.status(404).json({ success: false, message: 'Record not found' });
    if (key === 'jobs' && store[key][index].status === 'CLOSED') {
      return res.status(409).json({ success: false, message: 'Closed mandate cannot be edited' });
    }
    const oldRecord = store[key][index];
    if (SCOPED_RECORD_KEYS.has(key)) {
      await assertScopedRecordAccess(oldRecord, req.user);
      if (req.body.employeeId && req.body.employeeId !== oldRecord.employeeId) {
        await assertScopedRecordAccess(req.body, req.user);
      }
    }
    let patch = { ...req.body };
    if (key === 'jobs') {
      const requestedStatus = String(patch.status || '').toUpperCase();
      if (requestedStatus === 'DECLINED') {
        const stamp = new Date().toISOString();
        patch.status = 'CLOSED';
        patch.decisionStatus = 'DECLINED';
        patch.approvalDate = patch.approvalDate || stamp;
        patch.declinedAt = patch.declinedAt || stamp;
        patch.closedAt = patch.closedAt || stamp;
        patch.closeReason = patch.closeReason || 'Declined mandate';
      }
      const allowed = ['status', 'decisionStatus', 'approvalDate', 'approvedAt', 'declinedAt', 'closedAt', 'closeReason'];
      patch = Object.fromEntries(Object.entries(patch).filter(([field]) => allowed.includes(field)));
    }
    if (key === 'exits') {
      const allowed = ['status', 'approvedAt', 'approvalDate', 'approvedBy'];
      patch = Object.fromEntries(Object.entries(patch).filter(([field]) => allowed.includes(field)));
    }
    let nextRecord = normalizeDirectoryRecord(key, { ...oldRecord, ...patch });
    if (key === 'trainings') {
      nextRecord.learnedFromEmployeeIds = ensureTrainingGuide(nextRecord);
      normalizeTrainingRuntime(nextRecord);
    }

    if (key === 'exits') {
      nextRecord.status = nextRecord.status || 'PENDING';
      await deactivateEmployeeForExit(prisma, nextRecord.employeeId, nextRecord.exitDate || nextRecord.date, nextRecord.status);
      const nextStatus = String(nextRecord.status || '').toUpperCase();
      const oldStatus = String(oldRecord.status || '').toUpperCase();
      if (nextStatus !== oldStatus && ['APPROVED', 'DECLINED', 'REJECTED'].includes(nextStatus)) {
        try {
          await notifyEmployeeApproval(req, nextRecord.employeeId, {
            title: nextStatus === 'APPROVED' ? 'Exit Protocol Approved' : 'Exit Protocol Declined',
            message: (employee) => `${employee.name}, your exit protocol for ${nextRecord.exitDate || nextRecord.date || '-'} is ${nextStatus.toLowerCase()}.`,
            type: 'EXIT',
            link: '/hr/exit'
          });
        } catch (notifyError) {
          console.error('[DemoRecords] Exit employee notification failed:', notifyError.message);
        }
      }
    }

    store[key][index] = nextRecord;
    
    saveStore(store);
    emitDemoRecordUpdated(req, key, { action: 'updated', id: nextRecord.id, status: nextRecord.status });
    const responseRecord = key === 'trainings'
      ? (await sanitizeTrainingRatingsForUser([store[key][index]], req.user))[0]
      : store[key][index];
    res.json({ success: true, data: responseRecord });
  } catch (e) {
    console.error(`[DemoRecords] Update failed for ${key}:`, e.message);
    res.status(e.statusCode || 500).json({ success: false, message: e.message });
  }
};

const updateTrainingStatus = async (req, res) => {
  try {
    const store = ensureStore();
    const index = store.trainings.findIndex(record => record.id === req.params.id);
    if (index === -1) return res.status(404).json({ success: false, message: 'Record not found' });

    const oldStatus = String(store.trainings[index].status || 'ACTIVE').toUpperCase();
    await assertScopedRecordAccess(store.trainings[index], req.user);
    if (['COMPLETED', 'FAILED'].includes(oldStatus)) {
      return res.status(409).json({ success: false, message: 'Completed/failed training record locked hai' });
    }

    let status = String(req.body.status || '').toUpperCase();
    if (!['ACTIVE', 'IN_PROGRESS', 'COMPLETED', 'FAILED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid training status' });
    }

    let progressPercent = status === 'COMPLETED'
      ? 100
      : clampProgressPercent(req.body.progressPercent, clampProgressPercent(store.trainings[index].progressPercent));
    if (status === 'IN_PROGRESS' && progressPercent >= 100) {
      status = 'COMPLETED';
      progressPercent = 100;
    }

    store.trainings[index] = {
      ...store.trainings[index],
      status,
      progressPercent,
      statusUpdatedAt: req.body.statusUpdatedAt || new Date().toISOString(),
      statusUpdatedBy: req.user?.name || req.user?.email || 'System',
    };

    saveStore(store);
    emitDemoRecordUpdated(req, 'trainings', { action: 'status-updated', id: store.trainings[index].id, status });
    const responseRecord = (await sanitizeTrainingRatingsForUser([store.trainings[index]], req.user))[0];
    res.json({ success: true, data: responseRecord });
  } catch (e) {
    console.error('[DemoRecords] Training status update failed:', e.message);
    res.status(e.statusCode || 500).json({ success: false, message: e.message });
  }
};

const updateTrainingRating = async (req, res) => {
  try {
    const store = ensureStore();
    const index = store.trainings.findIndex(record => record.id === req.params.id);
    if (index === -1) return res.status(404).json({ success: false, message: 'Record not found' });

    const record = store.trainings[index];
    await assertScopedRecordAccess(record, req.user);
    if (String(record.status || '').toUpperCase() !== 'COMPLETED') {
      return res.status(409).json({ success: false, message: 'Training complete hone ke baad hi rating save hogi' });
    }
    if (record.ratingSubmittedAt) {
      return res.status(409).json({ success: false, message: 'Rating already submitted hai. Appraisal Registry me locked hai.' });
    }

    const isAdmin = String(req.user?.role || '').toUpperCase() === 'ADMIN';
    const linkedEmployee = await getLinkedEmployeeForUser(req.user);
    if (!isAdmin && (!linkedEmployee?.id || linkedEmployee.id !== record.employeeId)) {
      return res.status(403).json({ success: false, message: 'Rating sirf training lene wala user de sakta hai' });
    }

    const providerIds = Array.from(new Set([
      record.trainerEmployeeId,
      ...(Array.isArray(record.learnedFromEmployeeIds) ? record.learnedFromEmployeeIds : []),
    ].filter(Boolean).filter(employeeId => employeeId !== record.employeeId)));
    if (providerIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Trainer / guide record missing hai' });
    }

    const incomingRatings = req.body?.trainerRatings && typeof req.body.trainerRatings === 'object' && !Array.isArray(req.body.trainerRatings)
      ? req.body.trainerRatings
      : {};
    const oldRatings = record.trainerRatings && typeof record.trainerRatings === 'object' && !Array.isArray(record.trainerRatings)
      ? record.trainerRatings
      : {};
    const trainerRatings = providerIds.reduce((ratings, employeeId) => {
      const current = oldRatings[employeeId] || {};
      const incoming = incomingRatings[employeeId] || {};
      const rating = Math.max(1, Math.min(5, Math.round(Number(incoming.rating ?? current.rating) || 1)));
      ratings[employeeId] = {
        employeeId,
        employeeName: incoming.employeeName || current.employeeName || '',
        feedback: String(incoming.feedback ?? current.feedback ?? '').trim(),
        rating,
      };
      return ratings;
    }, {});

    const ratingValues = Object.values(trainerRatings).map(item => Number(item.rating) || 1);
    const traineeRating = Number((ratingValues.reduce((sum, value) => sum + value, 0) / ratingValues.length).toFixed(1));
    const traineeFeedback = Object.values(trainerRatings)
      .map(item => item.feedback)
      .filter(Boolean)
      .join(' | ');
    const now = new Date().toISOString();

    req.auditModule = 'Training Registry';
    req.auditRecordId = record.id;
    req.auditRecordLabel = record.title || record.id;
    req.auditBeforeSnapshot = record;

    store.trainings[index] = {
      ...record,
      trainerRatings,
      traineeRating,
      traineeFeedback,
      ratingSubmittedAt: now,
      ratingSubmittedBy: req.user?.name || req.user?.email || 'Trainee',
    };

    saveStore(store);
    emitDemoRecordUpdated(req, 'trainings', { action: 'rating-updated', id: record.id });
    const responseRecord = (await sanitizeTrainingRatingsForUser([store.trainings[index]], req.user))[0];
    res.json({ success: true, data: responseRecord });
  } catch (e) {
    console.error('[DemoRecords] Training rating update failed:', e.message);
    res.status(e.statusCode || 500).json({ success: false, message: e.message });
  }
};

const remove = (key) => async (req, res) => {
  try {
    const store = ensureStore();
    const index = store[key].findIndex(record => record.id === req.params.id);
    if (index === -1) return res.status(404).json({ success: false, message: 'Record not found' });

    const record = store[key][index];
    if (SCOPED_RECORD_KEYS.has(key)) {
      await assertScopedRecordAccess(record, req.user);
    }
    if (key === 'trainings') {
      req.body = req.body || {};
      const reason = String(req.body?.reason || '').trim();
      if (!reason) {
        return res.status(400).json({ success: false, message: 'Why delete training? Reason required.' });
      }
      req.auditModule = 'Training Registry';
      req.auditRecordId = record.id;
      req.auditRecordLabel = [record.title, record.employee?.name, record.employeeId].filter(Boolean).join(' - ');
      req.auditBeforeSnapshot = record;
      req.body.reason = reason;
    }

    store[key].splice(index, 1);
    saveStore(store);
    emitDemoRecordUpdated(req, key, { action: 'deleted', id: record.id });
    res.json({ success: true, message: 'Deleted', data: key === 'trainings' ? record : undefined });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};

const crud = (pathName, key, prefix, moduleName = '', options = {}) => {
  const readGuard = moduleName ? checkPermission(moduleName, 'read') : pass;
  const writeGuard = moduleName ? checkPermission(moduleName, 'write') : pass;
  const updateGuard = moduleName ? checkPermission(moduleName, options.updateAction || 'write') : pass;
  const deleteGuard = moduleName ? checkPermission(moduleName, 'deleteSingle') : pass;
  router.get(pathName, readGuard, list(key));
  router.post(pathName, writeGuard, create(key, prefix));
  router.put(`${pathName}/:id`, updateGuard, update(key));
  router.delete(`${pathName}/:id`, deleteGuard, remove(key));
};

crud('/customers', 'customers', 'customer');
crud('/transporters', 'transporters', 'transporter');
crud('/jobs', 'jobs', 'job', 'hr_recruitment', { updateAction: 'execute' });
router.put('/trainings/:id/rating', updateTrainingRating);
router.put('/trainings/:id/status', checkPermission('hr_training', 'execute'), updateTrainingStatus);
router.post('/trainings/import', checkPermission('hr_training', 'import'), create('trainings', 'training'));
crud('/trainings', 'trainings', 'training', 'hr_training');
router.get('/performance', adminOnly, list('performance'));
router.post('/performance', adminOnly, create('performance', 'performance'));
router.put('/performance/:id', adminOnly, update('performance'));
router.delete('/performance/:id', adminOnly, remove('performance'));
crud('/exits', 'exits', 'exit', 'hr_exit', { updateAction: 'execute' });
crud('/leaves', 'leaves', 'leave', 'hr_leaves');
crud('/gate-pass/outward', 'outward', 'outward');

router.post('/exits/upload-document', checkPermission('hr_exit', 'write'), upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
  const documentName = String(req.body?.documentName || req.body?.name || req.file.originalname || '').trim();
  res.json({
    success: true,
    data: {
      id: id('exit-doc'),
      documentName: documentName || req.file.originalname,
      fileName: req.file.originalname,
      fileUrl: `/uploads/${req.file.filename}`,
      fileSize: req.file.size,
      fileType: req.file.mimetype,
      uploadedAt: new Date().toISOString(),
      uploadedBy: req.user?.name || req.user?.email || 'HR'
    }
  });
});

router.get('/groups', list('groups'));
router.post('/groups', create('groups', 'group'));
router.put('/groups/:id', update('groups'));
router.delete('/groups/:id', remove('groups'));

const monthRange = (value) => {
  const now = new Date();
  const text = String(value || '').trim();
  const [yearText, monthText] = text.match(/^\d{4}-\d{2}$/) ? text.split('-') : [];
  const year = Number(yearText) || now.getFullYear();
  const month = Number(monthText) || now.getMonth() + 1;
  return {
    year,
    month,
    start: new Date(year, month - 1, 1),
    end: new Date(year, month, 1),
  };
};

const summarizeEssAttendance = (records) => {
  const summary = {
    present: 0,
    absent: 0,
    leave: 0,
    halfDay: 0,
    weekOff: 0,
    holiday: 0,
    late: 0,
    workDays: 0,
    totalHours: 0,
    overtimeHours: 0,
  };

  records.forEach((record) => {
    const status = String(record.status || '').toUpperCase();
    const hours = Number(record.hoursWorked || 0);
    summary.totalHours += hours;
    summary.overtimeHours += Math.max(0, hours - 8);

    if (status === 'PRESENT') summary.present += 1;
    else if (status === 'ABSENT') summary.absent += 1;
    else if (status === 'LEAVE') summary.leave += 1;
    else if (status === 'HALF_DAY') summary.halfDay += 1;
    else if (status === 'WEEKOFF') summary.weekOff += 1;
    else if (status === 'HOLIDAY') summary.holiday += 1;
    else if (status === 'LATE') {
      summary.late += 1;
      summary.present += 1;
    }
  });

  summary.workDays = summary.present + (summary.halfDay * 0.5);
  summary.totalHours = Math.round(summary.totalHours * 10) / 10;
  summary.overtimeHours = Math.round(summary.overtimeHours * 10) / 10;
  return summary;
};

router.get('/ess/me', async (req, res) => {
  try {
    const store = ensureStore();
    const selectedEmployeeId = String(req.query.employeeId || '').trim();
    const period = monthRange(req.query.month);
    const whereClause = scopedEmployeeWhere(req.user);
    const selfEmployee = await prisma.employee.findFirst({
      where: {
        OR: [
          { userId: req.user.id },
          { email: req.user.email },
        ],
      },
    });

    let employeeId = selectedEmployeeId;
    if (employeeId) {
      await assertCanAccessEmployee(prisma, req.user, employeeId);
    } else {
      employeeId = selfEmployee?.id || (await prisma.employee.findFirst({ where: whereClause, orderBy: { employeeCode: 'asc' } }))?.id;
    }

    if (!employeeId) return res.json({ success: true, data: null });

    const [employee, attendance, advances, salarySlips, gatePasses, employees] = await Promise.all([
      prisma.employee.findUnique({ where: { id: employeeId } }),
      prisma.attendance.findMany({
        where: {
          employeeId,
          date: { gte: period.start, lt: period.end },
        },
        orderBy: { date: 'desc' },
      }),
      prisma.employeeAdvance.findMany({ where: { employeeId }, orderBy: { date: 'desc' }, take: 5 }),
      prisma.salarySlip.findMany({ where: { employeeId }, orderBy: [{ year: 'desc' }, { month: 'desc' }], take: 5 }),
      prisma.employeeGatePass.findMany({ where: { employeeId }, orderBy: { date: 'desc' }, take: 5 }),
      prisma.employee.findMany({
        where: whereClause,
        select: { id: true, employeeCode: true, name: true, department: true, designation: true, isActive: true, profileImage: true },
        orderBy: { employeeCode: 'asc' },
      }),
    ]);

    const leaves = store.leaves.filter(item => item.employeeId === employee.id);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const lastSlip = salarySlips[0];
    const attendanceSummary = summarizeEssAttendance(attendance);

    res.json({
      success: true,
      data: {
        employees,
        employee,
        month: `${period.year}-${String(period.month).padStart(2, '0')}`,
        attendanceSummary,
        attendanceCount: attendanceSummary.present,
        pendingLeaves: leaves.filter(l => l.status === 'PENDING').length,
        totalAdvances: advances.reduce((sum, adv) => sum + Number(adv.amount || 0), 0),
        lastSalaryMonth: lastSlip ? `${monthNames[lastSlip.month - 1]} ${lastSlip.year}` : 'N/A',
        recentAttendance: attendance.map(a => ({
          date: a.date?.toISOString?.().slice(0, 10) || a.date,
          status: a.status,
          checkIn: a.checkIn ? a.checkIn.toTimeString().slice(0, 5) : '',
          checkOut: a.checkOut ? a.checkOut.toTimeString().slice(0, 5) : '',
          hoursWorked: a.hoursWorked || 0,
        })),
        recentSalarySlips: salarySlips,
        myRequests: [
          ...leaves.map(l => ({ type: `Leave - ${l.leaveType}`, date: l.startDate, status: l.status })),
          ...gatePasses.map(g => ({ type: g.passType || 'Gate Pass', date: g.date?.toISOString?.().slice(0, 10), status: g.status })),
        ],
      },
    });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

router.get('/qc', async (req, res) => {
  try {
    const data = await prisma.qCReport.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ success: true, data });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

router.get('/qc/parameters', async (req, res) => {
  try {
    const data = await prisma.qCParameter.findMany({ orderBy: { name: 'asc' } });
    res.json({ success: true, data });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

module.exports = router;
