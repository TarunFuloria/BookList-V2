import express from 'express';
import {
  handleChatMessage,
  streamChatMessage,
  getChatStatus,
  getChatFaqs,
  getChatSuggestions
} from '../controllers/chatController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.post('/message', handleChatMessage);
router.post('/stream', streamChatMessage);
router.get('/status', getChatStatus);
router.get('/faqs', getChatFaqs);
router.get('/suggestions', getChatSuggestions);

export default router;
