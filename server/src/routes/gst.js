const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect } = require('../middleware/auth');
const prisma = new PrismaClient();
router.use(protect);

const clean = (value) => String(value || '').trim();
const numberOrZero = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const pick = (body, keys) => {
  for (const key of keys) {
    if (body[key] !== undefined && body[key] !== null && clean(body[key]) !== '') return body[key];
  }
  return undefined;
};

const normalizeGstPayload = (body = {}) => {
  const hsnCode = clean(pick(body, ['hsnCode', 'itemHsnCode', 'Item HSN Code', 'ITEM HSN CODE']));
  const hsnName = clean(pick(body, ['hsnName', 'itemHsnName', 'Item HSN Name', 'ITEM HSN NAME']));
  const sgstRate = numberOrZero(pick(body, ['sgstRate', 'SGST Rate', 'SGST RATE']));
  const cgstRate = numberOrZero(pick(body, ['cgstRate', 'CGST Rate', 'CGST RATE']));
  const igstRate = numberOrZero(pick(body, ['igstRate', 'IGST Rate', 'IGST RATE', 'rate']));
  const type = ['CGST', 'SGST', 'IGST'].includes(body.type) ? body.type : 'IGST';
  const rate = numberOrZero(body.rate ?? igstRate);

  return {
    type,
    rateName: clean(body.rateName) || hsnName || hsnCode || `${type} ${rate}%`,
    rate,
    hsnCode: hsnCode || null,
    hsnName: hsnName || null,
    sgstRate,
    cgstRate,
    igstRate: igstRate || rate,
    status: clean(body.status) || 'Active'
  };
};

const ensureUniqueHsnName = async (hsnName, ignoreId = null) => {
  if (!hsnName) {
    const error = new Error('Item HSN Name required hai.');
    error.statusCode = 400;
    throw error;
  }

  const duplicate = await prisma.gSTRate.findFirst({
    where: {
      hsnName: { equals: hsnName, mode: 'insensitive' },
      ...(ignoreId ? { id: { not: ignoreId } } : {})
    },
    select: { id: true, hsnCode: true, hsnName: true }
  });

  if (duplicate) {
    const error = new Error(`Item HSN Name "${hsnName}" already exists. HSN Code duplicate ho sakta hai, lekin HSN Name duplicate allowed nahi hai.`);
    error.statusCode = 409;
    throw error;
  }
};

const handleGstError = (res, error) => {
  res.status(error.statusCode || 500).json({ success: false, message: error.message });
};

router.get('/', async (req,res) => {
  try {
    const map = {units:'unitOfMeasurement',gst:'gSTRate',terms:'termsAndConditions',vendors:'vendor',stores:'store'};
    const model = 'gst';
    const modelMap = {units:'unitOfMeasurement',gst:'gSTRate',terms:'termsAndConditions',vendors:'vendor',stores:'store'};
    const d = await prisma[modelMap[model]].findMany({orderBy:{createdAt:'desc'}});
    res.json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});
router.post('/', async (req,res) => {
  try {
    const modelMap = {units:'unitOfMeasurement',gst:'gSTRate',terms:'termsAndConditions',vendors:'vendor',stores:'store'};
    const data = normalizeGstPayload(req.body);
    await ensureUniqueHsnName(data.hsnName);
    const d = await prisma[modelMap['gst']].create({data});
    res.status(201).json({success:true,data:d});
  } catch(e){ handleGstError(res, e); }
});
router.put('/:id', async (req,res) => {
  try {
    const modelMap = {units:'unitOfMeasurement',gst:'gSTRate',terms:'termsAndConditions',vendors:'vendor',stores:'store'};
    const data = normalizeGstPayload(req.body);
    await ensureUniqueHsnName(data.hsnName, req.params.id);
    const d = await prisma[modelMap['gst']].update({where:{id:req.params.id},data});
    res.json({success:true,data:d});
  } catch(e){ handleGstError(res, e); }
});
router.delete('/:id', async (req,res) => {
  try {
    const modelMap = {units:'unitOfMeasurement',gst:'gSTRate',terms:'termsAndConditions',vendors:'vendor',stores:'store'};
    await prisma[modelMap['gst']].delete({where:{id:req.params.id}});
    res.json({success:true,message:'Deleted'});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});
module.exports = router;
