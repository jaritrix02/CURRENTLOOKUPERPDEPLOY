const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect } = require('../middleware/auth');

const prisma = new PrismaClient();

router.use(protect);

const toNullableNumber = (value) => {
  if (value === '' || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const cleanPayload = (body = {}) => {
  const type = String(body.type || body.parameter?.type || 'RANGE').trim().toUpperCase();
  const numericType = ['RANGE', 'MIN_ONLY', 'MAX_ONLY', 'FIXED'].includes(type);
  return {
    itemId: body.itemId,
    parameterId: body.parameterId,
    type,
    minValue: numericType ? toNullableNumber(body.minValue) : null,
    maxValue: ['RANGE', 'MAX_ONLY'].includes(type) ? toNullableNumber(body.maxValue) : null,
    expectedValue: body.expectedValue === undefined || body.expectedValue === null ? null : String(body.expectedValue).trim(),
    remark: body.remark === undefined || body.remark === null ? null : String(body.remark).trim(),
    isActive: body.isActive === undefined ? true : Boolean(body.isActive)
  };
};

const include = {
  item: { include: { unit: true } },
  parameter: true
};

router.get('/', async (req, res) => {
  try {
    const where = {};
    if (req.query.itemId) where.itemId = req.query.itemId;
    if (req.query.activeOnly !== 'false') where.isActive = true;
    const data = await prisma.itemQCStandard.findMany({
      where,
      include,
      orderBy: [{ item: { itemName: 'asc' } }, { parameter: { name: 'asc' } }]
    });
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const payload = cleanPayload(req.body);
    if (!payload.itemId || !payload.parameterId) {
      return res.status(400).json({ success: false, message: 'Item aur QC parameter select karein.' });
    }
    const data = await prisma.itemQCStandard.upsert({
      where: { itemId_parameterId: { itemId: payload.itemId, parameterId: payload.parameterId } },
      update: payload,
      create: payload,
      include
    });
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const payload = cleanPayload(req.body);
    delete payload.itemId;
    delete payload.parameterId;
    const data = await prisma.itemQCStandard.update({
      where: { id: req.params.id },
      data: payload,
      include
    });
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await prisma.itemQCStandard.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
