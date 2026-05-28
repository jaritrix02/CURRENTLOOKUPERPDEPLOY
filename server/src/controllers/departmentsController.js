const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const getDepartments = async (req, res) => {
  try {
    const departments = await prisma.department.findMany({ orderBy: { name: 'asc' } });
    const counts = await prisma.employee.groupBy({
      by: ['department'],
      _count: { department: true }
    });
    const countMap = counts.reduce((map, item) => {
      map[item.department] = item._count.department;
      return map;
    }, {});
    res.json({ success: true, data: departments.map(dep => ({ ...dep, _count: { employees: countMap[dep.name] || 0 } })) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const createDepartment = async (req, res) => {
  try {
    const { name, location } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Name is required' });

    const existing = await prisma.department.findUnique({ where: { name } });
    if (existing) return res.status(400).json({ success: false, message: 'Department already exists' });

    const department = await prisma.department.create({
      data: { name, location }
    });
    res.status(201).json({ success: true, data: department });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const updateDepartment = async (req, res) => {
  try {
    const department = await prisma.department.update({
      where: { id: req.params.id },
      data: req.body
    });
    res.json({ success: true, data: department });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const deleteDepartment = async (req, res) => {
  try {
    const target = await prisma.department.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ success: false, message: 'DEPARTMENT NOT FOUND' });

    const employeeCount = await prisma.employee.count({
      where: { department: { equals: target.name, mode: 'insensitive' } }
    });
    if (employeeCount > 0) {
      return res.status(400).json({
        success: false,
        message: `AAP DELETE NAHI KAR SAKTE, YE DEPARTMENT ALREADY ${employeeCount} EMPLOYEE RECORD(S) ME USE HO RAHA HAI.`
      });
    }

    await prisma.department.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'DEPARTMENT DELETED' });
  } catch (err) {
    if (err.code === 'P2003') return res.status(400).json({ success: false, message: 'CANNOT DELETE: THIS DEPARTMENT IS LINKED TO EXISTING EMPLOYEES' });
    res.status(500).json({ success: false, message: err.message.toUpperCase() });
  }
};

const importDepartments = async (req, res) => {
  try {
    const list = req.body;
    let created = 0;
    let updated = 0;
    for (const d of list) {
        if (!d.name) continue;
        const exists = await prisma.department.findUnique({ where: { name: d.name } });
        if (exists) {
          if (d.location) {
            await prisma.department.update({ where: { name: d.name }, data: { location: d.location } });
            updated++;
          }
          continue;
        }
        await prisma.department.create({ data: { name: d.name, location: d.location } });
        created++;
    }
    res.json({ success: true, message: `IMPORTED ${created} DEPARTMENTS, UPDATED ${updated} LOCATIONS`, data: { created, updated } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message.toUpperCase() });
  }
};

module.exports = { getDepartments, createDepartment, updateDepartment, deleteDepartment, importDepartments };
