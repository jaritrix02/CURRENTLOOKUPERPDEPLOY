const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect } = require('../middleware/auth');
const prisma = new PrismaClient();

router.use(protect);

const toNullableNumber = (value) => {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error('Min/Max value numeric hona chahiye.');
  return number;
};

const cleanPayload = (body = {}) => {
  const type = String(body.type || 'RANGE').toUpperCase();
  const numericMinTypes = ['RANGE', 'MIN_ONLY', 'FIXED'];
  const numericMaxTypes = ['RANGE', 'MAX_ONLY'];

  return {
    ...body,
    type,
    minValue: numericMinTypes.includes(type) ? toNullableNumber(body.minValue) : null,
    maxValue: numericMaxTypes.includes(type) ? toNullableNumber(body.maxValue) : null
  };
};

// Get all parameters
router.get('/', async (req, res) => {
  try {
    const data = await prisma.qCParameter.findMany({
      orderBy: { name: 'asc' }
    });
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Create parameter
router.post('/', async (req, res) => {
  try {
    const data = await prisma.qCParameter.create({ data: cleanPayload(req.body) });
    res.json({ success: true, data });
  } catch (error) {
    res.status(error.message.includes('numeric') ? 400 : 500).json({ success: false, message: error.message });
  }
});

// Update parameter
router.put('/:id', async (req, res) => {
  try {
    const data = await prisma.qCParameter.update({
      where: { id: req.params.id },
      data: cleanPayload(req.body)
    });
    res.json({ success: true, data });
  } catch (error) {
    res.status(error.message.includes('numeric') ? 400 : 500).json({ success: false, message: error.message });
  }
});

// Delete parameter
router.delete('/:id', async (req, res) => {
  try {
    await prisma.qCParameter.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
