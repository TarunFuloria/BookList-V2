import mongoose from 'mongoose';

const habitItemSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
    trim: true,
    maxlength: 30
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 60,
    default: 'Habit'
  },
  emoji: {
    type: String,
    default: '✅',
    maxlength: 16
  },
  days: {
    type: [Number],
    default: [0, 1, 2, 3, 4, 5, 6]
  },
  created: {
    type: String,
    required: true
  }
}, { _id: false });

const habitBoardSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
    index: true
  },
  habits: {
    type: [habitItemSchema],
    default: []
  },
  log: {
    type: Map,
    of: [String],
    default: {}
  }
}, {
  timestamps: true
});

export const Habit = mongoose.model('Habit', habitBoardSchema);
