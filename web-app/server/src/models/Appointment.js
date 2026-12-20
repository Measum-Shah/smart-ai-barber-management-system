const mongoose = require('mongoose');

const selectedServiceSnapshotSchema = new mongoose.Schema(
  {
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    name: { type: String, required: true },
    category: { type: String, required: true },
    priceSnapshot: { type: Number, required: true },
    serviceMinutesSnapshot: { type: Number, required: true },
    bufferMinutesSnapshot: { type: Number, required: true },
  },
  { _id: false }
);

const appointmentSchema = new mongoose.Schema(
  {
    bookingRef: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    walkInCustomerName: {
      type: String,
      default: '',
      trim: true,
    },
    contactPhone: {
      type: String,
      default: '',
      trim: true,
    },
    barberId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    selectedServices: {
      type: [selectedServiceSnapshotSchema],
      validate: [(arr) => arr.length > 0, 'At least one service is required'],
    },
    totalPriceSnapshot: {
      type: Number,
      required: true,
      min: 0,
    },
    serviceMinutes: {
      type: Number,
      required: true,
      min: 5,
    },
    cleanupBufferMinutes: {
      type: Number,
      required: true,
      min: 0,
    },
    allocatedMinutes: {
      type: Number,
      required: true,
      min: 5,
    },
    durationSource: {
      type: String,
      enum: ['baseline', 'ai_regression'],
      default: 'baseline',
    },
    // Half-open interval [startAt, plannedEndAt)
    startAt: {
      type: Date,
      required: true,
      index: true,
    },
    plannedEndAt: {
      type: Date,
      required: true,
      index: true,
    },
    actualStartedAt: {
      type: Date,
      default: null,
    },
    actualCompletedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['confirmed', 'checked_in', 'in_progress', 'completed', 'cancelled', 'no_show'],
      default: 'confirmed',
      index: true,
    },
    isWalkIn: {
      type: Boolean,
      default: false,
    },
    aiStyleContext: {
      faceShape: { type: String, default: '' },
      recommendationUsed: { type: Boolean, default: false },
      fallbackUsed: { type: Boolean, default: false },
      selectedTemplateKey: { type: String, default: '' },
      photoId: { type: mongoose.Schema.Types.ObjectId, ref: 'CustomerPhoto', default: null },
    },
    notes: {
      type: String,
      default: '',
      maxlength: 500,
    },
  },
  { timestamps: true }
);

appointmentSchema.index({ barberId: 1, startAt: 1, plannedEndAt: 1 });

module.exports = mongoose.model('Appointment', appointmentSchema);
