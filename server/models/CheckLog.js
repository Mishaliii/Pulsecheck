const mongoose = require('mongoose');

const checkLogSchema = new mongoose.Schema({
  monitorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Monitor',
    required: true,
    index: true,
  },
  statusCode: {
    type: Number,
    required: true,
    min: [0, 'Status code must be 0 or between 100 and 599'],
    max: [599, 'Status code must be between 100 and 599'],
    validate: {
      validator(value) {
        return value === 0 || (Number.isInteger(value) && value >= 100);
      },
      message: 'Status code must be 0 or an integer between 100 and 599',
    },
  },
  latencyMs: { type: Number, required: true },
  isSuccess: { type: Boolean, required: true },
  errorMessage: { type: String, default: null },
  checkedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('CheckLog', checkLogSchema);