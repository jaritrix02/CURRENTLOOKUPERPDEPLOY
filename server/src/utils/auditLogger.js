const { randomUUID } = require('crypto');
const { prisma } = require('../db');

const ACTION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SENSITIVE_KEYS = new Set(['password', 'token', 'authorization', 'accessToken', 'refreshToken']);

const moduleLabels = {
  employees: 'Employee Master',
  departments: 'Functional Departments',
  designations: 'Personnel Designations',
  'employee-categories': 'Personnel Classification',
  attendance: 'Attendance',
  salary: 'Salary',
  advances: 'Employee Advances',
  'employee-advances': 'Employee Advances',
  'employee-gate-passes': 'Employee Gate Pass',
  gatepass: 'Employee Gate Pass',
  'visitor-gate-passes': 'Visitor Gate Pass',
  users: 'User Management',
  items: 'Item Master',
  vendors: 'Vendors',
  stores: 'Stores',
  products: 'Products',
  movements: 'Stock Ledger',
  indents: 'Material Indent',
  'purchase-orders': 'Purchase Orders',
  'sales-orders': 'Sales Orders',
  costing: 'Costing',
  'gate-pass': 'Gate Pass',
  grn: 'GRN',
  'incoming-inspection': 'Incoming Inspection',
  'purchase-bills': 'Purchase Bills',
  'purchase-returns': 'Purchase Returns',
  bom: 'BOM',
  manufacturing: 'Manufacturing',
  tasks: 'Task Management',
  qc: 'Quality Control',
  'qc-parameters': 'QC Parameters',
  machines: 'Machine Master',
  breakdowns: 'Breakdowns',
  ci: 'CI and Lean',
  units: 'Units',
  gst: 'GST Rates',
  terms: 'Terms'
};

const ensureAuditLogTable = async (client = prisma) => {
  await client.$executeRaw`
    CREATE TABLE IF NOT EXISTS system_audit_logs (
      id TEXT PRIMARY KEY,
      module TEXT NOT NULL,
      action TEXT NOT NULL,
      method TEXT,
      route TEXT,
      record_id TEXT,
      record_label TEXT,
      summary TEXT,
      reason TEXT,
      status_code INTEGER,
      user_id TEXT,
      user_name TEXT,
      user_email TEXT,
      request_payload JSONB,
      response_payload JSONB,
      before_snapshot JSONB,
      after_snapshot JSONB,
      happened_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `;
};

const maskSensitive = (value) => {
  if (Array.isArray(value)) return value.map(maskSensitive);
  if (!value || typeof value !== 'object') return value;
  return Object.entries(value).reduce((result, [key, item]) => {
    if (SENSITIVE_KEYS.has(String(key).toLowerCase())) result[key] = '[hidden]';
    else result[key] = maskSensitive(item);
    return result;
  }, {});
};

const jsonText = (value) => JSON.stringify(maskSensitive(value ?? null));

const firstPathSegment = (url = '') => {
  const path = String(url).split('?')[0];
  const parts = path.split('/').filter(Boolean);
  return parts[0] === 'api' ? parts[1] : parts[0];
};

const inferModule = (url = '') => {
  const segment = firstPathSegment(url);
  return moduleLabels[segment] || (segment ? segment.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'System');
};

const inferAction = (req) => {
  const method = req.method;
  const path = String(req.originalUrl || req.url || '').toLowerCase();
  if (method === 'DELETE' || path.includes('delete') || path.includes('wipe')) return 'DELETE';
  if (method === 'PUT' || method === 'PATCH') return 'MODIFY';
  if (method === 'POST' && (path.includes('bulk') || path.includes('import'))) return 'IMPORT';
  return 'ADD';
};

const extractRecordId = (req, responsePayload) => {
  if (req.auditRecordId) return req.auditRecordId;
  if (responsePayload?.data?.id) return responsePayload.data.id;
  if (req.body?.id) return req.body.id;
  if (Array.isArray(req.body?.ids)) return `${req.body.ids.length} record(s)`;

  const path = String(req.originalUrl || req.url || '').split('?')[0];
  const parts = path.split('/').filter(Boolean);
  const candidate = parts[2];
  const reserved = new Set(['bulk', 'delete-selected', 'delete-bulk', 'documents', 'upload', 'wipe']);
  return candidate && !reserved.has(candidate) ? candidate : null;
};

const extractRecordLabel = (payload) => {
  const data = payload?.data || payload;
  if (!data || Array.isArray(data) || typeof data !== 'object') return '';
  return [
    data.employeeCode,
    data.name,
    data.companyName,
    data.itemCode,
    data.itemName,
    data.poNo,
    data.indentNo,
    data.gatePassNo,
    data.passNo,
    data.orderNo,
    data.title
  ].filter(Boolean).join(' - ');
};

const inferSummary = (entry) => {
  if (entry.summary) return entry.summary;
  if (entry.action === 'DELETE' && Array.isArray(entry.requestPayload?.ids)) {
    return entry.requestPayload.ids.length > 1 ? 'Multiple records deleted' : 'Record deleted';
  }
  if (entry.action === 'DELETE') return 'Record deleted';
  if (entry.action === 'MODIFY') return 'Record modified';
  if (entry.action === 'IMPORT') return 'Records imported';
  return 'Record added';
};

const writeAuditLog = async (entry, client = prisma) => {
  try {
    await ensureAuditLogTable(client);
    const requestPayload = jsonText(entry.requestPayload);
    const responsePayload = jsonText(entry.responsePayload);
    const beforeSnapshot = jsonText(entry.beforeSnapshot);
    const afterSnapshot = jsonText(entry.afterSnapshot);

    await client.$executeRaw`
      INSERT INTO system_audit_logs (
        id, module, action, method, route, record_id, record_label, summary, reason,
        status_code, user_id, user_name, user_email, request_payload, response_payload,
        before_snapshot, after_snapshot, happened_at
      ) VALUES (
        ${randomUUID()},
        ${entry.module || 'System'},
        ${entry.action || 'MODIFY'},
        ${entry.method || null},
        ${entry.route || null},
        ${entry.recordId || null},
        ${entry.recordLabel || null},
        ${inferSummary(entry)},
        ${entry.reason || null},
        ${entry.statusCode || null},
        ${entry.user?.id || entry.userId || null},
        ${entry.user?.name || entry.userName || null},
        ${entry.user?.email || entry.userEmail || null},
        ${requestPayload}::jsonb,
        ${responsePayload}::jsonb,
        ${beforeSnapshot}::jsonb,
        ${afterSnapshot}::jsonb,
        ${entry.happenedAt || new Date()}
      )
    `;
  } catch (error) {
    console.warn('[AUDIT] Log skipped:', error.message);
  }
};

const auditMiddleware = (req, res, next) => {
  if (!req.originalUrl?.startsWith('/api') || !ACTION_METHODS.has(req.method) || req.originalUrl.startsWith('/api/auth')) {
    return next();
  }

  let responsePayload = null;
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    responsePayload = body;
    return originalJson(body);
  };

  res.on('finish', () => {
    if (req.skipGenericAudit || res.statusCode >= 400) return;
    const action = inferAction(req);
    const module = req.auditModule || inferModule(req.originalUrl);
    const recordId = extractRecordId(req, responsePayload);
    const recordLabel = req.auditRecordLabel || extractRecordLabel(responsePayload) || extractRecordLabel(req.body);

    writeAuditLog({
      module,
      action,
      method: req.method,
      route: req.originalUrl,
      recordId,
      recordLabel,
      statusCode: res.statusCode,
      user: req.user,
      requestPayload: req.body,
      responsePayload,
      beforeSnapshot: req.auditBeforeSnapshot,
      afterSnapshot: req.auditAfterSnapshot || responsePayload?.data,
      reason: req.body?.reason || req.body?.modifyReason || req.body?.activationReason || null
    });
  });

  next();
};

const parseDateBoundary = (value, endOfDay = false) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (endOfDay) date.setHours(23, 59, 59, 999);
  else date.setHours(0, 0, 0, 0);
  return date;
};

const listAuditLogs = async ({ from, to, module, action, search } = {}) => {
  await ensureAuditLogTable();
  const where = [];
  const params = [];

  const fromDate = parseDateBoundary(from);
  const toDate = parseDateBoundary(to, true);
  if (fromDate) {
    params.push(fromDate);
    where.push(`happened_at >= $${params.length}`);
  }
  if (toDate) {
    params.push(toDate);
    where.push(`happened_at <= $${params.length}`);
  }
  if (module) {
    params.push(module);
    where.push(`module = $${params.length}`);
  }
  if (action) {
    params.push(action);
    where.push(`action = $${params.length}`);
  }
  const q = String(search || '').trim();
  if (q) {
    params.push(`%${q}%`);
    where.push(`(
      module ILIKE $${params.length} OR action ILIKE $${params.length} OR
      record_id ILIKE $${params.length} OR record_label ILIKE $${params.length} OR
      summary ILIKE $${params.length} OR reason ILIKE $${params.length} OR
      user_name ILIKE $${params.length} OR user_email ILIKE $${params.length} OR
      route ILIKE $${params.length} OR request_payload::text ILIKE $${params.length} OR
      response_payload::text ILIKE $${params.length} OR before_snapshot::text ILIKE $${params.length} OR
      after_snapshot::text ILIKE $${params.length}
    )`);
  }

  const rows = await prisma.$queryRawUnsafe(
    `SELECT * FROM system_audit_logs ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY happened_at DESC LIMIT 2000`,
    ...params
  );

  return rows.map(row => ({
    id: row.id,
    module: row.module,
    action: row.action,
    method: row.method,
    route: row.route,
    recordId: row.record_id,
    recordLabel: row.record_label,
    summary: row.summary,
    reason: row.reason,
    statusCode: row.status_code,
    userId: row.user_id,
    userName: row.user_name,
    userEmail: row.user_email,
    requestPayload: row.request_payload,
    responsePayload: row.response_payload,
    beforeSnapshot: row.before_snapshot,
    afterSnapshot: row.after_snapshot,
    happenedAt: row.happened_at
  }));
};

const clearAuditLogs = async () => {
  await ensureAuditLogTable();
  await prisma.$executeRaw`DELETE FROM system_audit_logs`;
  try {
    await prisma.$executeRaw`DELETE FROM attendance_delete_audit`;
  } catch (error) {
    // Legacy attendance audit table may not exist yet.
  }
};

module.exports = {
  auditMiddleware,
  clearAuditLogs,
  ensureAuditLogTable,
  listAuditLogs,
  writeAuditLog
};
