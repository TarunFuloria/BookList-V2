import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { extractIp, isLoopbackIp } from '../controllers/authController.js';
import { isMcpTokenPayload } from '../mcp/tokens.js';

export const protect = async (req, res, next) => {
  let token = null;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ message: 'Authentication required. No token provided.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'mydeepwork_secret');
    // MCP connector tokens only work on /api/mcp, never as an app session.
    if (isMcpTokenPayload(decoded)) {
      return res.status(401).json({ message: 'Invalid or expired session token.' });
    }
    const user = await User.findById(decoded.id).select('-pinHash -passwordHash');

    if (!user) {
      return res.status(401).json({ message: 'Account not found. Please sign in again.' });
    }

    if (user.status !== 'active') {
      return res.status(403).json({ message: 'Your account has been turned off. Contact your admin.' });
    }

    const userTokenVersion = user.tokenVersion || 0;
    const tokenVersion = decoded.tokenVersion || 0;
    if (tokenVersion < userTokenVersion) {
      return res.status(401).json({
        code: 'SESSION_TERMINATED',
        message: 'Your session has ended because your credentials were changed. Please sign in again.'
      });
    }

    // Verify active session record if token contains sessionId
    if (decoded.sessionId) {
      const activeSession = await Session.findOne({
        sessionId: decoded.sessionId,
        userId: user._id
      });

      if (!activeSession) {
        return res.status(401).json({
          code: 'SESSION_TERMINATED',
          message: 'This session has been logged out from another device. Please sign in again.'
        });
      }

      req.sessionId = decoded.sessionId;

      // Throttled update of session lastActive and real IP
      const now = Date.now();
      const currentIp = extractIp(req);
      const shouldUpdateIp = currentIp && !isLoopbackIp(currentIp) && (!activeSession.ip || isLoopbackIp(activeSession.ip));
      const shouldUpdateLastActive = !activeSession.lastActive || (now - new Date(activeSession.lastActive).getTime() > 60000);

      if (shouldUpdateIp || shouldUpdateLastActive) {
        const updateFields = { lastActive: new Date() };
        if (shouldUpdateIp) {
          updateFields.ip = currentIp;
          activeSession.ip = currentIp;
        }
        Session.updateOne({ _id: activeSession._id }, { $set: updateFields }).catch(() => {});
      }
    } else {
      req.sessionId = null;
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired session token.' });
  }
};

export const optionalAuth = async (req, res, next) => {
  let token = null;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'mydeepwork_secret');
      const user = isMcpTokenPayload(decoded) ? null : await User.findById(decoded.id).select('-pinHash -passwordHash');
      if (user && user.status === 'active') {
        const userTokenVersion = user.tokenVersion || 0;
        const tokenVersion = decoded.tokenVersion || 0;
        if (tokenVersion >= userTokenVersion) {
          req.user = user;
        }
      }
    } catch {}
  }
  next();
};

export const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ message: 'Admin access required.' });
  }
};

export const requireAdmin = adminOnly;

export const crmOnly = (req, res, next) => {
  if (req.user && (req.user.role === 'admin' || req.user.crm)) {
    next();
  } else {
    res.status(403).json({ message: 'CRM access required. Contact your admin.' });
  }
};

export const authMiddleware = protect;
