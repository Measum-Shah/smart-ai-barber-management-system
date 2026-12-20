const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['customer', 'barber', 'admin'],
      default: 'customer',
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    barberProfile: {
      title: { type: String, default: 'Master Barber' },
      bio: { type: String, default: '' },
      avatarUrl: { type: String, default: '' },
      specialties: [{ type: String }],
      durationAdjustmentMinutes: { type: Number, default: 0 },
      isAcceptingWalkIns: { type: Boolean, default: true },
      canConfirmCash: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

userSchema.methods.comparePassword = async function comparePassword(plainText) {
  return bcrypt.compare(plainText, this.passwordHash);
};

userSchema.statics.hashPassword = async function hashPassword(plainText) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plainText, salt);
};

module.exports = mongoose.model('User', userSchema);
