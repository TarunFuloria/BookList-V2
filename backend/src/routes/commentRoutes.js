import express from 'express';
import {
  getListComments,
  addListComment,
  deleteListComment,
  getCommentCounts,
  markCommentsAsRead
} from '../controllers/commentController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

// Get comment counts across all lists
router.get('/comments/counts', getCommentCounts);

// Comments for a specific list
router.get('/:listId/comments', getListComments);
router.post('/:listId/comments', addListComment);
router.post('/:listId/comments/read', markCommentsAsRead);
router.delete('/:listId/comments/:commentId', deleteListComment);

export default router;
