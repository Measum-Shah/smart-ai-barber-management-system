const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['haircut', 'fade', 'beard', 'shave', 'facial', 'combo', 'addon'],
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    baselineDurationMinutes: {
      type: Number,
      required: true,
      min: 5,
    },
    cleanupBufferMinutes: {
      type: Number,
      default: 10,
      min: 0,
    },
    isAddon: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    faceShapeTags: [
      {
        type: String,
        enum: ['oval', 'round', 'square', 'heart', 'diamond', 'oblong'],
      },
    ],
    hairLengthTags: [
      {
        type: String,
        enum: ['short', 'medium', 'long'],
      },
    ],
    maintenanceLevel: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    overlayTemplateKey: {
      type: String,
      default: '',
    },
    recommendationReason: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Service', serviceSchema);
