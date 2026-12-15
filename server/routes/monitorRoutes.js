const express = require('express');
const {
  checkMonitor,
  createMonitor,
  deleteMonitor,
  getMonitorLogs,
  getMonitors,
  updateMonitor,
} = require('../controllers/monitorController');

const router = express.Router();

router.get('/', getMonitors);
router.post('/', createMonitor);
router.put('/:id', updateMonitor);
router.post('/:id/check', checkMonitor);
router.get('/:id/logs', getMonitorLogs);
router.delete('/:id', deleteMonitor);

module.exports = router;