const express = require('express');
const router = express.Router();
const c = require('../controllers/itemsController');
const { protect, adminOnly } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.use(protect);

// ─── Stats must be before /:id routes ──────────────────────────────────────────
router.get('/stats', c.getStats);
router.get('/export', c.exportItems);
router.get('/print', c.getPrintData);

// ─── Bulk operations ───────────────────────────────────────────────────────────
router.post('/bulk-delete', c.bulkDelete);
router.post('/bulk-update', adminOnly, c.bulkUpdate);

// ─── Search & Import ───────────────────────────────────────────────────────────
router.post('/search', c.searchItems);
router.post('/import', adminOnly, c.importItems);

// ─── Duplicate ─────────────────────────────────────────────────────────────────
router.post('/duplicate/:id', c.duplicateItem);

// ─── Upload ─────────────────────────────────────────────────────────────────
router.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
  res.json({ success: true, path: `/uploads/${req.file.filename}` });
});

// ─── CRUD ──────────────────────────────────────────────────────────────────────
router.get('/', c.getItems);
router.get('/:id', c.getItemById);
router.post('/', c.createItem);
router.put('/:id', c.updateItem);
router.delete('/:id', adminOnly, c.deleteItem);

module.exports = router;
