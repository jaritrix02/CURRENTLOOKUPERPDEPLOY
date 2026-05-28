const { PrismaClient } = require('@prisma/client');
const { generateMonthlyPayrollArchive } = require('../services/payrollService');
const prisma = new PrismaClient();

const roundMoney = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

const getMonthContext = (month, year) => {
    const now = new Date();
    const selectedMonth = Number(month) || now.getMonth() + 1;
    const selectedYear = Number(year) || now.getFullYear();
    const startDate = new Date(selectedYear, selectedMonth - 1, 1);
    const endDate = new Date(selectedYear, selectedMonth, 0);

    return {
        month: selectedMonth,
        year: selectedYear,
        startDate,
        endDate,
        daysInMonth: endDate.getDate()
    };
};

const splitSalaryStructure = (monthlySalary) => {
    const gross = roundMoney(monthlySalary);
    if (!gross) {
        return {
            basic: 0, hra: 0, conveyance: 0, ot: 0, other: 0, spl: 0,
            incentive: 0, proInc: 0, tea: 0, teaC: 0, advAgIncen: 0
        };
    }

    const basic = roundMoney(gross * 0.5357);
    const hra = roundMoney(gross * 0.2);
    const conveyance = roundMoney(Math.min(2000, gross * 0.1333));
    const balance = Math.max(0, gross - basic - hra - conveyance);
    const other = roundMoney(balance / 2);
    const spl = roundMoney(balance - other);

    return {
        basic, hra, conveyance, ot: 0, other, spl,
        incentive: 0, proInc: 0, tea: 0, teaC: 0, advAgIncen: 0
    };
};

const calculateSalaryBasedOvertime = ({ monthlySalary, daysInMonth, overtimeHours, workHoursPerDay = 8 }) => {
    const grossSalary = roundMoney(monthlySalary);
    const days = Number(daysInMonth || 0);
    const hours = roundMoney(overtimeHours);
    const hoursPerDay = Number(workHoursPerDay || 8);

    if (!grossSalary || !days || !hours || !hoursPerDay) {
        return {
            baseSalary: grossSalary,
            rate: 0,
            amount: 0,
            hours,
            workHoursPerDay: hoursPerDay || 8
        };
    }

    const rate = roundMoney(grossSalary / days / hoursPerDay);
    return {
        baseSalary: grossSalary,
        rate,
        amount: roundMoney(rate * hours),
        hours,
        workHoursPerDay: hoursPerDay
    };
};

const summarizeAttendance = (attendance) => {
    const summary = {
        present: 0,
        weekOff: 0,
        holiday: 0,
        totAbs: 0,
        leave: 0,
        halfDay: 0,
        totalHours: 0,
        oThrs: 0,
        recordsFound: attendance.length
    };

    attendance.forEach((record) => {
        const status = String(record.status || '').toUpperCase();
        const hoursWorked = Number(record.hoursWorked || 0);
        summary.totalHours += hoursWorked;
        summary.oThrs += Math.max(0, hoursWorked - 8);

        if (status === 'PRESENT' || status === 'LATE') summary.present += 1;
        else if (status === 'HALF_DAY') summary.halfDay += 1;
        else if (status === 'WEEKOFF') summary.weekOff += 1;
        else if (status === 'HOLIDAY') summary.holiday += 1;
        else if (status === 'LEAVE') summary.leave += 1;
        else if (status === 'ABSENT') summary.totAbs += 1;
    });

    summary.totalHours = roundMoney(summary.totalHours);
    summary.oThrs = roundMoney(summary.oThrs);
    summary.payDays = roundMoney(summary.present + (summary.halfDay * 0.5) + summary.weekOff + summary.holiday + summary.leave);
    summary.workedDays = roundMoney(summary.present + (summary.halfDay * 0.5));
    return summary;
};

const buildComputedSalarySlip = async (client, employeeId, month, year, options = {}) => {
    const ctx = getMonthContext(month, year);
    if (!employeeId) {
        const error = new Error('Employee is required for payroll computation');
        error.statusCode = 400;
        throw error;
    }

    const employee = await client.employee.findUnique({ where: { id: employeeId } });
    if (!employee) {
        const error = new Error('Employee not found');
        error.statusCode = 404;
        throw error;
    }
    if (!employee.isActive) {
        const error = new Error(`${employee.employeeCode || ''} - ${employee.name || 'Employee'} is inactive after exit. Payroll can be generated only for active employees.`);
        error.statusCode = 400;
        throw error;
    }

    const [attendance, approvedAdvances] = await Promise.all([
        client.attendance.findMany({
            where: {
                employeeId,
                date: { gte: ctx.startDate, lte: ctx.endDate }
            },
            orderBy: { date: 'asc' }
        }),
        client.employeeAdvance.findMany({
            where: {
                employeeId,
                status: 'APPROVED',
                date: { gte: ctx.startDate, lte: ctx.endDate }
            },
            orderBy: { date: 'asc' }
        })
    ]);

    const salaryStructure = splitSalaryStructure(employee.salary);
    const attendanceSummary = summarizeAttendance(attendance);
    const overtime = calculateSalaryBasedOvertime({
        monthlySalary: employee.salary,
        daysInMonth: ctx.daysInMonth,
        overtimeHours: attendanceSummary.oThrs
    });
    const cappedPayDays = Math.min(attendanceSummary.payDays, ctx.daysInMonth);
    const payableRatio = ctx.daysInMonth ? cappedPayDays / ctx.daysInMonth : 0;

    const earnings = Object.entries(salaryStructure).reduce((acc, [key, value]) => {
        acc[key] = roundMoney(value * payableRatio);
        acc[`${key}Arrear`] = 0;
        return acc;
    }, {});

    earnings.ot = overtime.amount;

    const baseEarnedWithoutOt = Object.entries(earnings).reduce((sum, [key, value]) => {
        if (key.endsWith('Arrear') || key === 'ot') return sum;
        return sum + Number(value || 0);
    }, 0);
    const totalEarnings = roundMoney(Object.values(earnings).reduce((sum, value) => sum + Number(value || 0), 0));
    const totalAdvance = roundMoney(approvedAdvances.reduce((sum, advance) => sum + Number(advance.approvedAmount ?? advance.amount ?? 0), 0));
    const pfBase = Math.min(Number(earnings.basic || 0), 15000);
    const esiApplies = Number(employee.salary || 0) <= 21000;

    const deductions = {
        tds: 0,
        pf: roundMoney(pfBase * 0.12),
        esi: esiApplies ? roundMoney(baseEarnedWithoutOt * 0.0075) : 0,
        loan: 0,
        advanced: 0,
        advance: totalAdvance,
        pfAdditional: 0,
        tdsExtra: 0
    };

    const totalDeductions = roundMoney(Object.values(deductions).reduce((sum, value) => sum + Number(value || 0), 0));

    return {
        employeeId: employee.id,
        employeeName: employee.name,
        employeeCode: employee.employeeCode,
        department: employee.department,
        designation: employee.designation,
        employeeType: employee.employeeType,
        employeeCategory: employee.employeeCategory,
        month: ctx.month,
        year: ctx.year,
        periodStart: `${ctx.year}-${String(ctx.month).padStart(2, '0')}-01`,
        salaryMonthDays: ctx.daysInMonth,
        bankName: employee.bankName || '',
        accountNo: employee.accountNo || '',
        ifscCode: employee.ifscCode || '',
        panNumber: employee.panNumber || '',
        aadharNumber: employee.aadharNumber || '',
        uanNumber: employee.uanNumber || '',
        esiNumber: employee.esiNumber || '',
        joiningDate: employee.joiningDate,
        fatherName: employee.fatherName || '',
        paymode: employee.paymode || 'Bank Transfer',
        ...Object.entries(salaryStructure).reduce((acc, [key, value]) => {
            acc[`${key}Structure`] = value;
            return acc;
        }, {}),
        ...earnings,
        ...deductions,
        present: attendanceSummary.present,
        weekOff: attendanceSummary.weekOff,
        holiday: attendanceSummary.holiday,
        oThrs: attendanceSummary.oThrs,
        totAbs: attendanceSummary.totAbs,
        leave: attendanceSummary.leave,
        halfDay: attendanceSummary.halfDay,
        workedDays: attendanceSummary.workedDays,
        totalHours: attendanceSummary.totalHours,
        payDays: cappedPayDays,
        attendanceRecords: attendanceSummary.recordsFound,
        otRate: overtime.rate,
        overtimeRate: overtime.rate,
        otBaseSalary: overtime.baseSalary,
        overtimeWorkHoursPerDay: overtime.workHoursPerDay,
        advanceTotal: totalAdvance,
        advanceRecords: approvedAdvances.map((advance) => ({
            id: advance.id,
            amount: advance.approvedAmount ?? advance.amount,
            requestedAmount: advance.amount,
            approvedAmount: advance.approvedAmount ?? advance.amount,
            date: advance.date,
            purpose: advance.purpose,
            referenceNo: advance.referenceNo
        })),
        totalEarnings,
        totalDeductions,
        netPayable: roundMoney(totalEarnings - totalDeductions),
        calculationRules: {
            source: 'Auto computed from Employee Master, Attendance Registry, and Advance Ledger',
            pf: 'Employee PF = 12% of earned Basic, capped at 15000',
            esi: 'Employee ESI = 0.75% of earned gross when monthly salary is 21000 or below',
            overtime: 'OT amount = monthly salary / salary month days / 8 hours * attendance OT hours',
            advance: 'Approved advances in selected payroll month are deducted automatically'
        }
    };
};

// GET /api/salary
const getSalarySlips = async (req, res) => {
  try {
    const slips = await prisma.salarySlip.findMany({
      include: { employee: true },
      orderBy: { createdAt: 'desc' }
    });
    
    // Parse JSON strings and flatten for frontend
    const formattedSlips = slips.map(slip => {
        const earnings = JSON.parse(slip.earnings || '{}');
        const deductions = JSON.parse(slip.deductions || '{}');
        const attendance = JSON.parse(slip.attendance || '{}');
        const advances = JSON.parse(slip.advances || '{}');
        
        return {
            ...slip,
            ...earnings,
            ...deductions,
            ...attendance,
            ...advances,
            totalEarnings: Object.values(earnings).reduce((a, b) => Number(a) + Number(b), 0),
            totalDeductions: Object.values(deductions).reduce((a, b) => Number(a) + Number(b), 0)
        };
    });

    res.json({ success: true, data: formattedSlips });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

// GET /api/salary/compute?employeeId=...&month=...&year=...
const computeSalarySlip = async (req, res) => {
    try {
        const { employeeId, empId, month, year } = req.query;
        const data = await buildComputedSalarySlip(prisma, employeeId || empId, month, year);
        res.json({ success: true, data });
    } catch (err) {
        res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// GET /api/salary/attendance?empId=...&month=...&year=...
const getEmpAttendanceStats = async (req, res) => {
    try {
        const { empId, month, year } = req.query;
        const now = new Date();
        const selectedMonth = Number(month) || now.getMonth() + 1;
        const selectedYear = Number(year) || now.getFullYear();
        const startDate = new Date(selectedYear, selectedMonth - 1, 1);
        const endDate = new Date(selectedYear, selectedMonth, 0);

        const where = {
            date: { gte: startDate, lte: endDate }
        };

        if (empId) {
            where.employeeId = empId;
        }

        const attendance = await prisma.attendance.findMany({
            where
        });

        const stats = summarizeAttendance(attendance);

        res.json({ success: true, data: stats });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
}

// POST /api/salary
const saveSalarySlip = async (req, res) => {
  try {
    const { employeeId, month, year, modifyReason } = req.body;
    const computed = await buildComputedSalarySlip(prisma, employeeId, month, year);
    const earningKeys = ['basic', 'basicArrear', 'hra', 'hraArrear', 'conveyance', 'conveyanceArrear', 'ot', 'otArrear', 'other', 'otherArrear', 'spl', 'splArrear', 'incentive', 'incentiveArrear', 'proInc', 'proIncArrear', 'tea', 'teaArrear', 'teaC', 'teaCArrear', 'advAgIncen', 'advAgIncenArrear'];
    const deductionKeys = ['tds', 'pf', 'esi', 'loan', 'advanced', 'advance', 'pfAdditional', 'tdsExtra'];
    const attendanceKeys = [
        'present', 'weekOff', 'holiday', 'oThrs', 'totAbs', 'leave', 'halfDay',
        'workedDays', 'totalHours', 'payDays', 'attendanceRecords',
        'otRate', 'overtimeRate', 'otBaseSalary', 'overtimeWorkHoursPerDay'
    ];
    const structureKeys = ['basicStructure', 'hraStructure', 'conveyanceStructure', 'otStructure', 'otherStructure', 'splStructure', 'incentiveStructure', 'proIncStructure', 'teaStructure', 'teaCStructure', 'advAgIncenStructure'];
    const pick = (source, keys) => keys.reduce((acc, key) => ({ ...acc, [key]: source[key] || 0 }), {});
    const earnings = pick(computed, earningKeys);
    const deductions = pick(computed, deductionKeys);
    const attendance = pick(computed, attendanceKeys);
    const advances = {
        advanceTotal: computed.advanceTotal,
        advanceRecords: computed.advanceRecords,
        ...pick(computed, structureKeys)
    };
    const netPayable = computed.netPayable;
    
    const existing = await prisma.salarySlip.findUnique({
        where: { employeeId_month_year: { employeeId, month: Number(computed.month), year: Number(computed.year) } }
    });

    if (existing) {
        // Update
        const history = JSON.parse(existing.modifyHistory || '[]');
        history.push({
            when: new Date(),
            reason: modifyReason || 'Record Updated',
            netPayable: existing.netPayable
        });

        const slip = await prisma.salarySlip.update({
            where: { id: existing.id },
            data: {
                earnings: JSON.stringify(earnings),
                deductions: JSON.stringify(deductions),
                advances: JSON.stringify(advances),
                attendance: JSON.stringify(attendance),
                netPayable: Number(netPayable),
                modifyHistory: JSON.stringify(history)
            }
        });
        return res.json({ success: true, data: slip });
    }

    const slip = await prisma.salarySlip.create({
      data: {
        employeeId,
        month: Number(computed.month),
        year: Number(computed.year),
        earnings: JSON.stringify(earnings),
        deductions: JSON.stringify(deductions),
        advances: JSON.stringify(advances),
        attendance: JSON.stringify(attendance),
        netPayable: Number(netPayable),
        modifyHistory: JSON.stringify([{ when: new Date(), reason: 'Initial Generation' }])
      }
    });
    res.status(201).json({ success: true, data: slip });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const saveBulkSalarySlips = async (req, res) => {
  try {
    const slips = Array.isArray(req.body) ? req.body : req.body?.data;
    if (!Array.isArray(slips) || slips.length === 0) {
      return res.status(400).json({ success: false, message: 'No salary rows provided' });
    }

    const saved = [];
    for (const row of slips) {
      const employee = await prisma.employee.findUnique({
        where: { id: row.employeeId },
        select: { name: true, employeeCode: true, isActive: true }
      });
      if (!employee) return res.status(404).json({ success: false, message: 'Employee not found in salary import' });
      if (!employee.isActive) return res.status(400).json({ success: false, message: `${employee.employeeCode || ''} - ${employee.name || 'Employee'} is inactive after exit. Payroll can be generated only for active employees.` });
      const earnings = row.earnings || {};
      const deductions = row.deductions || {};
      const advances = row.advances || {};
      const attendance = row.attendance || {};
      const totalEarnings = Object.values(earnings).reduce((sum, value) => sum + Number(value || 0), 0);
      const totalDeductions = Object.values(deductions).reduce((sum, value) => sum + Number(value || 0), 0);
      const totalAdvances = Object.values(advances).reduce((sum, value) => sum + Number(value || 0), 0);
      const netPayable = Number(row.netPayable || (totalEarnings - totalDeductions - totalAdvances));

      const slip = await prisma.salarySlip.upsert({
        where: {
          employeeId_month_year: {
            employeeId: row.employeeId,
            month: Number(row.month),
            year: Number(row.year),
          },
        },
        update: {
          earnings: JSON.stringify(earnings),
          deductions: JSON.stringify(deductions),
          advances: JSON.stringify(advances),
          attendance: JSON.stringify(attendance),
          netPayable,
          modifyHistory: JSON.stringify([{ when: new Date(), reason: 'Bulk import/update' }]),
        },
        create: {
          employeeId: row.employeeId,
          month: Number(row.month),
          year: Number(row.year),
          earnings: JSON.stringify(earnings),
          deductions: JSON.stringify(deductions),
          advances: JSON.stringify(advances),
          attendance: JSON.stringify(attendance),
          netPayable,
          modifyHistory: JSON.stringify([{ when: new Date(), reason: 'Bulk import' }]),
        },
      });
      saved.push(slip);
    }

    res.json({ success: true, data: saved });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const deleteSalarySlip = async (req, res) => {
  try {
    await prisma.salarySlip.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Salary slip deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const runMonthlyPayrollArchive = async (req, res) => {
  try {
    const { month, year, overwriteExisting } = { ...req.query, ...req.body };
    const result = await generateMonthlyPayrollArchive(prisma, {
      month,
      year,
      overwriteExisting: overwriteExisting === true || overwriteExisting === 'true',
      modifyReason: `Manual payroll archive run by ${req.user?.name || req.user?.email || 'HR'}`
    });

    res.json({
      success: true,
      message: `${result.created} salary slip(s) generated, ${result.updated} updated, ${result.skipped} skipped, ${result.failed} failed`,
      data: result
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

module.exports = { getSalarySlips, saveSalarySlip, saveBulkSalarySlips, deleteSalarySlip, getEmpAttendanceStats, computeSalarySlip, runMonthlyPayrollArchive };
