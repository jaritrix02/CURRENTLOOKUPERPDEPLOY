const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect, adminOnly } = require('../middleware/auth');
const prisma = new PrismaClient();

router.use(protect);

const compactString = (value) => String(value ?? '').trim();
const optionalString = (value) => {
  const text = compactString(value);
  return text || null;
};
const numberOrDefault = (value, fallback = 0) => {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};
const dateOrNull = (value) => (value ? new Date(value) : null);

const buildVendorPayload = (body = {}, { partial = false } = {}) => {
  const payload = { ...body };

  delete payload.id;
  delete payload.createdAt;
  delete payload.updatedAt;
  delete payload.group;
  delete payload.gstRegDate;
  delete payload.countryId;
  delete payload.stateId;
  delete payload.cityId;

  if (!partial || payload.companyName !== undefined) payload.companyName = compactString(payload.companyName).toUpperCase();
  if (!partial || payload.vendorCode !== undefined) payload.vendorCode = compactString(payload.vendorCode).toUpperCase();
  if (!partial || payload.contactPerson !== undefined) payload.contactPerson = compactString(payload.contactPerson).toUpperCase();
  if (!partial || payload.email !== undefined) payload.email = compactString(payload.email).toLowerCase();
  if (!partial || payload.address !== undefined) payload.address = compactString(payload.address).toUpperCase();
  if (payload.printName !== undefined) payload.printName = optionalString(payload.printName)?.toUpperCase() || null;
  if (payload.groupName !== undefined) payload.groupName = optionalString(payload.groupName)?.toUpperCase() || null;
  if (payload.category !== undefined) payload.category = optionalString(payload.category)?.toUpperCase() || null;
  if (payload.mobile !== undefined) payload.mobile = optionalString(payload.mobile);
  if (payload.phone !== undefined) payload.phone = optionalString(payload.phone);
  if (payload.website !== undefined) payload.website = optionalString(payload.website);
  if (payload.address2 !== undefined) payload.address2 = optionalString(payload.address2)?.toUpperCase() || null;
  if (payload.address3 !== undefined) payload.address3 = optionalString(payload.address3)?.toUpperCase() || null;
  if (payload.city !== undefined) payload.city = optionalString(payload.city)?.toUpperCase() || null;
  if (payload.state !== undefined) payload.state = optionalString(payload.state)?.toUpperCase() || null;
  if (payload.country !== undefined) payload.country = optionalString(payload.country)?.toUpperCase() || null;
  if (payload.pinCode !== undefined) payload.pinCode = optionalString(payload.pinCode);
  if (payload.fax !== undefined) payload.fax = optionalString(payload.fax);
  if (payload.panNumber !== undefined) payload.panNumber = optionalString(payload.panNumber)?.toUpperCase() || null;
  if (payload.gstNumber !== undefined) payload.gstNumber = optionalString(payload.gstNumber)?.toUpperCase() || null;
  if (payload.tanNumber !== undefined) payload.tanNumber = optionalString(payload.tanNumber)?.toUpperCase() || null;
  if (payload.cinNumber !== undefined) payload.cinNumber = optionalString(payload.cinNumber)?.toUpperCase() || null;
  if (payload.msmeNumber !== undefined) payload.msmeNumber = optionalString(payload.msmeNumber)?.toUpperCase() || null;
  if (payload.cstNumber !== undefined) payload.cstNumber = optionalString(payload.cstNumber)?.toUpperCase() || null;
  if (payload.tinNumber !== undefined) payload.tinNumber = optionalString(payload.tinNumber)?.toUpperCase() || null;
  if (payload.paymentTerms !== undefined) payload.paymentTerms = optionalString(payload.paymentTerms);
  if (payload.currency !== undefined) payload.currency = compactString(payload.currency || 'INR').toUpperCase();
  if (payload.bankName !== undefined) payload.bankName = optionalString(payload.bankName)?.toUpperCase() || null;
  if (payload.accountNumber !== undefined) payload.accountNumber = optionalString(payload.accountNumber);
  if (payload.ifscCode !== undefined) payload.ifscCode = optionalString(payload.ifscCode)?.toUpperCase() || null;
  if (payload.branch !== undefined) payload.branch = optionalString(payload.branch)?.toUpperCase() || null;
  if (payload.transporterName !== undefined) payload.transporterName = optionalString(payload.transporterName)?.toUpperCase() || null;
  if (payload.purchaseExecutive !== undefined) payload.purchaseExecutive = optionalString(payload.purchaseExecutive)?.toUpperCase() || null;

  if (!partial) {
    payload.contactPerson = payload.contactPerson || '';
    payload.email = payload.email || '';
    payload.address = payload.address || '';
    payload.currency = payload.currency || 'INR';
    payload.isActive = payload.isActive === undefined ? true : Boolean(payload.isActive);
  } else if (payload.isActive !== undefined) {
    payload.isActive = Boolean(payload.isActive);
  }

  if (payload.creditDays !== undefined) payload.creditDays = numberOrDefault(payload.creditDays, 0);
  if (payload.creditLimit !== undefined) payload.creditLimit = numberOrDefault(payload.creditLimit, 0);
  if (payload.openingBalance !== undefined) payload.openingBalance = numberOrDefault(payload.openingBalance, 0);
  if (payload.tinDate !== undefined) payload.tinDate = dateOrNull(payload.tinDate);
  if (payload.cstDate !== undefined) payload.cstDate = dateOrNull(payload.cstDate);

  return payload;
};

router.get('/', async (req,res) => {
  try {
    const modelMap = {units:'unitOfMeasurement',gst:'gSTRate',terms:'termsAndConditions',vendors:'vendor',stores:'store'};
    const d = await prisma[modelMap['vendors']].findMany({orderBy:{createdAt:'desc'}});
    res.json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});

router.post('/', async (req,res) => {
  try {
    const modelMap = {units:'unitOfMeasurement',gst:'gSTRate',terms:'termsAndConditions',vendors:'vendor',stores:'store'};
    const payload = buildVendorPayload(req.body);
    
    // Auto-generate Vendor Code if missing
    if (!payload.vendorCode) {
       const count = await prisma.vendor.count();
       payload.vendorCode = `VND-${String(count + 1000).padStart(4, '0')}`;
    }

    const d = await prisma[modelMap['vendors']].create({data:payload});
    res.status(201).json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});

router.put('/:id', async (req,res) => {
  try {
    const modelMap = {units:'unitOfMeasurement',gst:'gSTRate',terms:'termsAndConditions',vendors:'vendor',stores:'store'};
    const d = await prisma[modelMap['vendors']].update({where:{id:req.params.id},data:buildVendorPayload(req.body, { partial: true })});
    res.json({success:true,data:d});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});

router.delete('/:id', adminOnly, async (req,res) => {
  try {
    const modelMap = {units:'unitOfMeasurement',gst:'gSTRate',terms:'termsAndConditions',vendors:'vendor',stores:'store'};
    await prisma[modelMap['vendors']].delete({where:{id:req.params.id}});
    res.json({success:true,message:'Deleted'});
  } catch(e){ res.status(500).json({success:false,message:e.message}); }
});

module.exports = router;
