const mongoose = require("mongoose");

const testSessionSchema = new mongoose.Schema(
  {
    chatId: { type: Number, required: true },
    url: { type: String, required: true },
    visitCount: { type: Number, required: true },
    // Spacing between attempts, not a total session duration.
    intervalMinutes: { type: Number, default: 1 },
    durationMinutes: { type: Number },
    completedVisits: { type: Number, default: 0 },
    failedVisits: { type: Number, default: 0 },
    stopRequested: { type: Boolean, default: false },
    pauseRequested: { type: Boolean, default: false },
    failureReason: { type: String },
    status: {
      type: String,
      enum: ["queued", "running", "completed", "stopped", "failed"],
      default: "queued",
    },
    statusMessageId: { type: Number },
    completionNotifiedAt: { type: Date },
    completionNotificationPending: { type: Boolean, default: false },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date },
  },
  { timestamps: true },
);

module.exports = mongoose.model("TestSession", testSessionSchema);
