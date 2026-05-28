const express = require('express');
const router = express.Router();
const c = require('../controllers/leaveController');
const { protect, checkPermission } = require('../middleware/auth');

router.use(protect);

// Main Leave Registry (compatible with frontend LeaveManagement.jsx)
router.get('/', c.getLeaveRequests);
router.post('/', checkPermission('hr_leaves', 'write'), c.createLeaveRequest);
router.put('/:id', checkPermission('hr_leaves', 'execute'), c.updateLeaveRequest);
router.delete('/:id', checkPermission('hr_leaves', 'deleteSingle'), c.deleteLeaveRequest);

// Leave Types (Admin/HR only)
router.get('/types', c.getLeaveTypes);
router.post('/types', checkPermission('hr_leaves', 'write'), c.createLeaveType);
router.put('/types/:id', checkPermission('hr_leaves', 'write'), c.updateLeaveType);
router.delete('/types/:id', checkPermission('hr_leaves', 'deleteSingle'), c.deleteLeaveType);

// Leave Balances
router.get('/balance', c.getLeaveBalances);
router.post('/balance/update', checkPermission('hr_leaves', 'write'), c.updateLeaveBalance);

// Legacy/Alternative paths
router.get('/requests', c.getLeaveRequests);
router.post('/requests', checkPermission('hr_leaves', 'write'), c.createLeaveRequest);
router.put('/requests/:id', checkPermission('hr_leaves', 'execute'), c.updateLeaveRequest);
router.delete('/requests/:id', checkPermission('hr_leaves', 'deleteSingle'), c.deleteLeaveRequest);
router.post('/requests/:id/approve', checkPermission('hr_leaves', 'execute'), c.approveLeaveRequest);
router.post('/requests/:id/reject', checkPermission('hr_leaves', 'execute'), c.rejectLeaveRequest);

module.exports = router;
