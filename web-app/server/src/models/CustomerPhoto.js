const mongoose = require('mongoose');

const customerPhotoSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
    },
    consentGiven: {
      type: Boolean,
      required: true,
    },
    consentTimestamp: {
      type: Date,
      required: true,
    },
    retentionExpiresAt: {
      type: Date,
      required: true,
    },
    storagePath: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    analysisResult: {
      faceShape: { type: String, default: '' },
      confidence: { type: Number, default: 0 },
      framingStatus: { type: String, default: '' },
      recommendations: [
        {
          serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service' },
          name: String,
          reason: String,
          overlayTemplateKey: String,
        },
      ],
      landmarks: {
        type: mongoose.Schema.Types.Mixed,
        default: null,
      },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CustomerPhoto', customerPhotoSchema);
