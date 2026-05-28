const { prisma } = require('../db');
const employeeService = require('../services/employeeService');
const { scopedEmployeeWhere, assertCanAccessEmployee } = require('../utils/accessScope');
const path = require('path');
const fs = require('fs');

// Employee code is now manual per user request. 
// We can keep generateEmpCode as fallback if needed, but the requirement is "HR khud se employee code dega" and "dublicate nahi".


// GET /api/employees
const getEmployees = async (req, res) => {
  try {
    const isMinimal = req.query.minimal === 'true';
    const isList = req.query.list === 'true';
    const listSelect = {
      id: true,
      employeeCode: true,
      userId: true,
      name: true,
      fatherName: true,
      department: true,
      designation: true,
      employeeCategory: true,
      employeeType: true,
      salary: true,
      phone: true,
      email: true,
      uanNumber: true,
      esiNumber: true,
      memberId: true,
      biometricId: true,
      dateOfBirth: true,
      joiningDate: true,
      resignationDate: true,
      aadharNumber: true,
      panNumber: true,
      alternativeNumber: true,
      accountNo: true,
      bankName: true,
      ifscCode: true,
      paymode: true,
      isActive: true,
      createdAt: true,
      updatedAt: true
    };
    const where = scopedEmployeeWhere(req.user);
    const employees = await prisma.employee.findMany({
      where,
      select: isMinimal ? {
        id: true,
        name: true,
        employeeCode: true,
        department: true,
        isActive: true,
      } : isList ? listSelect : undefined,
      include: isMinimal || isList ? undefined : { user: { select: { email: true, role: true } } },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, data: employees });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/employees/:id
const getEmployeeById = async (req, res) => {
  try {
    await assertCanAccessEmployee(prisma, req.user, req.params.id);
    const employee = await prisma.employee.findUnique({
      where: { id: req.params.id },
      include: { user: { select: { email: true, role: true } } }
    });
    if (!employee) return res.status(404).json({ success: false, message: 'Employee not found' });
    res.json({ success: true, data: employee });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const duplicateEmployeeIdentifiers = [
  { field: 'uanNumber', label: 'PF / UAN Number' },
  { field: 'esiNumber', label: 'ESI Number' },
  { field: 'memberId', label: 'Member ID' },
  { field: 'biometricId', label: 'Biometric ID' }
];

const normalizeEmployeeIdentifier = (value) => String(value || '').replace(/[-\s]/g, '').toUpperCase();

const findDuplicateEmployeeIdentifier = async (client, employee, excludeId = null) => {
  for (const item of duplicateEmployeeIdentifiers) {
    const value = normalizeEmployeeIdentifier(employee[item.field]);
    if (!value) continue;

    const candidates = await client.employee.findMany({
      where: {
        [item.field]: { not: null },
        ...(excludeId ? { NOT: { id: excludeId } } : {})
      },
      select: { id: true, name: true, employeeCode: true, [item.field]: true }
    });
    const existing = candidates.find(candidate => normalizeEmployeeIdentifier(candidate[item.field]) === value);

    if (existing) {
      return `${item.label} already exists for ${existing.name || existing.employeeCode}`;
    }
  }
  return '';
};

// POST /api/employees
const createEmployee = async (req, res) => {
  try {
    const cleaned = employeeService.cleanEmployeeData(req.body);
    if (!cleaned.employeeCode) return res.status(400).json({ success: false, message: 'Employee Code is required' });
    cleaned.isActive = true;
    cleaned.resignationDate = null;

    const existing = await prisma.employee.findUnique({ where: { employeeCode: cleaned.employeeCode } });
    if (existing) return res.status(400).json({ success: false, message: 'Employee Code already exists' });

    const validationErrors = employeeService.validateEmployeeData(cleaned);
    if (validationErrors.length) {
      return res.status(400).json({ success: false, message: validationErrors.join(' ') });
    }

    const duplicateIdentifier = await findDuplicateEmployeeIdentifier(prisma, cleaned);
    if (duplicateIdentifier) {
      return res.status(400).json({ success: false, message: duplicateIdentifier });
    }

    const employee = await prisma.employee.create({
      data: cleaned
    });
    req.app.get('io')?.emit('employee:updated', { id: employee.id, action: 'created' });
    res.status(201).json({ success: true, data: employee });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/employees/bulk
const importEmployees = async (req, res) => {
  try {
    const employees = req.body;
    if (!Array.isArray(employees)) return res.status(400).json({ success: false, message: 'INVALID DATA FORMAT' });

    let created = 0;
    let updated = 0;

    const textOrDefault = (value, fallback) => {
      const clean = String(value || '').trim();
      return clean || fallback;
    };

    const getImportValue = (source, keys) => {
      const normalized = Object.entries(source || {}).reduce((map, [key, value]) => {
        map[String(key).toLowerCase().replace(/[^a-z0-9]/g, '')] = value;
        return map;
      }, {});
      for (const key of keys) {
        const value = normalized[String(key).toLowerCase().replace(/[^a-z0-9]/g, '')];
        if (value !== undefined && String(value).trim() !== '') return String(value).trim();
      }
      return '';
    };

    // ATOMIC TRANSACTION: All or Nothing
    await prisma.$transaction(async (tx) => {
      for (const [index, emp] of employees.entries()) {
        const rowNumber = emp.__rowNumber || index + 2;
        const cleaned = employeeService.cleanEmployeeData(emp);
        cleaned.isActive = true;
        cleaned.resignationDate = null;
        cleaned.employeeCode = textOrDefault(cleaned.employeeCode, '');
        cleaned.name = textOrDefault(cleaned.name, '');
        if (!cleaned.employeeCode || !cleaned.name) throw new Error(`ROW ${rowNumber}: EMPLOYEE CODE AND NAME ARE REQUIRED.`);

        const existing = await tx.employee.findUnique({ where: { employeeCode: cleaned.employeeCode } });
        if (existing) {
          throw new Error(`ROW ${rowNumber}: EMPLOYEE CODE ALREADY EXISTS: ${cleaned.employeeCode} IS ALREADY ASSIGNED TO ${existing.name}. PLEASE CORRECT THE IMPORT FILE.`);
        }

        cleaned.department = textOrDefault(cleaned.department, 'General');
        cleaned.designation = textOrDefault(cleaned.designation, 'Staff');
        cleaned.employeeCategory = textOrDefault(cleaned.employeeCategory, 'Staff');
        cleaned.employeeType = textOrDefault(cleaned.employeeType, 'Full-Time');
        cleaned.paymode = textOrDefault(cleaned.paymode, 'Bank Transfer');
        cleaned.phone = textOrDefault(cleaned.phone, '');
        cleaned.email = textOrDefault(cleaned.email, '');
        cleaned.salary = Number(cleaned.salary) || 0;
        if (!cleaned.joiningDate) cleaned.joiningDate = new Date().toISOString();

        const validationErrors = employeeService.validateEmployeeData(cleaned);
        if (validationErrors.length) {
          throw new Error(`ROW ${rowNumber}: ${validationErrors.join(' ')}`);
        }

        const departmentLocation = getImportValue(emp, ['departmentLocation', 'department location', 'location']);
        await tx.department.upsert({
          where: { name: cleaned.department },
          update: departmentLocation ? { location: departmentLocation } : {},
          create: { name: cleaned.department, location: departmentLocation || null }
        });
        await tx.designation.upsert({
          where: { name: cleaned.designation },
          update: {},
          create: { name: cleaned.designation }
        });
        await tx.employeeCategory.upsert({
          where: { name: cleaned.employeeCategory },
          update: {},
          create: { name: cleaned.employeeCategory }
        });

        if (cleaned.aadharNumber) {
            const dupAadhar = await tx.employee.findFirst({ where: { aadharNumber: cleaned.aadharNumber, NOT: { employeeCode: cleaned.employeeCode } } });
            if (dupAadhar) throw new Error(`ROW ${rowNumber}: DUPLICATE AADHAR: ${cleaned.aadharNumber} ALREADY ASSIGNED TO ${dupAadhar.name}.`);
        }

        if (cleaned.panNumber) {
            const dupPAN = await tx.employee.findFirst({ where: { panNumber: cleaned.panNumber, NOT: { employeeCode: cleaned.employeeCode } } });
            if (dupPAN) throw new Error(`ROW ${rowNumber}: DUPLICATE PAN: ${cleaned.panNumber} ALREADY ASSIGNED TO ${dupPAN.name}.`);
        }

        const duplicateIdentifier = await findDuplicateEmployeeIdentifier(tx, cleaned);
        if (duplicateIdentifier) {
          throw new Error(`ROW ${rowNumber}: ${duplicateIdentifier}.`);
        }

        await tx.employee.create({ data: cleaned });
        created++;
      }
    });

    req.app.get('io')?.emit('employee:updated', { bulk: true, created });
    res.json({ success: true, message: `IMPORT COMPLETE: ${created} CREATED`, data: { created } });
  } catch (err) {
    // Transaction will automatically rollback on error
    res.status(500).json({ success: false, message: 'IMPORT FAILED: ' + err.message.toUpperCase() });
  }
};

// PUT /api/employees/:id
const updateEmployee = async (req, res) => {
  try {
    await assertCanAccessEmployee(prisma, req.user, req.params.id);
    const cleaned = employeeService.cleanEmployeeData(req.body);
    const existing = await prisma.employee.findUnique({
      where: { id: req.params.id },
      select: { id: true, employeeCode: true }
    });
    if (!existing) return res.status(404).json({ success: false, message: 'Employee not found' });

    if (
      cleaned.employeeCode !== undefined &&
      String(cleaned.employeeCode || '').trim().toUpperCase() !== String(existing.employeeCode || '').trim().toUpperCase()
    ) {
      return res.status(400).json({ success: false, message: 'Employee Code cannot be changed after the employee record is saved' });
    }
    delete cleaned.employeeCode;
    delete cleaned.isActive;
    delete cleaned.resignationDate;

    const validationErrors = employeeService.validateEmployeeData(cleaned);
    if (validationErrors.length) {
      return res.status(400).json({ success: false, message: validationErrors.join(' ') });
    }

    const duplicateIdentifier = await findDuplicateEmployeeIdentifier(prisma, cleaned, req.params.id);
    if (duplicateIdentifier) {
      return res.status(400).json({ success: false, message: duplicateIdentifier });
    }

    const employee = await prisma.employee.update({
      where: { id: req.params.id },
      data: cleaned
    });
    req.app.get('io')?.emit('employee:updated', { id: employee.id, action: 'updated' });
    res.json({ success: true, data: employee });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const deleteEmployeeRecords = async (tx, ids) => {
  const uniqueIds = [...new Set((Array.isArray(ids) ? ids : [ids]).filter(Boolean))];
  if (!uniqueIds.length) return { deleted: 0 };

  const employees = await tx.employee.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true }
  });
  const employeeIds = employees.map(employee => employee.id);
  if (!employeeIds.length) return { deleted: 0 };

  const [reviews, indents] = await Promise.all([
    tx.performanceReview.findMany({ where: { employeeId: { in: employeeIds } }, select: { id: true } }),
    tx.indent.findMany({ where: { requestedById: { in: employeeIds } }, select: { id: true } })
  ]);
  const reviewIds = reviews.map(review => review.id);
  const indentIds = indents.map(indent => indent.id);

  const issueWhere = [{ issuedById: { in: employeeIds } }];
  if (indentIds.length) issueWhere.push({ indentId: { in: indentIds } });
  const materialIssues = await tx.materialIssue.findMany({
    where: { OR: issueWhere },
    select: { id: true }
  });
  const materialIssueIds = materialIssues.map(issue => issue.id);

  if (materialIssueIds.length) {
    await tx.materialIssueItem.deleteMany({ where: { materialIssueId: { in: materialIssueIds } } });
    await tx.materialIssue.deleteMany({ where: { id: { in: materialIssueIds } } });
  }

  if (indentIds.length) {
    await tx.purchaseOrder.updateMany({ where: { indentId: { in: indentIds } }, data: { indentId: null } });
    await tx.indentItem.deleteMany({ where: { indentId: { in: indentIds } } });
    await tx.indent.deleteMany({ where: { id: { in: indentIds } } });
  }

  await tx.attendance.deleteMany({ where: { employeeId: { in: employeeIds } } });
  await tx.salarySlip.deleteMany({ where: { employeeId: { in: employeeIds } } });
  await tx.employeeAdvance.deleteMany({ where: { employeeId: { in: employeeIds } } });
  await tx.employeeGatePass.deleteMany({ where: { employeeId: { in: employeeIds } } });
  await tx.leaveRequest.deleteMany({ where: { employeeId: { in: employeeIds } } });
  await tx.leaveBalance.deleteMany({ where: { employeeId: { in: employeeIds } } });
  await tx.performanceReview.updateMany({ where: { reviewerId: { in: employeeIds } }, data: { reviewerId: null } });
  if (reviewIds.length) {
    await tx.goal.updateMany({ where: { performanceReviewId: { in: reviewIds } }, data: { performanceReviewId: null } });
  }
  await tx.goal.deleteMany({ where: { employeeId: { in: employeeIds } } });
  await tx.performanceReview.deleteMany({ where: { employeeId: { in: employeeIds } } });
  await tx.employeeDocument.deleteMany({ where: { employeeId: { in: employeeIds } } });

  const result = await tx.employee.deleteMany({ where: { id: { in: employeeIds } } });
  return { deleted: result.count };
};

// DELETE /api/employees/:id
const deleteEmployee = async (req, res) => {
  try {
    const id = req.params.id;
    await assertCanAccessEmployee(prisma, req.user, id);
    const result = await prisma.$transaction(tx => deleteEmployeeRecords(tx, [id]));
    if (!result.deleted) return res.status(404).json({ success: false, message: 'EMPLOYEE NOT FOUND' });
    req.app.get('io')?.emit('employee:updated', { id, action: 'deleted' });
    res.json({ success: true, message: 'EMPLOYEE RECORD PERMANENTLY REMOVED' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message.toUpperCase() });
  }
};

// POST /api/employees/delete-selected
const deleteEmployees = async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if (!ids.length) return res.status(400).json({ success: false, message: 'PLEASE SELECT EMPLOYEES TO DELETE' });
    for (const id of ids) {
      await assertCanAccessEmployee(prisma, req.user, id);
    }

    const result = await prisma.$transaction(tx => deleteEmployeeRecords(tx, ids));
    req.app.get('io')?.emit('employee:updated', { ids, action: 'bulk-deleted' });
    res.json({ success: true, message: `${result.deleted} EMPLOYEE RECORDS DELETED`, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message.toUpperCase() });
  }
};

const wipeAllData = async (req, res) => {
  try {
    // Correct Order to handle Foreign Keys
    await prisma.salarySlip.deleteMany();
    await prisma.attendance.deleteMany();
    await prisma.employeeAdvance.deleteMany();
    await prisma.employeeGatePass.deleteMany();
    await prisma.indentItem.deleteMany();
    await prisma.indent.deleteMany();
    await prisma.employee.deleteMany();
    await prisma.department.deleteMany();

    res.json({ success: true, message: 'SYSTEM RESET SUCCESSFUL: ALL EMPLOYEE DATA HAS BEEN DELETED.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message.toUpperCase() });
  }
};

const getEmployeeDocuments = async (req, res) => {
  try {
    await assertCanAccessEmployee(prisma, req.user, req.params.id);
    const docs = await prisma.employeeDocument.findMany({
      where: { employeeId: req.params.id },
      orderBy: { uploadedAt: 'desc' }
    });
    res.json({ success: true, data: docs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Validations are now in employeeService


const uploadDocument = async (req, res) => {
  try {
    const { employeeId, documentCategory, customCategory } = req.body;
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
    await assertCanAccessEmployee(prisma, req.user, employeeId);

    // Validate file size (5MB limit)
    if (req.file.size > 5 * 1024 * 1024) {
      return res.status(400).json({ success: false, message: 'File size must be less than 5MB.' });
    }

    // Validate file type
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(req.file.mimetype)) {
      return res.status(400).json({ success: false, message: 'Only PDF, JPG, and PNG files are allowed.' });
    }

    // Get employee to validate fields
    const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
    if (!employee) return res.status(404).json({ success: false, message: 'Employee not found' });

    const validationErrors = employeeService.validateEmployeeData(employee);

    if (validationErrors.length) {
      return res.status(400).json({
        success: false,
        message: 'Document upload blocked due to validation errors.',
        errors: validationErrors
      });
    }

    const fileUrl = `/uploads/${req.file.filename}`;

    const doc = await prisma.employeeDocument.create({
      data: {
        employeeId,
        documentCategory,
        customCategory: customCategory || null,
        fileName: req.file.originalname,
        fileUrl,
        fileSize: req.file.size,
        fileType: req.file.mimetype,
        uploadedBy: req.user?.id
      }
    });

    const customLabel = String(customCategory || '').toLowerCase();
    const identityFileUpdate = {};
    if (customLabel.includes('aadhar') || customLabel.includes('aadhaar')) identityFileUpdate.aadharFile = fileUrl;
    if (customLabel.includes('pan')) identityFileUpdate.panFile = fileUrl;
    if (Object.keys(identityFileUpdate).length) {
      await prisma.employee.update({ where: { id: employeeId }, data: identityFileUpdate });
    }

    res.status(201).json({ success: true, data: doc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const deleteDocument = async (req, res) => {
  try {
    const doc = await prisma.employeeDocument.findUnique({ where: { id: req.params.id } });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });
    await assertCanAccessEmployee(prisma, req.user, doc.employeeId);

    // Delete file
    const filePath = path.join(__dirname, '../../', doc.fileUrl);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await prisma.employeeDocument.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Document deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const toggleStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive, activationReason } = req.body;

    const employee = await prisma.employee.findUnique({ where: { id } });
    if (!employee) return res.status(404).json({ success: false, message: 'Employee not found' });
    await assertCanAccessEmployee(prisma, req.user, id);
    req.auditBeforeSnapshot = employee;
    req.auditRecordId = employee.id;
    req.auditRecordLabel = `${employee.employeeCode} - ${employee.name}`;

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'Employee status is required' });
    }

    let approvedExitRecord = null;
    const dataPath = path.join(__dirname, '../../data/demo-records.json');
    if (fs.existsSync(dataPath)) {
      const store = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
      approvedExitRecord = (store.exits || []).find(ex => (
        ex.employeeId === id &&
        String(ex.status || '').toUpperCase() === 'APPROVED'
      ));
    }

    if (isActive === true) {
      const cleanReason = String(activationReason || '').trim();
      if (!cleanReason) {
        return res.status(400).json({ success: false, message: 'REASON FOR ACTIVATION IS MANDATORY.' });
      }

      if (employee.isActive) {
        return res.status(400).json({ success: false, message: 'EMPLOYEE IS ALREADY ACTIVE.' });
      }

      if (!employee.resignationDate && !approvedExitRecord) {
        return res.status(400).json({
          success: false,
          message: 'RE-ACTIVATION IS ALLOWED ONLY AFTER AN APPROVED EXIT / RESIGNATION PROTOCOL.'
        });
      }

      req.body.reason = cleanReason;
    }

    const updated = await prisma.employee.update({
      where: { id },
      data: { 
        isActive,
        resignationDate: isActive ? null : employee.resignationDate
      }
    });

    req.auditAfterSnapshot = {
      ...updated,
      reactivationReason: isActive ? String(activationReason || '').trim() : null,
      reactivationExitRecordId: isActive ? approvedExitRecord?.id || null : null
    };
    req.app.get('io')?.emit('employee:updated', { id, action: 'status-toggled' });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { 
  getEmployees, getEmployeeById, createEmployee, updateEmployee, deleteEmployee, deleteEmployees,
  importEmployees, wipeAllData, getEmployeeDocuments, uploadDocument, deleteDocument,
  toggleStatus
};
