const express = require('express');
const router = express.Router();
const { getAdvances, createAdvance, deleteAdvance, importAdvances, updateAdvance } = require('../controllers/advanceController');
const { protect, checkPermission } = require('../middleware/auth');

router.use(protect);

router.get('/', getAdvances);
router.post('/bulk', checkPermission('hr_advances', 'write'), importAdvances);
router.post('/', checkPermission('hr_advances', 'write'), createAdvance);
router.put('/:id', checkPermission('hr_advances', 'execute'), updateAdvance);
router.delete('/:id', checkPermission('hr_advances', 'deleteSingle'), deleteAdvance);

module.exports = router;
