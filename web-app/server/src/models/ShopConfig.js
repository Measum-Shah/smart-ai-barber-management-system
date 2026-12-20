const mongoose = require('mongoose');

const shopConfigSchema = new mongoose.Schema(
  {
    shopName: { type: String, default: 'Smart Barber AI Lounge' },
    timezone: { type: String, default: 'Asia/Karachi' },
    currency: { type: String, default: 'USD' },
    slotIncrementMinutes: { type: Number, default: 5 },
    defaultCleanupBufferMinutes: { type: Number, default: 10 },
    cancellationWindowMinutes: { type: Number, default: 120 },
    photoRetentionDays: { type: Number, default: 30 },
    operatingHours: {
      open: { type: String, default: '09:00' },
      close: { type: String, default: '20:00' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ShopConfig', shopConfigSchema);
