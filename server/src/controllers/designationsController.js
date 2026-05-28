const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const getDesignations = async (req, res) => {
  try {
    const designations = await prisma.designation.findMany({ orderBy: { name: 'asc' } });
    const counts = await prisma.employee.groupBy({
      by: ['designation'],
      _count: { designation: true }
    });
    const countMap = counts.reduce((map, item) => {
      map[item.designation] = item._count.designation;
      return map;
    }, {});
    res.json({ success: true, data: designations.map(item => ({ ...item, _count: { employees: countMap[item.name] || 0 } })) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const createDesignation = async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Name is required' });

    const existing = await prisma.designation.findUnique({ where: { name } });
    if (existing) return res.status(400).json({ success: false, message: 'Designation already exists' });

    const designation = await prisma.designation.create({
      data: { name }
    });
    res.status(201).json({ success: true, data: designation });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const updateDesignation = async (req, res) => {
  try {
    const designation = await prisma.designation.update({
      where: { id: req.params.id },
      data: req.body
    });
    res.json({ success: true, data: designation });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const deleteDesignation = async (req, res) => {
  try {
    const { id } = req.params;
    const target = await prisma.designation.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ success: false, message: 'DESIGNATION NOT FOUND' });

    const employeeCount = await prisma.employee.count({
      where: { designation: { equals: target.name, mode: 'insensitive' } }
    });
    if (employeeCount > 0) {
      return res.status(400).json({
        success: false,
        message: `AAP DELETE NAHI KAR SAKTE, YE DESIGNATION ALREADY ${employeeCount} EMPLOYEE RECORD(S) ME USE HO RAHA HAI.`
      });
    }

    await prisma.designation.delete({ where: { id } });
    res.json({ success: true, message: 'DESIGNATION DELETED SUCCESSFULLY' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message.toUpperCase() });
  }
};

const importDesignations = async (req, res) => {
  try {
    const list = req.body;
    if (!Array.isArray(list)) return res.status(400).json({ success: false, message: 'Expected an array' });

    let count = 0;
    for (const item of list) {
      const name = String(item.name || item.designation || item.title || '').trim();
      if (!name) continue;
      const exists = await prisma.designation.findUnique({ where: { name } });
      if (exists) continue;
      await prisma.designation.create({ data: { name } });
      count++;
    }

    res.json({ success: true, message: `IMPORTED ${count} DESIGNATIONS`, data: { created: count } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message.toUpperCase() });
  }
};

module.exports = { getDesignations, createDesignation, updateDesignation, deleteDesignation, importDesignations };
