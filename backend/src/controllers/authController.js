import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { List } from '../models/List.js';
import { Config } from '../models/Config.js';
import { PasswordResetOtp } from '../models/PasswordResetOtp.js';
import { EmailVerificationOtp } from '../models/EmailVerificationOtp.js';
import { ResetRequest } from '../models/ResetRequest.js';
import { sendPasswordResetOtpEmail, sendEmailVerificationOtpEmail } from '../services/emailService.js';
import { recordLog } from '../services/auditLogService.js';
import { Session } from '../models/Session.js';
import {
  getOnlineUsernames,
  getAllUsersPresence,
  terminateUserSessions,
  terminateSessionById,
  terminateOtherSessions,
  isSessionOnline,
  broadcastToAdmins
} from '../services/websocketService.js';

export const parseUserAgent = (ua = '') => {
  const u = String(ua).toLowerCase();
  let browser = 'Browser';
  if (u.includes('edg/')) browser = 'Edge';
  else if (u.includes('chrome/') || u.includes('crios/')) browser = 'Chrome';
  else if (u.includes('firefox/') || u.includes('fxios/')) browser = 'Firefox';
  else if (u.includes('safari/') && !u.includes('chrome')) browser = 'Safari';
  else if (u.includes('opera/') || u.includes('opr/')) browser = 'Opera';

  let os = 'Unknown OS';
  let deviceType = 'desktop';
  if (u.includes('iphone') || u.includes('ipod')) {
    os = 'iOS';
    deviceType = 'mobile';
  } else if (u.includes('ipad')) {
    os = 'iPadOS';
    deviceType = 'tablet';
  } else if (u.includes('android')) {
    os = 'Android';
    deviceType = u.includes('mobile') ? 'mobile' : 'tablet';
  } else if (u.includes('win')) {
    os = 'Windows';
  } else if (u.includes('macintosh') || u.includes('mac os')) {
    os = 'macOS';
  } else if (u.includes('linux')) {
    os = 'Linux';
  }

  return {
    browser,
    os,
    deviceType,
    label: `${browser} on ${os}`
  };
};

export const isLoopbackIp = (ip) => {
  if (!ip) return true;
  const s = String(ip).trim().toLowerCase().replace(/^::ffff:/, '');
  return s === '127.0.0.1' || s === '::1' || s === 'localhost' || s.startsWith('127.');
};

export const extractIp = (req) => {
  const clean = (val) => {
    if (!val || typeof val !== 'string') return '';
    return val.replace(/^::ffff:/, '').trim();
  };

  // 1. Cloudflare header
  const cfIp = clean(req.headers['cf-connecting-ip']);
  if (cfIp && !isLoopbackIp(cfIp)) return cfIp;

  // 2. Client-provided public IP (detected client-side via ipify)
  const clientPublicIp = clean(req.headers['x-client-public-ip'] || req.body?.clientPublicIp || req.query?.clientPublicIp);
  if (clientPublicIp && !isLoopbackIp(clientPublicIp)) return clientPublicIp;

  // 3. X-Real-IP (standard Nginx reverse proxy header)
  const realIp = clean(req.headers['x-real-ip']);
  if (realIp && !isLoopbackIp(realIp)) return realIp;

  // 4. X-Forwarded-For (comma-separated list of proxy hops)
  const xForwardedFor = req.headers['x-forwarded-for'];
  if (xForwardedFor) {
    const parts = xForwardedFor.split(',').map(p => clean(p)).filter(Boolean);
    const nonLoopback = parts.find(p => !isLoopbackIp(p));
    if (nonLoopback) return nonLoopback;
    if (parts.length > 0) return parts[0];
  }

  // 5. True-Client-IP / X-Client-IP
  const trueClient = clean(req.headers['true-client-ip'] || req.headers['x-client-ip']);
  if (trueClient && !isLoopbackIp(trueClient)) return trueClient;

  // 6. Express req.ip
  const reqIp = clean(req.ip);
  if (reqIp && !isLoopbackIp(reqIp)) return reqIp;

  // 7. Socket remoteAddress
  const socketIp = clean(req.socket?.remoteAddress || req.connection?.remoteAddress);
  if (socketIp && !isLoopbackIp(socketIp)) return socketIp;

  return clientPublicIp || reqIp || socketIp || '';
};

const generateToken = (id, sessionId = null, tokenVersion = 0) => {
  return jwt.sign({ id, sessionId, tokenVersion }, process.env.JWT_SECRET || 'mydeepwork_secret', {
    expiresIn: '30d'
  });
};

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const maskEmail = (email) => {
  if (!email || !email.includes('@')) return email || '';
  const [user, domain] = email.split('@');
  if (user.length <= 2) return `${user[0]}*@${domain}`;
  return `${user.slice(0, 2)}${'*'.repeat(Math.max(1, user.length - 3))}${user.slice(-1)}@${domain}`;
};

// Seed default lists for a brand-new user
const seedStarterBoard = async (userId) => {
  const t = s => ({ id: uid(), text: s, done: false, starred: false });
  const l1 = {
    userId,
    id: uid(),
    name: "Project Links",
    starred: false,
    order: 0,
    todos: [t("Live Tracker Link"), t("Online Project File Link"), t("Presentation Deck Link")]
  };
  const l2 = {
    userId,
    id: uid(),
    name: "This Week",
    starred: false,
    order: 1,
    todos: [t("Confirm venue walkthrough"), t("Send vendor shortlist")]
  };
  const l3 = {
    userId,
    id: uid(),
    name: "Ideas",
    starred: false,
    order: 2,
    todos: []
  };

  const created = await List.insertMany([l1, l2, l3]);
  return {
    lists: created.map(l => ({ id: l.id, name: l.name, starred: l.starred, todos: l.todos })),
    activeId: created[0].id
  };
};

export const pinLogin = async (req, res) => {
  try {
    const { name, pin } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Name is required.' });
    }
    if (!pin || !/^\d{4}$/.test(pin.trim())) {
      return res.status(400).json({ message: 'PIN must be exactly 4 digits.' });
    }

    const trimmedName = name.trim();
    const username = trimmedName.toLowerCase();

    // Check if system requires team login
    const config = await Config.findOne({ key: 'app' });
    if (config?.requireLogin) {
      const existing = await User.findOne({ username });
      if (!existing || existing.role !== 'admin') {
        return res.status(403).json({
          message: 'Sign-in is required. Please use your team username and password.'
        });
      }
    }

    let user = await User.findOne({ username });

    if (user) {
      if (user.authType === 'pin' && user.pinHash) {
        const isMatch = await bcrypt.compare(pin.trim(), user.pinHash);
        if (!isMatch) {
          return res.status(400).json({ message: "That PIN doesn't match this name. Try again." });
        }
      } else if (user.authType === 'password') {
        return res.status(400).json({
          message: 'This account uses a password. Please sign in with the team login form.'
        });
      }

      user.lastSeen = new Date();
      await user.save();
    } else {
      // Create new user with PIN
      const salt = await bcrypt.genSalt(10);
      const pinHash = await bcrypt.hash(pin.trim(), salt);

      // Make first user admin automatically
      const userCount = await User.countDocuments();
      user = await User.create({
        username,
        name: trimmedName,
        authType: 'pin',
        pinHash,
        role: userCount === 0 ? 'admin' : 'member',
        status: 'active'
      });

      // Seed starter lists
      const seeded = await seedStarterBoard(user._id);
      user.activeId = seeded.activeId;
      await user.save();
    }

    const sessionId = `sess_${uid()}_${Date.now().toString(36)}`;
    const parsedDevice = parseUserAgent(req.headers['user-agent'] || '');
    const clientIp = extractIp(req);

    await Session.create({
      userId: user._id,
      username: user.username,
      sessionId,
      userAgent: req.headers['user-agent'] || '',
      ip: clientIp,
      device: parsedDevice,
      lastActive: new Date()
    }).catch(err => console.error('Error creating session record:', err));

    const token = generateToken(user._id, sessionId, user.tokenVersion || 0);

    res.json({
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email || '',
        name: user.name,
        role: user.role,
        authType: user.authType,
        hasPin: Boolean(user.pinHash),
        hasPassword: Boolean(user.passwordHash),
        crm: !!user.crm,
        photo: user.photo,
        prefs: user.prefs,
        activeId: user.activeId,
        activeNoteId: user.activeNoteId,
        tab: user.tab,
        privacyPolicyAcceptedAt: user.privacyPolicyAcceptedAt || null
      }
    });
  } catch (err) {
    console.error('pinLogin error:', err);
    res.status(500).json({ message: 'Server error during sign in.' });
  }
};

export const teamLogin = async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: 'Username and password are required.' });
    }

    const u = username.trim().toLowerCase();
    const user = await User.findOne({
      $or: [
        { username: u },
        { email: u }
      ]
    });

    if (!user || (!user.passwordHash && !user.pinHash)) {
      return res.status(400).json({ message: "That username and password don't match. Check them and try again." });
    }

    // Verify password or PIN
    let isMatch = false;
    if (user.passwordHash) {
      isMatch = await bcrypt.compare(password, user.passwordHash);
    } else if (user.pinHash) {
      isMatch = await bcrypt.compare(password, user.pinHash);
    }

    if (!isMatch) {
      return res.status(400).json({ message: "That username and password don't match. Check them and try again." });
    }

    if (user.status !== 'active') {
      return res.status(403).json({ message: 'Your account is turned off. Ask your admin to turn it back on.' });
    }

    user.lastSeen = new Date();
    await user.save();

    const sessionId = `sess_${uid()}_${Date.now().toString(36)}`;
    const parsedDevice = parseUserAgent(req.headers['user-agent'] || '');
    const clientIp = extractIp(req);

    await Session.create({
      userId: user._id,
      username: user.username,
      sessionId,
      userAgent: req.headers['user-agent'] || '',
      ip: clientIp,
      device: parsedDevice,
      lastActive: new Date()
    }).catch(err => console.error('Error creating session record:', err));

    const token = generateToken(user._id, sessionId, user.tokenVersion || 0);

    res.json({
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email || '',
        name: user.name,
        role: user.role,
        authType: user.authType,
        hasPin: Boolean(user.pinHash),
        hasPassword: Boolean(user.passwordHash),
        crm: !!user.crm,
        photo: user.photo,
        prefs: user.prefs,
        activeId: user.activeId,
        activeNoteId: user.activeNoteId,
        tab: user.tab,
        privacyPolicyAcceptedAt: user.privacyPolicyAcceptedAt || null
      }
    });
  } catch (err) {
    console.error('teamLogin error:', err);
    res.status(500).json({ message: 'Server error during team sign in.' });
  }
};

export const getMe = async (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      username: req.user.username,
      email: req.user.email || '',
      name: req.user.name,
      role: req.user.role,
      authType: req.user.authType,
      hasPin: Boolean(req.user.pinHash),
      hasPassword: Boolean(req.user.passwordHash),
      crm: !!req.user.crm,
      photo: req.user.photo,
      prefs: req.user.prefs,
      activeId: req.user.activeId,
      activeNoteId: req.user.activeNoteId,
      tab: req.user.tab,
      privacyPolicyAcceptedAt: req.user.privacyPolicyAcceptedAt || null
    }
  });
};

export const acceptPrivacyPolicy = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    user.privacyPolicyAcceptedAt = new Date();
    user.privacyPolicyVersion = req.body?.version || '2023-dpdp-v1';
    await user.save();

    res.json({
      success: true,
      message: 'Privacy policy accepted.',
      privacyPolicyAcceptedAt: user.privacyPolicyAcceptedAt,
      privacyPolicyVersion: user.privacyPolicyVersion
    });
  } catch (err) {
    console.error('acceptPrivacyPolicy error:', err);
    res.status(500).json({ message: 'Error saving privacy policy acceptance.' });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    const { name, email, photo, prefs, activeId, activeNoteId, tab } = req.body;

    if (name) user.name = name.trim();
    if (email !== undefined) {
      const e = (email || '').trim().toLowerCase();
      const currentEmail = (user.email || '').trim().toLowerCase();
      if (e && e !== currentEmail) {
        return res.status(400).json({
          message: 'Adding or changing your recovery email requires OTP verification.'
        });
      }
      if (!e && currentEmail) {
        user.email = null;
      }
    }
    if (photo !== undefined) user.photo = photo;
    if (prefs && typeof prefs === 'object') {
      if (!user.prefs) user.prefs = {};
      if (prefs.accent !== undefined) user.prefs.accent = String(prefs.accent);
      if (prefs.theme !== undefined) user.prefs.theme = String(prefs.theme);
      if (prefs.collapsed !== undefined) user.prefs.collapsed = Boolean(prefs.collapsed);
      if (prefs.sidebarWidth !== undefined) user.prefs.sidebarWidth = Number(prefs.sidebarWidth);
      if (prefs.notifications && typeof prefs.notifications === 'object') {
        if (!user.prefs.notifications) user.prefs.notifications = {};
        if (prefs.notifications.muted !== undefined) {
          user.prefs.notifications.muted = Boolean(prefs.notifications.muted);
        }
        if (prefs.notifications.categories && typeof prefs.notifications.categories === 'object') {
          if (!user.prefs.notifications.categories) user.prefs.notifications.categories = {};
          Object.assign(user.prefs.notifications.categories, prefs.notifications.categories);
        }
      }
      user.markModified('prefs');
    }
    if (activeId !== undefined) user.activeId = activeId;
    if (activeNoteId !== undefined) user.activeNoteId = activeNoteId;
    if (tab && ['lists', 'notes', 'crm', 'journal', 'habits', 'bookmarks'].includes(tab)) user.tab = tab;

    await user.save();

    res.json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email || '',
        name: user.name,
        role: user.role,
        authType: user.authType,
        hasPin: Boolean(user.pinHash),
        hasPassword: Boolean(user.passwordHash),
        crm: !!user.crm,
        photo: user.photo,
        prefs: user.prefs,
        activeId: user.activeId,
        activeNoteId: user.activeNoteId,
        tab: user.tab,
        privacyPolicyAcceptedAt: user.privacyPolicyAcceptedAt || null
      }
    });
  } catch (err) {
    console.error('updateProfile error:', err);
    res.status(500).json({ message: 'Server error updating profile.' });
  }
};

/**
 * Request OTP verification code for forgotten password or PIN via SMTP
 */
export const requestPasswordResetOtp = async (req, res) => {
  try {
    const { identifier } = req.body;
    if (!identifier || !identifier.trim()) {
      return res.status(400).json({ message: 'Please enter your name, username, or registered email.' });
    }

    const cleanId = identifier.trim().toLowerCase();
    const safeRegex = cleanId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const user = await User.findOne({
      $or: [
        { username: cleanId },
        { email: cleanId },
        { name: new RegExp(`^${safeRegex}$`, 'i') }
      ]
    });

    if (!user) {
      return res.status(404).json({ message: 'No account found matching that name, username, or email.' });
    }

    if (user.status !== 'active') {
      return res.status(403).json({ message: 'This account has been deactivated. Please contact your administrator.' });
    }

    if (!user.email || !user.email.includes('@')) {
      const idLabel = user.name || `@${user.username}`;
      return res.json({
        success: true,
        hasEmail: false,
        username: user.username,
        name: user.name,
        authType: user.authType || 'password',
        message: `No recovery email address is linked to account "${idLabel}". Please submit a reset request to your administrator.`
      });
    }

    // Rate-limit: 1 request per 60 seconds
    const recentOtp = await PasswordResetOtp.findOne({
      userId: user._id,
      createdAt: { $gte: new Date(Date.now() - 60 * 1000) }
    });
    if (recentOtp) {
      return res.status(429).json({
        message: 'A verification code was already sent recently. Please wait a minute before requesting another code.'
      });
    }

    // Generate cryptographically secure 6-digit numeric OTP
    const rawOtp = crypto.randomInt(100000, 1000000).toString();
    const salt = await bcrypt.genSalt(10);
    const otpHash = await bcrypt.hash(rawOtp, salt);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Clear previous OTPs and record new one
    await PasswordResetOtp.deleteMany({ userId: user._id });
    await PasswordResetOtp.create({
      userId: user._id,
      username: user.username,
      email: user.email,
      otpHash,
      expiresAt,
      attempts: 0
    });

    // Email users reset PASSWORD on the place of PIN
    const isEmailUser = Boolean(user.email && user.email.includes('@'));
    const targetAuthType = isEmailUser ? 'password' : (user.authType || 'password');

    // Send email via configured ZeptoMail / SMTP
    await sendPasswordResetOtpEmail({
      toEmail: user.email,
      userName: user.name || user.username,
      otpCode: rawOtp,
      minutesValid: 10,
      isPin: targetAuthType === 'pin'
    });

    const masked = maskEmail(user.email);
    res.json({
      success: true,
      hasEmail: true,
      message: `A 6-digit verification code has been sent to ${masked}.`,
      username: user.username,
      name: user.name,
      authType: targetAuthType,
      email: masked
    });
  } catch (err) {
    console.error('requestPasswordResetOtp error:', err);
    res.status(500).json({
      message: err.message || 'Error sending verification code. Please check SMTP settings or try again.'
    });
  }
};

/**
 * Verify OTP and reset password or PIN
 */
export const verifyPasswordResetOtp = async (req, res) => {
  try {
    const { username, otp, newPassword, newPin } = req.body;

    if (!username || !otp || (!newPassword && !newPin)) {
      return res.status(400).json({ message: 'Username, OTP verification code, and new credentials are required.' });
    }

    const cleanUser = username.trim().toLowerCase();
    const cleanOtp = String(otp).trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({ message: 'Verification code must be exactly 6 digits.' });
    }

    const user = await User.findOne({
      $or: [
        { username: cleanUser },
        { email: cleanUser }
      ]
    });
    if (!user) {
      return res.status(404).json({ message: 'Account not found.' });
    }

    // Determine reset credential: if newPassword provided, reset password; if newPin only, reset PIN
    const isPinReset = Boolean(newPin && !newPassword);

    if (isPinReset) {
      const pinValue = String(newPin).trim();
      if (!/^\d{4}$/.test(pinValue)) {
        return res.status(400).json({ message: 'PIN must be exactly 4 digits.' });
      }
    } else {
      if ((newPassword || '').length < 8) {
        return res.status(400).json({ message: 'New password must be at least 8 characters long.' });
      }
    }

    const otpDoc = await PasswordResetOtp.findOne({
      userId: user._id,
      expiresAt: { $gt: new Date() }
    });

    if (!otpDoc) {
      return res.status(400).json({
        message: 'Verification code has expired or is invalid. Please request a new code.'
      });
    }

    if (otpDoc.attempts >= 5) {
      await PasswordResetOtp.deleteOne({ _id: otpDoc._id });
      return res.status(400).json({
        message: 'Too many incorrect attempts. For security, please request a new verification code.'
      });
    }

    const isMatch = await bcrypt.compare(cleanOtp, otpDoc.otpHash);
    if (!isMatch) {
      otpDoc.attempts += 1;
      await otpDoc.save();
      const remaining = 5 - otpDoc.attempts;
      return res.status(400).json({
        message: `Invalid verification code. ${remaining > 0 ? `${remaining} attempt${remaining > 1 ? 's' : ''} remaining.` : 'Please request a new code.'}`
      });
    }

    // Set new PIN or password
    const salt = await bcrypt.genSalt(10);
    if (isPinReset) {
      const pinValue = String(newPin || newPassword).trim();
      user.pinHash = await bcrypt.hash(pinValue, salt);
      user.authType = 'pin';
    } else {
      user.passwordHash = await bcrypt.hash(newPassword, salt);
      user.authType = 'password';
    }
    // Invalidate all existing sessions across all devices
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    // Purge all session documents
    await Session.deleteMany({ userId: user._id }).catch(() => {});

    // Terminate any active WebSocket sessions for this user
    terminateUserSessions(user.username);

    // Clean up OTPs
    await PasswordResetOtp.deleteMany({ userId: user._id });

    // Record audit log
    await recordLog({
      action: isPinReset ? 'reset_pin_otp' : 'reset_password_otp',
      category: 'auth',
      actor: { username: user.username, name: user.name, role: user.role },
      details: `${isPinReset ? '4-digit PIN' : 'Password'} reset via email OTP for @${user.username}. All other sessions terminated.`,
      targetId: user.username,
      targetType: 'user',
      canUndo: false
    });

    res.json({
      success: true,
      authType: isPinReset ? 'pin' : 'password',
      username: user.username,
      name: user.name,
      message: `${isPinReset ? 'PIN' : 'Password'} reset successfully! All other active sessions have been terminated. You can now sign in with your new ${isPinReset ? 'PIN' : 'password'}.`
    });
  } catch (err) {
    console.error('verifyPasswordResetOtp error:', err);
    res.status(500).json({ message: err.message || 'Error resetting credentials.' });
  }
};

/* ============================================================
   Contact Admin Reset Request
   ============================================================ */
export const submitResetRequest = async (req, res) => {
  try {
    const { identifier, email, type = 'pin', note } = req.body;
    if (!identifier || !identifier.trim()) {
      return res.status(400).json({ message: 'Name or username is required.' });
    }
    if (!email || !email.trim()) {
      return res.status(400).json({ message: 'Email address is required.' });
    }

    const cleanId = identifier.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }

    const safeRegex = cleanId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const user = await User.findOne({
      $or: [
        { username: cleanId.toLowerCase() },
        { email: cleanEmail },
        { name: new RegExp(`^${safeRegex}$`, 'i') }
      ]
    });

    if (user && user.email) {
      return res.status(400).json({
        hasEmail: true,
        message: 'This account already has a registered recovery email. Please use the Forgot Password OTP verification to reset your credentials directly.'
      });
    }

    const requestDoc = await ResetRequest.create({
      user: user ? user._id : null,
      identifier: cleanId,
      username: user ? user.username : cleanId.toLowerCase().replace(/[^a-z0-9._-]/g, ''),
      name: user ? user.name : cleanId,
      email: cleanEmail,
      type: type === 'password' ? 'password' : 'pin',
      note: (note || '').trim(),
      status: 'pending'
    });

    try {
      broadcastToAdmins({
        type: 'admin:reset_requests_updated',
        requestId: requestDoc._id,
        status: 'pending'
      });
    } catch {}

    res.json({
      success: true,
      message: 'Your reset request has been submitted to the administrator.',
      id: requestDoc._id
    });
  } catch (err) {
    console.error('submitResetRequest error:', err);
    res.status(500).json({ message: err.message || 'Error submitting reset query.' });
  }
};

export const getPresence = async (req, res) => {
  try {
    // Available to all authenticated users (not admin-only)
    const users = await getAllUsersPresence();
    res.json({
      onlineUsers: getOnlineUsernames(),
      users
    });
  } catch (err) {
    console.error('getPresence error:', err);
    res.status(500).json({ message: 'Error fetching presence info.' });
  }
};

export const requestEmailVerificationOtp = async (req, res) => {
  try {
    const { newEmail } = req.body;
    if (!newEmail || !newEmail.trim()) {
      return res.status(400).json({ message: 'Please enter an email address.' });
    }
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }

    if (req.user.email && req.user.email.toLowerCase() === cleanEmail) {
      return res.status(400).json({ message: 'This is already your registered email.' });
    }

    // Check if email already registered to another account
    const existing = await User.findOne({
      email: cleanEmail,
      _id: { $ne: req.user._id }
    });
    if (existing) {
      return res.status(400).json({ message: 'This email address is already registered to another account.' });
    }

    // Rate-limit: 1 per 60 seconds
    const recent = await EmailVerificationOtp.findOne({
      userId: req.user._id,
      createdAt: { $gte: new Date(Date.now() - 60 * 1000) }
    });
    if (recent) {
      return res.status(429).json({ message: 'A verification code was already sent recently. Please wait a minute before requesting another code.' });
    }

    const rawOtp = crypto.randomInt(100000, 1000000).toString();
    const salt = await bcrypt.genSalt(10);
    const otpHash = await bcrypt.hash(rawOtp, salt);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await EmailVerificationOtp.deleteMany({ userId: req.user._id });
    await EmailVerificationOtp.create({
      userId: req.user._id,
      newEmail: cleanEmail,
      otpHash,
      expiresAt,
      attempts: 0
    });

    await sendEmailVerificationOtpEmail({
      toEmail: cleanEmail,
      userName: req.user.name || req.user.username,
      otpCode: rawOtp,
      minutesValid: 10
    });

    res.json({
      success: true,
      message: `A 6-digit verification code has been sent to ${cleanEmail}.`
    });
  } catch (err) {
    console.error('requestEmailVerificationOtp error:', err);
    res.status(500).json({ message: err.message || 'Error sending verification code.' });
  }
};

export const verifyEmailOtp = async (req, res) => {
  try {
    const { newEmail, otp } = req.body;
    if (!newEmail || !otp) {
      return res.status(400).json({ message: 'Email and verification code are required.' });
    }
    const cleanEmail = newEmail.trim().toLowerCase();
    const cleanOtp = String(otp).trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({ message: 'Please enter the full 6-digit verification code.' });
    }

    const record = await EmailVerificationOtp.findOne({
      userId: req.user._id,
      newEmail: cleanEmail
    }).sort({ createdAt: -1 });

    if (!record) {
      return res.status(400).json({ message: 'No pending verification code found for this email. Please request a new code.' });
    }

    if (record.expiresAt < new Date()) {
      await EmailVerificationOtp.deleteMany({ userId: req.user._id });
      return res.status(400).json({ message: 'Verification code has expired. Please request a new code.' });
    }

    if (record.attempts >= 5) {
      await EmailVerificationOtp.deleteMany({ userId: req.user._id });
      return res.status(429).json({ message: 'Too many incorrect attempts. Please request a new code.' });
    }

    const isMatch = await bcrypt.compare(cleanOtp, record.otpHash);
    if (!isMatch) {
      record.attempts += 1;
      await record.save();
      return res.status(400).json({ message: `Incorrect verification code. ${5 - record.attempts} attempts remaining.` });
    }

    // Double-check collision
    const existing = await User.findOne({
      email: cleanEmail,
      _id: { $ne: req.user._id }
    });
    if (existing) {
      return res.status(400).json({ message: 'This email is already in use by another account.' });
    }

    const user = await User.findById(req.user._id);
    user.email = cleanEmail;
    await user.save();

    await EmailVerificationOtp.deleteMany({ userId: req.user._id });

    res.json({
      success: true,
      message: 'Recovery email verified and updated successfully.',
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        name: user.name,
        role: user.role,
        authType: user.authType,
        hasPin: Boolean(user.pinHash),
        hasPassword: Boolean(user.passwordHash),
        crm: !!user.crm,
        photo: user.photo,
        prefs: user.prefs,
        activeId: user.activeId,
        activeNoteId: user.activeNoteId,
        tab: user.tab
      }
    });
  } catch (err) {
    console.error('verifyEmailOtp error:', err);
    res.status(500).json({ message: err.message || 'Error verifying email.' });
  }
};

export const changePassword = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    const { currentPassword, newPassword, isPin } = req.body;

    if (!currentPassword) {
      return res.status(400).json({ message: 'Current password or PIN is required.' });
    }

    // Verify current credential
    let isMatch = false;
    if (user.passwordHash) {
      isMatch = await bcrypt.compare(String(currentPassword), user.passwordHash);
    }
    if (!isMatch && user.pinHash) {
      isMatch = await bcrypt.compare(String(currentPassword).trim(), user.pinHash);
    }

    if (!isMatch) {
      return res.status(400).json({ message: 'Incorrect current password or PIN.' });
    }

    const salt = await bcrypt.genSalt(10);
    if (isPin) {
      const cleanPin = String(newPassword).trim();
      if (!/^\d{4}$/.test(cleanPin)) {
        return res.status(400).json({ message: 'New PIN must be exactly 4 digits.' });
      }
      user.pinHash = await bcrypt.hash(cleanPin, salt);
      if (!user.passwordHash) {
        user.authType = 'pin';
      }
    } else {
      const cleanPw = String(newPassword || '');
      if (cleanPw.length < 8) {
        return res.status(400).json({ message: 'New password must be at least 8 characters long.' });
      }
      user.passwordHash = await bcrypt.hash(cleanPw, salt);
      user.authType = 'password';
    }

    // Invalidate all existing sessions across other devices
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    // Terminate other active sockets
    terminateUserSessions(user.username);

    // Delete other sessions from database
    const currentSessionId = req.sessionId;
    if (currentSessionId) {
      await Session.deleteMany({ userId: user._id, sessionId: { $ne: currentSessionId } }).catch(() => {});
    } else {
      await Session.deleteMany({ userId: user._id }).catch(() => {});
    }

    // Generate a new fresh sessionId for this device
    const newSessionId = `sess_${uid()}_${Date.now().toString(36)}`;
    const parsedDevice = parseUserAgent(req.headers['user-agent'] || '');
    const clientIp = extractIp(req);

    await Session.create({
      userId: user._id,
      username: user.username,
      sessionId: newSessionId,
      userAgent: req.headers['user-agent'] || '',
      ip: clientIp,
      device: parsedDevice,
      lastActive: new Date()
    }).catch(() => {});

    // Generate a fresh token for this device with the updated tokenVersion and newSessionId
    const token = generateToken(user._id, newSessionId, user.tokenVersion);

    await recordLog({
      action: 'change_password',
      category: 'auth',
      actor: { username: user.username, name: user.name, role: user.role },
      details: `User @${user.username} changed ${isPin ? 'PIN' : 'password'}. All other sessions terminated.`,
      targetId: user.username,
      targetType: 'user',
      canUndo: false
    });

    res.json({
      success: true,
      message: `${isPin ? 'PIN' : 'Password'} changed successfully! All other active sessions have been terminated.`,
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        name: user.name,
        role: user.role,
        authType: user.authType,
        crm: !!user.crm,
        photo: user.photo,
        prefs: user.prefs,
        activeId: user.activeId,
        activeNoteId: user.activeNoteId,
        tab: user.tab
      }
    });
  } catch (err) {
    console.error('changePassword error:', err);
    res.status(500).json({ message: 'Error changing password.' });
  }
};

export const getSessions = async (req, res) => {
  try {
    const cleanIp = (ip) => (ip || '').replace(/^::ffff:/, '').trim();
    const clientIp = extractIp(req);
    const clientUa = req.headers['user-agent'] || '';

    let sessions = await Session.find({ userId: req.user._id }).sort({ lastActive: -1 }).lean();

    let currentSessionId = req.sessionId;

    if (currentSessionId) {
      // If current session isn't in database yet, create it so user can see it
      if (!sessions.some(s => s.sessionId === currentSessionId)) {
        const parsedDevice = parseUserAgent(clientUa);
        try {
          const created = await Session.create({
            userId: req.user._id,
            username: req.user.username,
            sessionId: currentSessionId,
            userAgent: clientUa,
            ip: clientIp,
            device: parsedDevice,
            lastActive: new Date()
          });
          sessions.unshift(created.toObject());
        } catch {}
      }
    } else {
      // Legacy token or token without sessionId:
      // Check if there is an existing session matching this client's User-Agent
      const match = sessions.find(s => s.userAgent === clientUa) || (sessions.length === 1 ? sessions[0] : null);
      if (match) {
        currentSessionId = match.sessionId;
      } else {
        // No match found or no sessions at all - create a session entry for this current client
        const fallbackId = `sess_${uid()}_${Date.now().toString(36)}`;
        const parsedDevice = parseUserAgent(clientUa);
        try {
          const created = await Session.create({
            userId: req.user._id,
            username: req.user.username,
            sessionId: fallbackId,
            userAgent: clientUa,
            ip: clientIp,
            device: parsedDevice,
            lastActive: new Date()
          });
          currentSessionId = fallbackId;
          sessions.unshift(created.toObject());
        } catch {}
      }
    }

    // Fallback: if there is only 1 session, it MUST be the current session
    if (!currentSessionId && sessions.length > 0) {
      currentSessionId = sessions[0].sessionId;
    }

    // If current session has loopback or empty IP, but we now detected real client IP, update database
    if (currentSessionId && clientIp && !isLoopbackIp(clientIp)) {
      const currentDoc = sessions.find(s => s.sessionId === currentSessionId);
      if (currentDoc && (isLoopbackIp(currentDoc.ip) || currentDoc.ip !== clientIp)) {
        currentDoc.ip = clientIp;
        Session.updateOne({ _id: currentDoc._id }, { $set: { ip: clientIp, lastActive: new Date() } }).catch(() => {});
      }
    }

    const enriched = sessions.map(s => {
      const isCurrent = currentSessionId ? s.sessionId === currentSessionId : (sessions.length === 1);
      const rawIp = cleanIp(s.ip);
      const effectiveIp = (isCurrent && isLoopbackIp(rawIp) && clientIp && !isLoopbackIp(clientIp))
        ? clientIp
        : rawIp;

      return {
        id: s._id,
        sessionId: s.sessionId,
        device: s.device || { browser: 'Browser', os: 'Device', deviceType: 'desktop', label: 'Web Browser' },
        ip: effectiveIp,
        lastActive: s.lastActive,
        createdAt: s.createdAt,
        isCurrent,
        isOnline: isCurrent || isSessionOnline(s.sessionId)
      };
    });

    // Ensure current device is first
    enriched.sort((a, b) => (b.isCurrent ? 1 : 0) - (a.isCurrent ? 1 : 0));

    res.json({
      sessions: enriched,
      total: enriched.length,
      currentSessionId: currentSessionId || null,
      clientIp: clientIp || null
    });
  } catch (err) {
    console.error('getSessions error:', err);
    res.status(500).json({ message: 'Error retrieving active sessions.' });
  }
};

export const terminateSession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!sessionId) return res.status(400).json({ message: 'Session ID is required.' });

    if (sessionId === req.sessionId) {
      return res.status(400).json({ message: 'To log out of this device, please use the regular Sign Out option.' });
    }

    const sessionDoc = await Session.findOneAndDelete({ sessionId, userId: req.user._id });
    if (!sessionDoc) {
      return res.status(404).json({ message: 'Session not found or already terminated.' });
    }

    terminateSessionById(req.user.username, sessionId);

    await recordLog({
      action: 'terminate_session',
      category: 'auth',
      actor: req.user,
      details: `Terminated session on ${sessionDoc.device?.label || 'device'} (${sessionId})`,
      targetId: req.user.username,
      targetType: 'session',
      canUndo: false
    });

    res.json({ success: true, message: 'Session logged out successfully.' });
  } catch (err) {
    console.error('terminateSession error:', err);
    res.status(500).json({ message: 'Error terminating session.' });
  }
};

export const terminateOtherSessionsController = async (req, res) => {
  try {
    let currentSessionId = req.sessionId;
    if (!currentSessionId) {
      const clientUa = req.headers['user-agent'] || '';
      const match = await Session.findOne({ userId: req.user._id, userAgent: clientUa }).sort({ lastActive: -1 });
      if (match) {
        currentSessionId = match.sessionId;
      } else {
        const latest = await Session.findOne({ userId: req.user._id }).sort({ lastActive: -1 });
        if (latest) currentSessionId = latest.sessionId;
      }
    }

    const filter = { userId: req.user._id };
    if (currentSessionId) {
      filter.sessionId = { $ne: currentSessionId };
    }

    const result = await Session.deleteMany(filter);
    terminateOtherSessions(req.user.username, currentSessionId);

    await recordLog({
      action: 'terminate_other_sessions',
      category: 'auth',
      actor: req.user,
      details: `Terminated ${result.deletedCount || 0} other active sessions for @${req.user.username}`,
      targetId: req.user.username,
      targetType: 'user',
      canUndo: false
    });

    res.json({
      success: true,
      deletedCount: result.deletedCount || 0,
      message: `Successfully logged out of ${result.deletedCount || 0} other device${result.deletedCount === 1 ? '' : 's'}.`
    });
  } catch (err) {
    console.error('terminateOtherSessions error:', err);
    res.status(500).json({ message: 'Error terminating other sessions.' });
  }
};



