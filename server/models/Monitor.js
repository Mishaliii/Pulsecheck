const mongoose = require('mongoose');

const monitorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: [80, 'Name must be 80 characters or fewer'],
    },
    url: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator(value) {
          try {
            const parsedUrl = new URL(value);
            return ['http:', 'https:'].includes(parsedUrl.protocol) && Boolean(parsedUrl.hostname);
          } catch {
            return false;
          }
        },
        message: 'URL must be a valid HTTP or HTTPS URL',
      },
    },
    expectedStatus: {
      type: Number,
      default: 200,
      min: [100, 'Expected status must be between 100 and 599'],
      max: [599, 'Expected status must be between 100 and 599'],
    },
    status: {
      type: String,
      enum: ['PENDING', 'HEALTHY', 'DEGRADED', 'DOWN'],
      default: 'PENDING',
    },
    lastLatencyMs: { type: Number, default: null },
    lastCheckedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Monitor', monitorSchema);