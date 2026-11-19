const mongoose = require('mongoose');

const visitLogSchema = new mongoose.Schema(
  {
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'TestSession', required: true },
    visitNumber: { type: Number, required: true },
    deviceName: { type: String },
    status: { type: String, enum: ['running', 'success', 'failed'], required: true },
    durationMs: { type: Number },
    error: { type: String },
    attempts: { type: Number, default: 0 },
  },
  { timestamps: true },
);

visitLogSchema.index({ sessionId: 1, visitNumber: 1 }, { unique: true });

module.exports = mongoose.model('VisitLog', visitLogSchema);
