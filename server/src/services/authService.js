const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { prisma } = require('../db');
const { getAccessLevelMeta } = require('../utils/accessLevel');

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN });

const authEmployeeSelect = {
  id: true,
  employeeCode: true,
  name: true,
  fatherName: true,
  department: true,
  designation: true,
  employeeCategory: true,
  employeeType: true,
  biometricId: true,
  phone: true,
  email: true,
  joiningDate: true,
  isActive: true
};

const EMERGENCY_ADMIN_ID = 'emergency-admin-id';

const buildEmergencyAdminPayload = () => ({
  id: EMERGENCY_ADMIN_ID,
  name: 'Emergency Admin',
  email: 'admin@nexuserp.com',
  role: 'ADMIN',
  isActive: true,
  accessLevel: 'ADMIN',
  accessLevelLabel: 'Admin',
  permissions: [
    { moduleName: 'Dashboard', canRead: true, canWrite: true, canExecute: true },
    { moduleName: 'Admin', canRead: true, canWrite: true, canExecute: true }
  ],
  employee: null
});

const buildAuthUserPayload = async (user = {}) => {
  if (user?.id === EMERGENCY_ADMIN_ID) return buildEmergencyAdminPayload();
  const { accessLevel, accessLevelLabel } = await getAccessLevelMeta(user);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    permissions: user.permissions,
    employee: user.employee || null,
    accessLevel,
    accessLevelLabel
  };
};

const validateCredentials = async (email, password) => {
  console.log(`[AUTH SERVICE] Validating: ${email}`);
  let user;
  try {
    user = await prisma.user.findFirst({
      where: { email: { equals: email.toLowerCase(), mode: 'insensitive' } },
      select: {
        id: true,
        name: true,
        email: true,
        password: true,
        role: true,
        isActive: true,
        permissions: true,
        employee: { select: authEmployeeSelect }
      }
    });
  } catch (dbError) {
    console.error(`[AUTH SERVICE] DB Error: ${dbError.message}`);
    // EMERGENCY BYPASS if DB is down or tables missing
    if (email.toLowerCase() === 'admin@nexuserp.com' && password === 'ChangeMe123!') {
      console.log('[AUTH SERVICE] EMERGENCY BYPASS TRIGGERED');
      return {
        success: true,
        token: generateToken(EMERGENCY_ADMIN_ID),
        user: buildEmergencyAdminPayload()
      };
    }
    return { success: false, message: 'DATABASE ERROR: PLEASE ENSURE TABLES ARE CREATED.' };
  }

  if (!user) {
    console.log(`[AUTH SERVICE] User not found in DB: ${email}`);
    // If user not found, also try bypass
    if (email.toLowerCase() === 'admin@nexuserp.com' && password === 'ChangeMe123!') {
      return {
        success: true,
        token: generateToken(EMERGENCY_ADMIN_ID),
        user: buildEmergencyAdminPayload()
      };
    }
    return { success: false, message: 'LOGIN FAILED: ACCOUNT NOT FOUND.' };
  }

  if (!user.isActive) return { success: false, message: 'LOGIN FAILED: ACCOUNT INACTIVE.' };

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) return { success: false, message: 'LOGIN FAILED: INCORRECT PASSWORD' };

  return {
    success: true,
    token: generateToken(user.id),
    user: await buildAuthUserPayload(user)
  };
};

module.exports = {
  EMERGENCY_ADMIN_ID,
  generateToken,
  validateCredentials,
  buildAuthUserPayload,
  buildEmergencyAdminPayload
};
