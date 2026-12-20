const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    method: {
      type: String,
      enum: ['cash', 'online'],
      required: true,
    },
    status: {
      type: String,
      enum: ['cash_due', 'pending', 'paid', 'failed', 'expired', 'cancelled'],
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'USD',
    },
    mode: {
      type: String,
      enum: ['sandbox', 'production'],
      default: 'sandbox',
    },
    provider: {
      type: String,
      enum: ['cash_desk', 'stripe'],
      required: true,
    },
    stripeSessionId: {
      type: String,
      default: null,
      index: true,
    },
    // Unique sparse index guarantees idempotent processing per FR-35
    providerReference: {
      type: String,
      unique: true,
      sparse: true,
    },
    collectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    failureReason: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payment', paymentSchema);
