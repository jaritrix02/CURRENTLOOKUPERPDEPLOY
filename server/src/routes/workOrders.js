const express = require('express');
const router = express.Router();
const controller = require('../controllers/manufacturingController');
const { protect } = require('../middleware/auth');

router.use(protect);

router.get('/', controller.getWorkOrders);
router.post('/', controller.createWorkOrder);
router.get('/formula-reviews', controller.getFormulaReviews);
router.put('/:id/lab-approval', controller.reviewWorkOrderFormula);
router.get('/issue', controller.getMaterialIssues);
router.post('/issue', controller.issueMaterial);
router.get('/qc/:woId', controller.getWorkOrderQC);
router.post('/qc', controller.recordWorkOrderQC);
router.post('/production', controller.recordProduction);
router.post('/daily-output', controller.recordDailyOutput);
router.put('/process-status', controller.updateProcessStatus);
router.post('/generate-indent', controller.generateIndent);
router.post('/:woId/processes', controller.addWorkOrderProcess);
router.delete('/processes/:processId', controller.deleteWorkOrderProcess);
router.post('/convert', controller.convertSFGtoFG);
router.delete('/issue/:id', controller.deleteMaterialIssue);
router.delete('/daily-output/:id', controller.deleteDailyOutput);
router.delete('/:id', controller.deleteWorkOrder);

module.exports = router;
