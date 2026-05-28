const express = require('express');
const router = express.Router();
const c = require('../controllers/biometricAttendanceController');
const { protect, checkPermission } = require('../middleware/auth');

router.post('/push', c.pushPunch);

router.use(protect);

router.get('/devices', checkPermission('hr_attendance', 'read'), c.getDevices);
router.post('/devices', checkPermission('hr_attendance', 'write'), c.saveDevice);
router.put('/devices/:id', checkPermission('hr_attendance', 'write'), (req, res) => {
  req.body = { ...(req.body || {}), id: req.params.id };
  return c.saveDevice(req, res);
});
router.delete('/devices/:id', checkPermission('hr_attendance', 'deleteSingle'), c.deleteDevice);
router.post('/devices/:id/test', checkPermission('hr_attendance', 'write'), c.testDevice);
router.post('/sync-active', checkPermission('hr_attendance', 'write'), c.syncActiveDevices);
router.get('/raw-logs', checkPermission('hr_attendance', 'read'), c.getRawLogs);

module.exports = router;
