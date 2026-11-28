import mongoose from 'mongoose';

const linkSchema = new mongoose.Schema({
  id: { type: String, required: true },
  title: { type: String, default: '', trim: true },
  url: { type: String, required: true, trim: true }
}, { _id: false });

const widgetSchema = new mongoose.Schema({
  id: { type: String, required: true },
  title: { type: String, default: 'Untitled', trim: true },
  color: { type: String, default: '' },
  collapsed: { type: Boolean, default: false },
  links: [linkSchema]
}, { _id: false });

const bookmarkPageSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, default: 'Untitled', trim: true },
  ref: { type: String, default: null },
  widgets: [widgetSchema]
}, { _id: false });

const bookmarkSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
    index: true
  },
  pages: [bookmarkPageSchema],
  active: { type: String, default: '' }
}, {
  timestamps: true
});

export const Bookmark = mongoose.model('Bookmark', bookmarkSchema);
