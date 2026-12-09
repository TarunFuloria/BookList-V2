import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    index: true
  },
  email: {
    type: String,
    default: null,
    trim: true,
    lowercase: true,
    sparse: true,
    index: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  authType: {
    type: String,
    enum: ['pin', 'password'],
    default: 'pin'
  },
  pinHash: {
    type: String,
    default: null
  },
  passwordHash: {
    type: String,
    default: null
  },
  status: {
    type: String,
    enum: ['active', 'off'],
    default: 'active'
  },
  tokenVersion: {
    type: Number,
    default: 0
  },
  role: {
    type: String,
    enum: ['admin', 'member'],
    default: 'member'
  },
  crm: {
    type: Boolean,
    default: false
  },
  photo: {
    type: String,
    default: null
  },
  prefs: {
    accent: { type: String, default: 'green' },
    theme: { type: String, default: 'auto' },
    collapsed: { type: Boolean, default: false },
    sidebarWidth: { type: Number, default: 320 },
    notifications: {
      muted: { type: Boolean, default: false },
      categories: {
        task_update: { type: Boolean, default: true },
        list_update: { type: Boolean, default: true },
        note_update: { type: Boolean, default: true },
        journal_update: { type: Boolean, default: true },
        crm_update: { type: Boolean, default: true },
        system_update: { type: Boolean, default: true }
      }
    }
  },
  activeId: {
    type: String,
    default: null
  },
  activeNoteId: {
    type: String,
    default: null
  },
  tab: {
    type: String,
    enum: ['lists', 'notes', 'crm', 'journal', 'habits', 'bookmarks'],
    default: 'lists'
  },
  lastSeen: {
    type: Date,
    default: Date.now
  },
  privacyPolicyAcceptedAt: {
    type: Date,
    default: null
  },
  privacyPolicyVersion: {
    type: String,
    default: null
  }
}, {
  timestamps: true
});

export const User = mongoose.model('User', userSchema);

