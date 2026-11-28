import mongoose from 'mongoose';

const fcmTokenSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  token: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  userAgent: {
    type: String,
    default: '',
    trim: true
  },
  platform: {
    type: String,
    enum: ['web', 'android', 'ios', 'unknown'],
    default: 'web'
  },
  lastUsedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

fcmTokenSchema.index({ userId: 1, lastUsedAt: -1 });

export const FcmToken = mongoose.model('FcmToken', fcmTokenSchema);
