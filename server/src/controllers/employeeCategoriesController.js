const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const cleanCategoryName = (value) => String(value || '').trim().replace(/\s+/g, ' ');
const categoryKey = (value) => cleanCategoryName(value).toUpperCase();

const getCategories = async (req, res) => {
  try {
    const categories = await prisma.employeeCategory.findMany({ orderBy: { name: 'asc' } });
    const counts = await prisma.employee.groupBy({
      by: ['employeeCategory'],
      _count: { employeeCategory: true }
    });
    const countMap = counts.reduce((map, item) => {
      const key = categoryKey(item.employeeCategory);
      if (key) map[key] = (map[key] || 0) + item._count.employeeCategory;
      return map;
    }, {});

    const mergedCategories = Array.from(categories.reduce((map, item) => {
      const key = categoryKey(item.name);
      if (!key || map.has(key)) return map;
      map.set(key, { ...item, name: cleanCategoryName(item.name), _count: { employees: countMap[key] || 0 } });
      return map;
    }, new Map()).values());

    res.json({ success: true, data: mergedCategories });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const createCategory = async (req, res) => {
  try {
    const name = cleanCategoryName(req.body.name);
    if (!name) return res.status(400).json({ success: false, message: 'Name is required' });

    const existing = await prisma.employeeCategory.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } }
    });
    if (existing) return res.status(400).json({ success: false, message: 'Category already exists' });

    const category = await prisma.employeeCategory.create({
      data: { name }
    });
    res.status(201).json({ success: true, data: category });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const updateCategory = async (req, res) => {
  try {
    const current = await prisma.employeeCategory.findUnique({ where: { id: req.params.id } });
    if (!current) return res.status(404).json({ success: false, message: 'CATEGORY NOT FOUND' });

    const data = { ...req.body };
    if (Object.prototype.hasOwnProperty.call(data, 'name')) {
      data.name = cleanCategoryName(data.name);
      if (!data.name) return res.status(400).json({ success: false, message: 'Name is required' });

      const existing = await prisma.employeeCategory.findFirst({
        where: {
          name: { equals: data.name, mode: 'insensitive' },
          NOT: { id: req.params.id }
        }
      });
      if (existing) return res.status(400).json({ success: false, message: 'Category already exists' });
    }

    let category;
    await prisma.$transaction(async (tx) => {
      category = await tx.employeeCategory.update({
        where: { id: req.params.id },
        data
      });

      if (data.name && current.name !== data.name) {
        await tx.employee.updateMany({
          where: { employeeCategory: { equals: current.name, mode: 'insensitive' } },
          data: { employeeCategory: data.name }
        });
      }
    });

    res.json({ success: true, data: category });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const target = await prisma.employeeCategory.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ success: false, message: 'CATEGORY NOT FOUND' });

    const employeeCount = await prisma.employee.count({
      where: { employeeCategory: { equals: target.name, mode: 'insensitive' } }
    });
    if (employeeCount > 0) {
      return res.status(400).json({
        success: false,
        message: `AAP DELETE NAHI KAR SAKTE, YE CATEGORY ALREADY ${employeeCount} EMPLOYEE RECORD(S) ME USE HO RAHA HAI.`
      });
    }

    await prisma.employeeCategory.delete({ where: { id } });
    res.json({ success: true, message: 'CATEGORY DELETED SUCCESSFULLY' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message.toUpperCase() });
  }
};

const importCategories = async (req, res) => {
  try {
    const list = req.body;
    if (!Array.isArray(list)) return res.status(400).json({ success: false, message: 'Expected an array' });

    let count = 0;
    const seen = new Set();
    for (const item of list) {
      const name = cleanCategoryName(item.name || item.employeeCategory || item.category || item.classification);
      if (!name) continue;
      const key = categoryKey(name);
      if (seen.has(key)) continue;
      seen.add(key);

      const exists = await prisma.employeeCategory.findFirst({
        where: { name: { equals: name, mode: 'insensitive' } }
      });
      if (exists) continue;
      await prisma.employeeCategory.create({ data: { name } });
      count++;
    }

    res.json({ success: true, message: `IMPORTED ${count} CATEGORIES`, data: { created: count } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message.toUpperCase() });
  }
};

module.exports = { getCategories, createCategory, updateCategory, deleteCategory, importCategories };
