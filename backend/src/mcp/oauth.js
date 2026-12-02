import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { issueMcpTokens, verifyMcpToken, MCP_REFRESH_TYPE, MCP_SCOPE } from './tokens.js';

// In-memory OAuth stores. Codes live 10 minutes; clients are re-registered by
// MCP clients automatically after a restart (dynamic client registration).
const registeredClients = new Map();
const authCodes = new Map();
const AUTH_CODE_TTL_MS = 10 * 60 * 1000;
const MAX_CLIENTS = 5000;

function base64Url(buf) {
  return buf.toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function verifyPkce(codeVerifier, codeChallenge) {
  if (!codeChallenge || !codeVerifier) return false;
  const hash = crypto.createHash('sha256').update(String(codeVerifier)).digest();
  const expected = Buffer.from(base64Url(hash));
  const given = Buffer.from(String(codeChallenge));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Redirects must be https, or http on a loopback host (desktop clients). */
export function isAllowedRedirectUri(uri) {
  let url;
  try {
    url = new URL(uri);
  } catch {
    return false;
  }
  if (url.protocol === 'https:') return true;
  if (url.protocol === 'http:') {
    return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  }
  // Native apps (e.g. cursor://) use private-use schemes; never javascript:/data:.
  return /^[a-z][a-z0-9+.-]*:$/i.test(url.protocol)
    && !['javascript:', 'data:', 'file:', 'vbscript:', 'blob:'].includes(url.protocol);
}

/** Validate the authorize request. Returns an error message, or null when it is fine. */
function authorizeRequestError({ client_id, redirect_uri, code_challenge, code_challenge_method, response_type }) {
  if (response_type && response_type !== 'code') return 'Only response_type=code is supported.';
  if (!redirect_uri || !isAllowedRedirectUri(redirect_uri)) return 'This connection request has an invalid redirect address. Start the connection again from your AI app.';
  const client = client_id ? registeredClients.get(client_id) : null;
  if (client && !client.redirect_uris.includes(redirect_uri)) return 'The redirect address does not match this app\'s registration. Start the connection again from your AI app.';
  if (!code_challenge || String(code_challenge_method || 'S256').toUpperCase() !== 'S256') return 'This connection request is missing PKCE (S256). Start the connection again from your AI app.';
  return null;
}

export function getBaseUrl(req) {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const host = req.headers['x-forwarded-host'] || req.get('host') || 'localhost:5016';
  const isLocal = host.includes('localhost') || host.includes('127.0.0.1');
  // For remote/production servers (e.g. mydeepwork.in), always enforce https://
  const proto = isLocal ? (forwardedProto || req.protocol || 'http') : 'https';
  return `${proto}://${host}`;
}

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function renderLoginPage({ client_id, redirect_uri, state, code_challenge, code_challenge_method, scope, username, error }) {
  let appHost = '';
  try { appHost = redirect_uri ? new URL(redirect_uri).host : ''; } catch { appHost = ''; }
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Listbook · Model Context Protocol</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #F8FAFC;
      --card-bg: #FFFFFF;
      --border: #E2E8F0;
      --text: #0F172A;
      --muted: #64748B;
      --brand: #165B40;
      --brand-hover: #0F3F2D;
      --input-bg: #F8FAFC;
      --input-border: #E2E8F0;
      --danger: #DC2626;
      --danger-bg: #FEF2F2;
      --danger-border: #FECACA;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 36px 32px;
      width: 100%;
      max-width: 430px;
      box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.05), 0 2px 6px -1px rgba(0, 0, 0, 0.03);
    }
    .badge-pill {
      display: inline-block;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--muted);
      background: #F1F5F9;
      border: 1px solid var(--border);
      border-radius: 9999px;
      padding: 5px 12px;
      margin-bottom: 18px;
    }
    h1.title {
      font-size: 1.85rem;
      font-weight: 700;
      color: var(--brand);
      letter-spacing: -0.02em;
      margin-bottom: 8px;
    }
    p.desc {
      color: var(--muted);
      font-size: 0.92rem;
      line-height: 1.5;
      margin-bottom: 24px;
    }
    .error-box {
      background: var(--danger-bg);
      border: 1px solid var(--danger-border);
      color: var(--danger);
      padding: 12px 14px;
      border-radius: 8px;
      font-size: 0.88rem;
      line-height: 1.4;
      margin-bottom: 20px;
      font-weight: 500;
    }
    .form-group {
      margin-bottom: 18px;
    }
    label {
      display: block;
      font-size: 11px;
      font-weight: 700;
      color: var(--muted);
      margin-bottom: 7px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    input[type="text"], input[type="password"] {
      width: 100%;
      padding: 12px 14px;
      background: var(--input-bg);
      border: 1px solid var(--input-border);
      border-radius: 8px;
      color: var(--text);
      font-size: 0.95rem;
      font-family: inherit;
      outline: none;
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    input[type="text"]:focus, input[type="password"]:focus {
      border-color: var(--brand);
      box-shadow: 0 0 0 3px rgba(22, 91, 64, 0.12);
      background: #FFFFFF;
    }
    input::placeholder {
      color: #94A3B8;
    }
    .btn {
      width: 100%;
      padding: 13px 20px;
      background: var(--brand);
      color: #FFFFFF;
      border: none;
      border-radius: 8px;
      font-size: 0.95rem;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: background 0.15s, transform 0.05s;
      margin-top: 6px;
    }
    .btn:hover {
      background: var(--brand-hover);
    }
    .btn:active {
      transform: scale(0.99);
    }
    .footer-note {
      text-align: center;
      margin-top: 22px;
      color: #94A3B8;
      font-size: 11.5px;
      letter-spacing: 0.01em;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge-pill">MODEL CONTEXT PROTOCOL • OAUTH 2.0</div>
    <h1 class="title">Listbook</h1>
    <p class="desc">Authenticate with your ListBook account to authorize access for your AI assistant.</p>

    ${error ? `<div class="error-box">${escapeHtml(error)}</div>` : ''}
    ${appHost ? `<p class="desc" style="margin-top:-12px">After you sign in you'll return to <strong>${escapeHtml(appHost)}</strong>. Only continue if you started this connection.</p>` : ''}

    <form method="POST" action="">
      <input type="hidden" name="client_id" value="${escapeHtml(client_id || '')}">
      <input type="hidden" name="redirect_uri" value="${escapeHtml(redirect_uri || '')}">
      <input type="hidden" name="state" value="${escapeHtml(state || '')}">
      <input type="hidden" name="code_challenge" value="${escapeHtml(code_challenge || '')}">
      <input type="hidden" name="code_challenge_method" value="${escapeHtml(code_challenge_method || '')}">
      <input type="hidden" name="scope" value="${escapeHtml(scope || 'mcp:all')}">

      <div class="form-group">
        <label for="username">USERNAME</label>
        <input type="text" id="username" name="username" placeholder="e.g. admin or demo" required autofocus autocomplete="username" value="${escapeHtml(username || '')}">
      </div>

      <div class="form-group">
        <label for="password">PASSWORD / 4-DIGIT PIN</label>
        <input type="password" id="password" name="password" placeholder="••••" required autocomplete="current-password">
      </div>

      <button type="submit" class="btn">Authorize & Connect</button>

      <div class="footer-note">
        ListBook AI Security • Access scopes to your private board
      </div>
    </form>
  </div>
</body>
</html>`;
}

function sendError(res, status, error, description) {
  return res.status(status).json({ error, error_description: description });
}

function jsonHeaders(res, methods = 'GET, OPTIONS') {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Mcp-Protocol-Version');
}

async function findUserByCredentials(username, password) {
  const uStr = String(username).trim().toLowerCase();
  const secretStr = String(password).trim();
  let user = await User.findOne({ username: uStr });
  if (!user) {
    user = await User.findOne({ name: new RegExp('^' + escapeRegex(uStr) + '$', 'i') });
  }
  if (!user) return { error: 'Incorrect username or password/PIN.' };

  let isMatch = false;
  if (user.passwordHash) isMatch = await bcrypt.compare(secretStr, user.passwordHash);
  if (!isMatch && user.pinHash) isMatch = await bcrypt.compare(secretStr, user.pinHash);
  if (!isMatch) return { error: 'Incorrect username or password/PIN.' };
  if (user.status !== 'active') return { error: 'This account is turned off. Contact your admin.' };
  return { user };
}

export const handleAuthorizePost = async (req, res) => {
  const params = { ...req.query, ...req.body };
  const { client_id, redirect_uri, state, code_challenge, scope, username, password } = params;
  const page = (status, error) => res.status(status).send(renderLoginPage({ ...params, password: undefined, error }));

  const requestError = authorizeRequestError(params);
  if (requestError) return page(400, requestError);

  if (!username || !password) return page(400, 'Please enter both your username and password/PIN.');

  try {
    const { user, error } = await findUserByCredentials(username, password);
    if (!user) return page(400, error);

    for (const [key, value] of authCodes) {
      if (Date.now() > value.expiresAt) authCodes.delete(key);
    }

    const code = 'authcode_' + crypto.randomBytes(24).toString('hex');
    authCodes.set(code, {
      userId: user._id.toString(),
      codeChallenge: code_challenge,
      redirectUri: redirect_uri,
      clientId: client_id || null,
      scope: scope || MCP_SCOPE,
      expiresAt: Date.now() + AUTH_CODE_TTL_MS
    });

    user.lastSeen = new Date();
    await user.save();

    const redirectUrl = new URL(redirect_uri);
    redirectUrl.searchParams.set('code', code);
    if (state) redirectUrl.searchParams.set('state', state);
    return res.redirect(302, redirectUrl.toString());
  } catch (err) {
    console.error('[OAuth Authorize Error]:', err);
    return page(500, 'Something went wrong while signing you in. Please try again.');
  }
};

export function setupOAuthRoutes(app) {
  // ----------------------------------------------------
  // 1. PROTECTED RESOURCE METADATA (RFC 9728)
  // ----------------------------------------------------
  const handleProtectedResourceMetadata = (req, res) => {
    const base = getBaseUrl(req);
    jsonHeaders(res);
    res.json({
      resource: `${base}/api/mcp`,
      authorization_servers: [`${base}/api`],
      scopes_supported: [MCP_SCOPE],
      bearer_methods_supported: ['header'],
      resource_name: 'Listbook'
    });
  };

  app.get([
    '/api/.well-known/oauth-protected-resource',
    '/api/mcp/.well-known/oauth-protected-resource',
    '/.well-known/oauth-protected-resource',
    '/.well-known/oauth-protected-resource/api/mcp'
  ], handleProtectedResourceMetadata);

  // ----------------------------------------------------
  // 2. AUTHORIZATION SERVER METADATA (RFC 8414 & OIDC)
  // Issuer is `${base}/api` so it works when only /api/* reaches this server.
  // ----------------------------------------------------
  const handleAuthServerMetadata = (req, res) => {
    const base = getBaseUrl(req);
    jsonHeaders(res);
    res.json({
      issuer: `${base}/api`,
      authorization_endpoint: `${base}/api/oauth/authorize`,
      token_endpoint: `${base}/api/oauth/token`,
      registration_endpoint: `${base}/api/oauth/register`,
      revocation_endpoint: `${base}/api/oauth/revoke`,
      userinfo_endpoint: `${base}/api/oauth/userinfo`,
      introspection_endpoint: `${base}/api/oauth/introspect`,
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: [MCP_SCOPE],
      subject_types_supported: ['public']
    });
  };

  app.get([
    '/api/.well-known/oauth-authorization-server',
    '/api/.well-known/openid-configuration',
    '/.well-known/oauth-authorization-server/api',
    '/.well-known/openid-configuration/api',
    '/.well-known/oauth-authorization-server',
    '/.well-known/openid-configuration'
  ], handleAuthServerMetadata);

  // ----------------------------------------------------
  // 3. DYNAMIC CLIENT REGISTRATION (RFC 7591)
  // ----------------------------------------------------
  const handleClientRegistration = (req, res) => {
    jsonHeaders(res, 'POST, OPTIONS');
    const body = req.body || {};
    const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris.map(String) : [];

    if (redirectUris.length === 0 || redirectUris.length > 10 || !redirectUris.every(isAllowedRedirectUri)) {
      return sendError(res, 400, 'invalid_redirect_uri', 'redirect_uris must be https, http on localhost, or an app scheme.');
    }

    if (registeredClients.size >= MAX_CLIENTS) {
      registeredClients.delete(registeredClients.keys().next().value);
    }

    const clientData = {
      client_id: 'mcp_client_' + crypto.randomBytes(12).toString('hex'),
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: String(body.client_name || 'MCP client').slice(0, 100),
      redirect_uris: redirectUris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none'
    };
    registeredClients.set(clientData.client_id, clientData);
    return res.status(201).json(clientData);
  };

  app.post('/api/oauth/register', handleClientRegistration);

  // ----------------------------------------------------
  // 4. AUTHORIZATION ENDPOINT (sign-in page)
  // ----------------------------------------------------
  const handleAuthorizeGet = (req, res) => {
    const params = {
      client_id: req.query.client_id || '',
      redirect_uri: req.query.redirect_uri || '',
      response_type: req.query.response_type || 'code',
      state: req.query.state || '',
      code_challenge: req.query.code_challenge || '',
      code_challenge_method: req.query.code_challenge_method || 'S256',
      scope: req.query.scope || MCP_SCOPE,
      username: ''
    };
    const requestError = authorizeRequestError(params);
    res.status(requestError ? 400 : 200).send(renderLoginPage({ ...params, error: requestError }));
  };

  app.get('/api/oauth/authorize', handleAuthorizeGet);
  app.post('/api/oauth/authorize', handleAuthorizePost);

  // ----------------------------------------------------
  // 5. TOKEN ENDPOINT
  // ----------------------------------------------------
  const handleTokenPost = async (req, res) => {
    jsonHeaders(res, 'POST, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');

    const body = req.body || {};
    const grantType = body.grant_type;

    if (grantType === 'authorization_code') {
      const { code, code_verifier, redirect_uri, client_id } = body;
      const authData = code ? authCodes.get(code) : null;
      if (!authData) return sendError(res, 400, 'invalid_grant', 'Invalid or expired authorization code.');

      // Single use, even when the checks below fail.
      authCodes.delete(code);

      if (Date.now() > authData.expiresAt) return sendError(res, 400, 'invalid_grant', 'Authorization code has expired.');
      if (redirect_uri && redirect_uri !== authData.redirectUri) return sendError(res, 400, 'invalid_grant', 'redirect_uri does not match.');
      if (authData.clientId && client_id && client_id !== authData.clientId) return sendError(res, 400, 'invalid_grant', 'client_id does not match.');
      if (!verifyPkce(code_verifier, authData.codeChallenge)) return sendError(res, 400, 'invalid_grant', 'PKCE verification failed.');

      const user = await User.findById(authData.userId);
      if (!user || user.status !== 'active') return sendError(res, 400, 'invalid_grant', 'User not found or turned off.');

      return res.json(issueMcpTokens(user, authData.clientId));
    }

    if (grantType === 'refresh_token') {
      const auth = await verifyMcpToken(body.refresh_token, MCP_REFRESH_TYPE);
      if (!auth) return sendError(res, 400, 'invalid_grant', 'Invalid or expired refresh token. Connect again.');
      return res.json(issueMcpTokens(auth.user, auth.decoded.cid));
    }

    return sendError(res, 400, 'unsupported_grant_type', `Grant type "${grantType}" is not supported.`);
  };

  app.post('/api/oauth/token', handleTokenPost);

  // Tokens are stateless JWTs; revoking all of a user's MCP connections is done
  // by changing their password (tokenVersion). Accept the call per RFC 7009.
  app.post('/api/oauth/revoke', (req, res) => {
    jsonHeaders(res, 'POST, OPTIONS');
    res.status(200).json({});
  });

  // ----------------------------------------------------
  // 6. USERINFO & INTROSPECTION
  // ----------------------------------------------------
  app.get('/api/oauth/userinfo', async (req, res) => {
    jsonHeaders(res);
    const header = req.headers.authorization || '';
    const auth = header.startsWith('Bearer ') ? await verifyMcpToken(header.slice(7).trim()) : null;
    if (!auth) return res.status(401).json({ error: 'invalid_token' });
    return res.json({
      sub: auth.user._id.toString(),
      preferred_username: auth.user.username,
      name: auth.user.name
    });
  });

  app.post('/api/oauth/introspect', async (req, res) => {
    jsonHeaders(res, 'POST, OPTIONS');
    const auth = await verifyMcpToken(req.body?.token);
    if (!auth) return res.json({ active: false });
    return res.json({
      active: true,
      scope: MCP_SCOPE,
      client_id: auth.decoded.cid || 'listbook_mcp',
      username: auth.user.username,
      sub: auth.user._id.toString(),
      exp: auth.decoded.exp
    });
  });
}
