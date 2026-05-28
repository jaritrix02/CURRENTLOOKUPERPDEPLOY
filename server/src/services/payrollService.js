const roundMoney = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

const earningKeys = [
  'basic', 'basicArrear', 'hra', 'hraArrear', 'conveyance', 'conveyanceArrear',
  'ot', 'otArrear', 'other', 'otherArrear', 'spl', 'splArrear',
  'incentive', 'incentiveArrear', 'proInc', 'proIncArrear',
  'tea', 'teaArrear', 'teaC', 'teaCArrear', 'advAgIncen', 'advAgIncenArrear'
];

const deductionKeys = ['tds', 'pf', 'esi', 'loan', 'advanced', 'advance', 'pfAdditional', 'tdsExtra'];

const attendanceKeys = [
  'present', 'weekOff', 'holiday', 'oThrs', 'totAbs', 'leave', 'halfDay',
  'workedDays', 'totalHours', 'payDays', 'attendanceRecords',
  'otRate', 'overtimeRate', 'otBaseSalary', 'overtimeWorkHoursPerDay'
];

const structureKeys = [
  'basicStructure', 'hraStructure', 'conveyanceStructure', 'otStructure',
  'otherStructure', 'splStructure', 'incentiveStructure', 'proIncStructure',
  'teaStructure', 'teaCStructure', 'advAgIncenStructure'
];

const pick = (source, keys) => keys.reduce((acc, key) => ({ ...acc, [key]: source[key] || 0 }), {});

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

const serializeComputedSalarySlip = (computed) => {
  const earnings = pick(computed, earningKeys);
  const deductions = pick(computed, deductionKeys);
  const attendance = pick(computed, attendanceKeys);
  const advances = {
    advanceTotal: computed.advanceTotal,
    advanceRecords: computed.advanceRecords,
    ...pick(computed, structureKeys)
  };

  return {
    earnings,
    deductions,
    attendance,
    advances,
    netPayable: computed.netPayable
  };
};

const saveComputedSalarySlip = async (client, options = {}) => {
  const {
    employeeId,
    month,
    year,
    modifyReason = 'Auto generated at month end',
    overwriteExisting = false
  } = options;

  const computed = await buildComputedSalarySlip(client, employeeId, month, year);
  const payload = serializeComputedSalarySlip(computed);
  const uniqueWhere = {
    employeeId_month_year: {
      employeeId,
      month: Number(computed.month),
      year: Number(computed.year)
    }
  };

  const existing = await client.salarySlip.findUnique({ where: uniqueWhere });
  if (existing && !overwriteExisting) {
    return {
      slip: existing,
      computed,
      created: false,
      updated: false,
      skipped: true,
      reason: 'EXISTS'
    };
  }

  if (existing) {
    const history = JSON.parse(existing.modifyHistory || '[]');
    history.push({
      when: new Date(),
      reason: modifyReason || 'Record Updated',
      netPayable: existing.netPayable
    });

    const slip = await client.salarySlip.update({
      where: { id: existing.id },
      data: {
        earnings: JSON.stringify(payload.earnings),
        deductions: JSON.stringify(payload.deductions),
        advances: JSON.stringify(payload.advances),
        attendance: JSON.stringify(payload.attendance),
        netPayable: Number(payload.netPayable),
        modifyHistory: JSON.stringify(history)
      }
    });

    return { slip, computed, created: false, updated: true, skipped: false };
  }

  const slip = await client.salarySlip.create({
    data: {
      employeeId,
      month: Number(computed.month),
      year: Number(computed.year),
      earnings: JSON.stringify(payload.earnings),
      deductions: JSON.stringify(payload.deductions),
      advances: JSON.stringify(payload.advances),
      attendance: JSON.stringify(payload.attendance),
      netPayable: Number(payload.netPayable),
      modifyHistory: JSON.stringify([{ when: new Date(), reason: modifyReason || 'Auto generated at month end' }])
    }
  });

  return { slip, computed, created: true, updated: false, skipped: false };
};

const generateMonthlyPayrollArchive = async (client, options = {}) => {
  const {
    month,
    year,
    overwriteExisting = false,
    modifyReason = 'Auto generated at month end'
  } = options;
  const ctx = getMonthContext(month, year);

  const employees = await client.employee.findMany({
    where: {
      isActive: true,
      joiningDate: { lte: ctx.endDate }
    },
    select: {
      id: true,
      employeeCode: true,
      name: true
    },
    orderBy: [
      { employeeCode: 'asc' },
      { name: 'asc' }
    ]
  });

  const result = {
    month: ctx.month,
    year: ctx.year,
    total: employees.length,
    created: 0,
    updated: 0,
    skipped: 0,
    failed: 0,
    details: []
  };

  for (const employee of employees) {
    try {
      const saved = await saveComputedSalarySlip(client, {
        employeeId: employee.id,
        month: ctx.month,
        year: ctx.year,
        modifyReason,
        overwriteExisting
      });

      if (saved.created) result.created += 1;
      else if (saved.updated) result.updated += 1;
      else if (saved.skipped) result.skipped += 1;

      result.details.push({
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        employeeName: employee.name,
        status: saved.skipped ? 'SKIPPED' : saved.created ? 'CREATED' : 'UPDATED',
        reason: saved.reason || null,
        salarySlipId: saved.slip?.id || null
      });
    } catch (error) {
      result.failed += 1;
      result.details.push({
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        employeeName: employee.name,
        status: 'FAILED',
        reason: error.message
      });
    }
  }

  return result;
};

const getAutoPayrollTarget = (now = new Date()) => {
  const archiveHour = Number(process.env.AUTO_PAYROLL_HOUR || 23);
  const catchupHour = Number(process.env.AUTO_PAYROLL_CATCHUP_HOUR || 6);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const isLastDayOfMonth = tomorrow.getDate() === 1;

  if (isLastDayOfMonth && now.getHours() >= archiveHour) {
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    return {
      month,
      year,
      key: `${year}-${String(month).padStart(2, '0')}`,
      reason: 'MONTH_END'
    };
  }

  if (now.getDate() === 1 && now.getHours() <= catchupHour) {
    const previousMonth = new Date(now.getFullYear(), now.getMonth(), 0);
    const month = previousMonth.getMonth() + 1;
    const year = previousMonth.getFullYear();
    return {
      month,
      year,
      key: `${year}-${String(month).padStart(2, '0')}`,
      reason: 'MONTH_END_CATCHUP'
    };
  }

  return null;
};

let payrollArchiveTimer = null;
let lastAutoPayrollRunKey = null;

const runAutoPayrollArchiveIfDue = async (client, logger = console, now = new Date()) => {
  if (process.env.AUTO_PAYROLL_ARCHIVE === 'false') return null;

  const target = getAutoPayrollTarget(now);
  if (!target) return null;
  if (lastAutoPayrollRunKey === target.key) return null;

  lastAutoPayrollRunKey = target.key;
  try {
    const result = await generateMonthlyPayrollArchive(client, {
      month: target.month,
      year: target.year,
      overwriteExisting: false,
      modifyReason: `System auto archive (${target.reason})`
    });
    const message = `Payroll auto archive ${target.key}: ${result.created} created, ${result.skipped} skipped, ${result.failed} failed`;
    if (logger.success) logger.success(message);
    else logger.log(message);
    return result;
  } catch (error) {
    lastAutoPayrollRunKey = null;
    if (logger.error) logger.error(`Payroll auto archive failed: ${error.message}`);
    else logger.error(error);
    throw error;
  }
};

const startPayrollArchiveScheduler = ({ prisma, logger = console } = {}) => {
  if (!prisma || process.env.AUTO_PAYROLL_ARCHIVE === 'false') {
    if (logger.info) logger.info('Payroll auto archive scheduler skipped. Set AUTO_PAYROLL_ARCHIVE=true or leave it unset to enable.');
    return null;
  }

  if (payrollArchiveTimer) return payrollArchiveTimer;

  const checkInterval = Number(process.env.AUTO_PAYROLL_CHECK_INTERVAL_MS || (60 * 60 * 1000));
  const run = () => runAutoPayrollArchiveIfDue(prisma, logger).catch(() => {});

  setTimeout(run, 30000);
  payrollArchiveTimer = setInterval(run, checkInterval);
  if (payrollArchiveTimer.unref) payrollArchiveTimer.unref();

  if (logger.info) {
    logger.info(`Payroll auto archive scheduler active. Check interval: ${Math.round(checkInterval / 60000)} minute(s).`);
  }
  return payrollArchiveTimer;
};

module.exports = {
  buildComputedSalarySlip,
  generateMonthlyPayrollArchive,
  getAutoPayrollTarget,
  getMonthContext,
  runAutoPayrollArchiveIfDue,
  saveComputedSalarySlip,
  serializeComputedSalarySlip,
  splitSalaryStructure,
  startPayrollArchiveScheduler,
  summarizeAttendance
};
