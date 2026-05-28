const express = require('express');
const router = express.Router();
const c = require('../controllers/usersController');
const { protect, adminOnly } = require('../middleware/auth');

router.use(protect);

router.get('/access-levels', adminOnly, c.getAccessLevels);
router.post('/access-levels', adminOnly, c.createAccessLevel);
router.delete('/access-levels/:value', adminOnly, c.deleteAccessLevel);
router.get('/', c.getUsers);
router.post('/', adminOnly, c.createUser);
router.put('/:id', adminOnly, c.updateUser);
router.delete('/:id', adminOnly, c.deleteUser);

module.exports = router;
