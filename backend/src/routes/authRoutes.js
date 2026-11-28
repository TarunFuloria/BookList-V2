import express from 'express';
import {
  pinLogin,
  teamLogin,
  getMe,
  updateProfile,
  acceptPrivacyPolicy,
  requestPasswordResetOtp,
  verifyPasswordResetOtp,
  submitResetRequest,
  getPresence,
  requestEmailVerificationOtp,
  verifyEmailOtp,
  changePassword,
  getSessions,
  terminateSession,
  terminateOtherSessionsController
} from '../controllers/authController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

router.post('/pin-login', pinLogin);
router.post('/team-login', teamLogin);
router.post('/reset-request', submitResetRequest);
router.post('/forgot-password/request-otp', requestPasswordResetOtp);
router.post('/forgot-password/verify-otp', verifyPasswordResetOtp);
router.post('/email/request-otp', protect, requestEmailVerificationOtp);
router.post('/email/verify-otp', protect, verifyEmailOtp);
router.post('/change-password', protect, changePassword);
router.get('/sessions', protect, getSessions);
router.delete('/sessions/:sessionId', protect, terminateSession);
router.post('/sessions/terminate-others', protect, terminateOtherSessionsController);
router.get('/me', protect, getMe);
router.get('/presence', protect, getPresence); // Available to all authenticated users
router.put('/profile', protect, updateProfile);
router.post('/accept-privacy', protect, acceptPrivacyPolicy);

export default router;

