const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const c = require('../controllers/visitorGatePassController');

router.use(protect);

router.get('/', c.getVisitorGatePasses);
router.post('/', c.createVisitorGatePass);
router.put('/:id', c.updateVisitorGatePass);
router.delete('/:id', c.deleteVisitorGatePass);

module.exports = router;
