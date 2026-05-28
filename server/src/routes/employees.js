const express = require('express');
const router = express.Router();
const c = require('../controllers/employeesController');
const { protect, adminOnly, checkPermission } = require('../middleware/auth');

const upload = require('../middleware/upload');

router.use(protect);

router.get('/', c.getEmployees);
router.get('/:id', c.getEmployeeById);
router.post('/bulk', checkPermission('hr_employees', 'write'), c.importEmployees);
router.post('/wipe', adminOnly, c.wipeAllData);
router.post('/delete-selected', checkPermission('hr_employees', 'deleteMulti'), c.deleteEmployees);
router.post('/', checkPermission('hr_employees', 'write'), c.createEmployee);
router.put('/:id', checkPermission('hr_employees', 'write'), c.updateEmployee);
router.patch('/:id/toggle-status', checkPermission('hr_employees', 'write'), c.toggleStatus);
router.delete('/:id', checkPermission('hr_employees', 'deleteSingle'), c.deleteEmployee);

// Documents
router.get('/:id/documents', c.getEmployeeDocuments);
router.post('/documents', checkPermission('hr_employees', 'write'), upload.single('file'), c.uploadDocument);
router.delete('/documents/:id', checkPermission('hr_employees', 'deleteSingle'), c.deleteDocument);

// Generic Upload (returns path)
router.post('/upload', checkPermission('hr_employees', 'write'), upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
  res.json({ success: true, path: `/uploads/${req.file.filename}` });
});

module.exports = router;
