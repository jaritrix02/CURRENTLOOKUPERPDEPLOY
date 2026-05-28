const { prisma } = require('../db');

const validFields = [
  'employeeCode', 'name', 'fatherName', 'department', 'designation', 
  'employeeCategory', 'employeeType', 'salary', 'phone', 'email', 
  'uanNumber', 'esiNumber', 'memberId', 'aadharNumber', 
  'panNumber', 'alternativeNumber', 'accountNo', 'bankName', 'ifscCode', 
  'biometricId', 'paymode', 'dateOfBirth', 'joiningDate', 'resignationDate', 'isActive', 'profileImage',
  'aadharFile', 'panFile',
  'aadharNumberEncrypted', 'panNumberEncrypted',
  'aadharIv', 'panIv'
];

const normalizeLongNumberText = (value) => {
  const text = String(value ?? '').trim().replace(/,/g, '');
  const decimalInteger = text.match(/^(\d+)\.0+$/);
  if (decimalInteger) return decimalInteger[1];
  if (!/e/i.test(text)) return text;
  const number = Number(text);
  if (!Number.isFinite(number)) return text;
  return number.toLocaleString('fullwide', { useGrouping: false, maximumFractionDigits: 0 });
};

const parseEmployeeDate = (value, fallback) => {
  const text = String(value ?? '').trim();
  if (!text) return fallback;

  const indianDate = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (indianDate) {
    const [, day, month, year] = indianDate;
    const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }

  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  return fallback;
};

const cleanEmployeeData = (data) => {
  const { id, userId, createdAt, updatedAt, user, attendance, indents, salarySlips, ...payload } = data;
  const cleanData = {};
  
  validFields.forEach(field => {
      if (payload[field] !== undefined) {
        let val = payload[field];
        if (field === 'dateOfBirth' || field === 'joiningDate' || field === 'resignationDate') {
        cleanData[field] = parseEmployeeDate(val, field === 'joiningDate' ? new Date().toISOString() : null);
      } 
      else if (field === 'aadharNumber') {
        const clean = normalizeLongNumberText(val).replace(/\D/g, '');
        cleanData[field] = clean === '' ? null : clean;
      }
      else if (field === 'panNumber') {
        const clean = String(val || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
        cleanData[field] = clean === '' ? null : clean;
      }
      else if (field === 'phone') {
        cleanData[field] = normalizeLongNumberText(val).replace(/\D/g, '');
      }
      else if (field === 'alternativeNumber' || field === 'accountNo') {
        const clean = normalizeLongNumberText(val).replace(/[^\d]/g, '');
        cleanData[field] = clean === '' ? null : clean;
      }
      else if (field === 'email') {
        cleanData[field] = String(val || '').trim().toLowerCase();
      }
      else if (['employeeCode', 'uanNumber', 'esiNumber', 'memberId', 'biometricId'].includes(field)) {
        const clean = String(val || '').replace(/[-\s]/g, '').toUpperCase();
        cleanData[field] = clean === "" ? null : clean;
      }
      else if (field === 'salary') {
        const matches = normalizeLongNumberText(val).match(/-?\d+(?:\.\d+)?/g);
        cleanData[field] = Number(matches ? matches.join('') : '') || 0;
      }
      else if (field === 'isActive') {
        if (typeof val === 'boolean') cleanData[field] = val;
        else {
          const normalized = String(val ?? '').trim().toUpperCase();
          cleanData[field] = !['FALSE', 'INACTIVE', 'NO', '0'].includes(normalized);
        }
      }
      else { cleanData[field] = val; }
    }
  });
  return cleanData;
};

const validateAadhar = (aadhar) => {
  if (!aadhar) return { valid: true };
  const clean = aadhar.replace(/[-\s]/g, '');
  if (!/^\d{12}$/.test(clean)) {
    return { valid: false, message: 'Invalid Aadhar format. Please enter as XXXX-XXXX-XXXX.' };
  }
  return {
    valid: true,
    formatted: clean.match(/.{1,4}/g).join('-')
  };
};

const validatePAN = (pan) => {
  if (!pan) return { valid: true };
  const clean = pan.replace(/[-\s]/g, '').toUpperCase();
  if (clean.length !== 10 || !/^[A-Z]{5}\d{4}[A-Z]$/.test(clean)) {
    return { valid: false, message: 'Invalid PAN format. Please enter as AAAAA-9999-A.' };
  }
  return { valid: true, formatted: `${clean.slice(0,5)}-${clean.slice(5,9)}-${clean.slice(9)}` };
};

const validatePhone = (phone) => {
  if (!phone) return { valid: true };
  const clean = phone.replace(/[-\s]/g, '');
  if (clean.length !== 10 || !/^\d{10}$/.test(clean)) {
    return { valid: false, message: 'Primary Phone must be exactly 10 digits.' };
  }
  return { valid: true, formatted: clean };
};

const validateEmail = (email) => {
  if (!email) return { valid: true };
  const clean = String(email).trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return { valid: false, message: 'Official Email format is invalid.' };
  }
  return { valid: true, formatted: clean.toLowerCase() };
};

const validateEmployeeData = (employee) => {
  const checks = [
    validatePhone(employee.phone),
    validateAadhar(employee.aadharNumber),
    validatePAN(employee.panNumber),
    validateEmail(employee.email)
  ];
  return checks.filter(check => !check.valid).map(check => check.message);
};

module.exports = {
  cleanEmployeeData,
  validateAadhar,
  validatePAN,
  validatePhone,
  validateEmail,
  validateEmployeeData
};
