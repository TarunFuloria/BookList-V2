import mongoose from 'mongoose';

const configSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true,
    default: 'app'
  },
  requireLogin: {
    type: Boolean,
    default: false
  },
  backupConfig: {
    autoBackupEnabled: {
      type: Boolean,
      default: true
    },
    intervalHours: {
      type: Number,
      default: 24
    },
    lastAutoBackup: {
      type: Date,
      default: null
    }
  },
  smtpConfig: {
    host: { type: String, default: '' },
    port: { type: Number, default: 587 },
    secure: { type: Boolean, default: false },
    user: { type: String, default: '' },
    pass: { type: String, default: '' },
    from: { type: String, default: '' }
  },
  firebaseConfig: {
    enabled: { type: Boolean, default: false },
    projectId: { type: String, default: '' },
    clientEmail: { type: String, default: '' },
    privateKey: { type: String, default: '' },
    apiKey: { type: String, default: '' },
    authDomain: { type: String, default: '' },
    storageBucket: { type: String, default: '' },
    messagingSenderId: { type: String, default: '' },
    appId: { type: String, default: '' },
    vapidKey: { type: String, default: '' }
  }
}, {
  timestamps: true
});

export const Config = mongoose.model('Config', configSchema);
