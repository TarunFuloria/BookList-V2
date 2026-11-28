import mongoose from 'mongoose';

const bookmarkShareSchema = new mongoose.Schema({
  sid: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  ownerName: {
    type: String,
    default: ''
  },
  ownerUsername: {
    type: String,
    default: ''
  },
  name: {
    type: String,
    default: 'Shared page'
  },
  widgets: {
    type: mongoose.Schema.Types.Mixed,
    default: []
  },
  members: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  access: {
    type: [String],
    default: []
  },
  link: {
    type: String,
    enum: ['off', 'view', 'edit'],
    default: 'off'
  },
  updatedBy: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

export const BookmarkShare = mongoose.model('BookmarkShare', bookmarkShareSchema);
