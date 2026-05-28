const parseExitDate = (value) => {
  if (!value) return new Date();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
};

const employeeLabel = (employee) => (
  `${employee?.employeeCode || ''} - ${employee?.name || ''}`.trim() || 'Employee'
);

const assertActiveEmployee = async (client, employeeId) => {
  if (!employeeId) {
    const error = new Error('Employee is required');
    error.statusCode = 400;
    throw error;
  }

  const employee = await client.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, name: true, employeeCode: true, isActive: true }
  });

  if (!employee) {
    const error = new Error('Employee not found');
    error.statusCode = 404;
    throw error;
  }

  if (!employee.isActive) {
    const error = new Error(`${employeeLabel(employee)} is inactive after exit. Please select an active employee.`);
    error.statusCode = 400;
    throw error;
  }

  return employee;
};

const deactivateEmployeeForExit = async (client, employeeId, exitDate, status) => {
  if (!employeeId) {
    const error = new Error('Employee is required for exit protocol');
    error.statusCode = 400;
    throw error;
  }

  // ONLY deactivate if status is APPROVED
  const normalizedStatus = String(status || '').trim().toUpperCase();
  if (normalizedStatus !== 'APPROVED') {
    console.log(`[StatusUtility] Employee ${employeeId} remains ACTIVE as status is ${status}`);
    return null;
  }

  const employee = await client.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, name: true, employeeCode: true }
  });

  if (!employee) {
    const error = new Error('Employee not found for exit protocol');
    error.statusCode = 404;
    throw error;
  }

  await client.employee.update({
    where: { id: employeeId },
    data: {
      isActive: false,
      resignationDate: parseExitDate(exitDate)
    }
  });

  console.log(`[StatusUtility] Employee ${employeeLabel(employee)} DEACTIVATED (Exit COMPLETED)`);
  return employee;
};

module.exports = {
  assertActiveEmployee,
  deactivateEmployeeForExit
};
