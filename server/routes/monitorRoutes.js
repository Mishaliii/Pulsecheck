const express = require('express');
const {
  checkAllMonitors,
  checkMonitor,
  createMonitor,
  deleteMonitor,
  getMonitor,
  getMonitorLogs,
  getMonitors,
  updateMonitor,
} = require('../controllers/monitorController');

const router = express.Router();

router.get('/', getMonitors);
router.post('/', createMonitor);
router.post('/check-all', checkAllMonitors);
router.get('/:id', getMonitor);
router.put('/:id', updateMonitor);
router.post('/:id/check', checkMonitor);
router.get('/:id/logs', getMonitorLogs);
router.delete('/:id', deleteMonitor);

module.exports = router;