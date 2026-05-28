const { prisma } = require('../db');
const VISITOR_STATUSES = ['PENDING', 'IN', 'OUT', 'DECLINED'];

const normalizeVisitorStatus = (status) => {
  const normalized = String(status || 'PENDING').trim().toUpperCase();
  const mapped = normalized === 'APPROVED' ? 'IN' : normalized === 'REJECTED' ? 'DECLINED' : normalized;
  if (!VISITOR_STATUSES.includes(mapped)) {
    const error = new Error('Valid visitor status is required');
    error.statusCode = 400;
    throw error;
  }
  return mapped;
};

const requiredText = (value, label) => {
  const clean = String(value || '').trim();
  if (!clean) throw new Error(`${label} is required`);
  return clean;
};

const parseDate = (value) => {
  if (!value) return new Date();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('Valid date is required');
  return date;
};

const todayDateOnly = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

const parseDateTime = (dateValue, timeValue) => {
  if (!timeValue) return null;
  const text = String(timeValue).trim();
  if (!text) return null;
  if (text.includes('T')) {
    const date = new Date(text);
    if (Number.isNaN(date.getTime())) throw new Error('Valid time is required');
    return date;
  }

  const baseDate = dateValue instanceof Date
    ? dateValue.toISOString().slice(0, 10)
    : String(dateValue || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const date = new Date(`${baseDate}T${text.length === 5 ? `${text}:00` : text}`);
  if (Number.isNaN(date.getTime())) throw new Error('Valid time is required');
  return date;
};

const getVisitorGatePasses = async (req, res) => {
  try {
    const data = await prisma.visitorGatePass.findMany({
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }]
    });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const createVisitorGatePass = async (req, res) => {
  try {
    const { visitorName, contactNo, idProof, whomToMeet, purpose, inTime, status } = req.body;
    const visitDate = todayDateOnly();
    const nextStatus = normalizeVisitorStatus(status);
    const record = await prisma.visitorGatePass.create({
      data: {
        visitorName: requiredText(visitorName, 'Visitor name'),
        contactNo: requiredText(contactNo, 'Mobile number'),
        idProof: String(idProof || '').trim() || null,
        whomToMeet: requiredText(whomToMeet, 'Whom to meet'),
        purpose: requiredText(purpose, 'Purpose'),
        date: visitDate,
        inTime: parseDateTime(date, inTime) || new Date(),
        status: nextStatus
      }
    });
    res.status(201).json({ success: true, data: record, message: 'VISITOR ENTRY RECORDED' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message.toUpperCase() });
  }
};

const updateVisitorGatePass = async (req, res) => {
  try {
    const { inTime, outTime, status } = req.body;
    const existing = await prisma.visitorGatePass.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'VISITOR ENTRY NOT FOUND' });

    const nextStatus = status ? normalizeVisitorStatus(status) : (outTime ? 'OUT' : existing.status);
    const data = {
      status: nextStatus
    };

    if (inTime !== undefined) data.inTime = parseDateTime(existing.date, inTime);
    if (outTime !== undefined) data.outTime = parseDateTime(existing.date, outTime);
    if (nextStatus === 'IN' && !data.inTime && !existing.inTime) data.inTime = new Date();
    if (nextStatus === 'OUT' && !data.outTime && !existing.outTime) data.outTime = new Date();

    const record = await prisma.visitorGatePass.update({
      where: { id: req.params.id },
      data
    });
    res.json({ success: true, data: record, message: 'VISITOR STATUS UPDATED' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message.toUpperCase() });
  }
};

const deleteVisitorGatePass = async (req, res) => {
  try {
    await prisma.visitorGatePass.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'VISITOR ENTRY DELETED' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message.toUpperCase() });
  }
};

module.exports = {
  getVisitorGatePasses,
  createVisitorGatePass,
  updateVisitorGatePass,
  deleteVisitorGatePass
};
