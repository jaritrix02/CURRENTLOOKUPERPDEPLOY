const express = require('express');
const router = express.Router();
const { getGatePasses, createGatePass, updateGatePass, deleteGatePass, importGatePasses } = require('../controllers/employeeGatePassController');
const { protect, checkPermission } = require('../middleware/auth');

router.use(protect);

router.get('/', getGatePasses);
router.post('/bulk', checkPermission('gate_employee', 'write'), importGatePasses);
router.post('/', checkPermission('gate_employee', 'write'), createGatePass);
router.put('/:id', checkPermission('gate_employee', 'execute'), updateGatePass);
router.delete('/:id', checkPermission('gate_employee', 'deleteSingle'), deleteGatePass);

module.exports = router;
