const mongoose = require('mongoose');

const breakSchema = new mongoose.Schema(
  {
    start: { type: String, required: true }, // HH:mm in shop timezone
    end: { type: String, required: true },   // HH:mm in shop timezone
    label: { type: String, default: 'Break' },
  },
  { _id: false }
);

const rosterAndLeaveSchema = new mongoose.Schema(
  {
    barberId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    // Either recurring dayOfWeek (0=Sun..6=Sat) or a specific YYYY-MM-DD override
    dayOfWeek: {
      type: Number,
      min: 0,
      max: 6,
      default: null,
    },
    specificDate: {
      type: String, // YYYY-MM-DD
      default: null,
      index: true,
    },
    shiftStart: {
      type: String, // HH:mm
      default: '09:00',
    },
    shiftEnd: {
      type: String, // HH:mm
      default: '19:00',
    },
    breaks: [breakSchema],
    isLeaveDay: {
      type: Boolean,
      default: false,
    },
    note: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('RosterAndLeave', rosterAndLeaveSchema);
