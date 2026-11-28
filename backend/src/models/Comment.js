import mongoose from 'mongoose';

const commentSchema = new mongoose.Schema({
  listId: {
    type: String,
    required: true,
    index: true
  },
  sid: {
    type: String,
    default: null,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  authorName: {
    type: String,
    required: true,
    trim: true
  },
  authorUsername: {
    type: String,
    required: true,
    trim: true
  },
  authorPhoto: {
    type: String,
    default: null
  },
  text: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000
  },
  readBy: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }]
}, {
  timestamps: true
});

commentSchema.index({ listId: 1, createdAt: 1 });
commentSchema.index({ sid: 1, createdAt: 1 });
commentSchema.index({ listId: 1, readBy: 1 });

export const Comment = mongoose.model('Comment', commentSchema);
