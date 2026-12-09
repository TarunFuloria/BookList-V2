import express from 'express';
import { protect } from '../middleware/auth.js';
import { getHabits, saveHabits, toggleHabitTick } from '../controllers/habitController.js';

const router = express.Router();

router.use(protect);

router.get('/', getHabits);
router.put('/', saveHabits);
router.post('/toggle', toggleHabitTick);

export default router;
