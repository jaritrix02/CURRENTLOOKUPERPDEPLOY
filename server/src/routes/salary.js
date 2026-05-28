const express = require('express');
const router = express.Router();
const { getSalarySlips, saveSalarySlip, saveBulkSalarySlips, deleteSalarySlip, getEmpAttendanceStats, computeSalarySlip, runMonthlyPayrollArchive } = require('../controllers/salaryController');
const { protect, checkPermission } = require('../middleware/auth');

router.use(protect);

router.get('/', getSalarySlips);
router.get('/compute', computeSalarySlip);
router.get('/attendance', getEmpAttendanceStats);
router.post('/auto-archive', checkPermission('hr_salary_slips', 'write'), runMonthlyPayrollArchive);
router.post('/bulk', checkPermission('hr_salary_slips', 'write'), saveBulkSalarySlips);
router.post('/', checkPermission('hr_salary_slips', 'write'), saveSalarySlip);
router.delete('/:id', checkPermission('hr_salary_slips', 'deleteSingle'), deleteSalarySlip);

module.exports = router;
