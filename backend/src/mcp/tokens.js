import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

// MCP tokens are signed with the app secret but carry their own `typ`, so the
// app's `protect` middleware refuses them and MCP refuses app session tokens.
export const MCP_ACCESS_TYPE = 'mcp_access';
export const MCP_REFRESH_TYPE = 'mcp_refresh';
export const MCP_SCOPE = 'mcp:all';
export const ACCESS_TTL_SEC = 60 * 60; // 1 hour
const REFRESH_TTL_SEC = 90 * 24 * 60 * 60; // 90 days

const secret = () => process.env.JWT_SECRET || 'mydeepwork_secret';

export function isMcpTokenPayload(decoded) {
  if (!decoded) return false;
  if (typeof decoded.typ === 'string' && decoded.typ.startsWith('mcp_')) return true;
  // Tokens from the old MCP login (90-day, no `typ`) carried scope mcp:all,
  // and refresh tokens carried type 'refresh'.
  return decoded.scope === MCP_SCOPE || decoded.type === 'refresh';
}

export function issueMcpTokens(user, clientId = null) {
  const base = {
    id: user._id.toString(),
    tokenVersion: user.tokenVersion || 0,
    ...(clientId ? { cid: String(clientId) } : {})
  };
  const accessToken = jwt.sign(
    { ...base, typ: MCP_ACCESS_TYPE, scope: MCP_SCOPE },
    secret(),
    { expiresIn: ACCESS_TTL_SEC }
  );
  const refreshToken = jwt.sign(
    { ...base, typ: MCP_REFRESH_TYPE },
    secret(),
    { expiresIn: REFRESH_TTL_SEC }
  );
  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: ACCESS_TTL_SEC,
    refresh_token: refreshToken,
    scope: MCP_SCOPE
  };
}

/**
 * Verify an MCP token of the given type and load its active user.
 * Returns { user, decoded } or null. A password change (tokenVersion bump)
 * or a deactivated account ends the connection.
 */
export async function verifyMcpToken(token, typ = MCP_ACCESS_TYPE) {
  if (!token) return null;
  let decoded;
  try {
    decoded = jwt.verify(token, secret());
  } catch {
    return null;
  }
  if (decoded.typ !== typ) return null;
  const user = await User.findById(decoded.id);
  if (!user || user.status !== 'active') return null;
  if ((decoded.tokenVersion || 0) < (user.tokenVersion || 0)) return null;
  return { user, decoded };
}
