const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect, adminOnly } = require('../middleware/auth');
const { v4: uuidv4 } = require('uuid');
const prisma = new PrismaClient();

router.use(protect);

const toBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') return value;
  const text = String(value ?? '').trim().toLowerCase();
  if (['true', 'yes', 'y', '1'].includes(text)) return true;
  if (['false', 'no', 'n', '0'].includes(text)) return false;
  return fallback;
};

const toNumber = (value, fallback = 0) => {
  const number = Number(String(value ?? '').trim());
  return Number.isFinite(number) ? number : fallback;
};

const DEFAULT_UNITS = [
  { unitCode: 'PCS', unitName: 'Pieces', description: 'Individual items', decimalPlaces: 0, isBaseUnit: true, conversionFactor: 1 },
  { unitCode: 'KG', unitName: 'Kilograms', description: 'Weight in KG', decimalPlaces: 2, isBaseUnit: true, conversionFactor: 1 },
  { unitCode: 'NOS', unitName: 'Numbers', description: 'Countable units', decimalPlaces: 0, isBaseUnit: true, conversionFactor: 1 },
  { unitCode: 'LTR', unitName: 'Litres', description: 'Liquid volume', decimalPlaces: 2, isBaseUnit: true, conversionFactor: 1 },
];

const ensureDefaultUnits = async () => {
  const [usage] = await prisma.$queryRaw`SELECT COUNT(*)::int AS "unitCount" FROM "units"`;
  if (Number(usage?.unitCount || 0) > 0) return;

  for (const unit of DEFAULT_UNITS) {
    await prisma.$executeRaw`
      INSERT INTO "units" ("id", "unitName", "unitCode", "description", "decimalPlaces", "isBaseUnit", "conversionFactor")
      VALUES (${uuidv4()}, ${unit.unitName}, ${unit.unitCode}, ${unit.description}, ${unit.decimalPlaces}, ${unit.isBaseUnit}, ${unit.conversionFactor})
      ON CONFLICT ("unitCode") DO NOTHING
    `;
  }
};

const sanitizeUnitPayload = (body = {}) => {
  const unitCode = String(body.unitCode || body.UnitCode || '').trim().toUpperCase();
  const unitName = String(body.unitName || body.UnitName || '').trim();

  if (!unitCode) throw new Error('Unit code is required');
  if (!unitName) throw new Error('Unit name is required');

  return {
    unitCode,
    unitName,
    description: String(body.description || body.Description || '').trim() || null,
    decimalPlaces: Math.max(0, Math.trunc(toNumber(body.decimalPlaces ?? body.DecimalPlaces, 0))),
    isBaseUnit: toBoolean(body.isBaseUnit ?? body.IsBaseUnit, true),
    conversionFactor: Math.max(0, toNumber(body.conversionFactor ?? body.ConversionFactor, 1)) || 1
  };
};

const unitDeleteBlockedMessage = (itemCount) => (
  `Unit delete blocked. Ye unit ${itemCount} item record(s) me use ho rahi hai. Pehle Item Master me linked item ka unit change karein ya item delete karein, phir unit delete karein.`
);

const sendFriendlyDeleteError = (res, error) => {
  const details = String(error?.message || '');
  const isLinkedRecordError = details.includes('foreign key constraint')
    || details.includes('violates RESTRICT')
    || details.includes('items_unitId_fkey');

  if (isLinkedRecordError) {
    const message = 'Unit delete blocked. Ye unit Item Master me use ho rahi hai. Pehle linked item ka unit change karein ya item delete karein, phir unit delete karein.';
    return res.status(409).json({ success: false, message, error: message });
  }

  return res.status(500).json({ success: false, message: details || 'Unit delete failed', error: details || 'Unit delete failed' });
};

router.get('/', async (req,res) => {
  try {
    await ensureDefaultUnits();
    const d = await prisma.$queryRaw`
      SELECT "id", "unitName", "unitCode", "description", "decimalPlaces", "isBaseUnit", "conversionFactor", "createdAt"
      FROM "units"
      ORDER BY "createdAt" DESC
    `;
    res.json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});

router.post('/', async (req,res) => {
  try {
    const payload = sanitizeUnitPayload(req.body);
    const id = uuidv4();
    const [d] = await prisma.$queryRaw`
      INSERT INTO "units" ("id", "unitName", "unitCode", "description", "decimalPlaces", "isBaseUnit", "conversionFactor")
      VALUES (${id}, ${payload.unitName}, ${payload.unitCode}, ${payload.description}, ${payload.decimalPlaces}, ${payload.isBaseUnit}, ${payload.conversionFactor})
      RETURNING "id", "unitName", "unitCode", "description", "decimalPlaces", "isBaseUnit", "conversionFactor", "createdAt"
    `;
    res.status(201).json({success:true,data:d});
  } catch(e){ res.status(400).json({success:false,message:e.message}); }
});

router.put('/:id', async (req,res) => {
  try {
    const payload = sanitizeUnitPayload(req.body);
    const [d] = await prisma.$queryRaw`
      UPDATE "units"
      SET "unitName" = ${payload.unitName},
          "unitCode" = ${payload.unitCode},
          "description" = ${payload.description},
          "decimalPlaces" = ${payload.decimalPlaces},
          "isBaseUnit" = ${payload.isBaseUnit},
          "conversionFactor" = ${payload.conversionFactor}
      WHERE "id" = ${req.params.id}
      RETURNING "id", "unitName", "unitCode", "description", "decimalPlaces", "isBaseUnit", "conversionFactor", "createdAt"
    `;
    if (!d) return res.status(404).json({success:false,message:'Unit not found'});
    res.json({success:true,data:d});
  } catch(e){ res.status(400).json({success:false,message:e.message}); }
});

router.delete('/:id', adminOnly, async (req,res) => {
  try {
    const [usage] = await prisma.$queryRaw`
      SELECT COUNT(*)::int AS "itemCount"
      FROM "items"
      WHERE "unitId" = ${req.params.id}
    `;
    if (Number(usage?.itemCount || 0) > 0) {
      const message = unitDeleteBlockedMessage(Number(usage.itemCount));
      return res.status(409).json({success:false,message,error:message});
    }

    const deleted = await prisma.$executeRaw`DELETE FROM "units" WHERE "id" = ${req.params.id}`;
    if (!deleted) return res.status(404).json({success:false,message:'Unit not found',error:'Unit not found'});
    res.json({success:true,message:'Deleted'});
  } catch(e){ return sendFriendlyDeleteError(res, e); }
});

module.exports = router;
