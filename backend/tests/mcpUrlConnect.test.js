import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import crypto from 'crypto';
import net from 'net';
import express from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { User } from '../src/models/User.js';
import { setupOAuthRoutes, isAllowedRedirectUri, verifyPkce } from '../src/mcp/oauth.js';
import { setupMcpHttpRoutes } from '../src/mcp/httpHandler.js';
import { protect } from '../src/middleware/auth.js';

const MONGO_URI = process.env.MCP_TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/mydeepwork_mcp_url_test';
const REDIRECT = 'https://client.example.com/callback';

const mongoReachable = () => new Promise((resolve) => {
  const { hostname, port } = new URL(MONGO_URI);
  const socket = net.connect(Number(port) || 27017, hostname);
  socket.setTimeout(1500);
  socket.on('connect', () => { socket.destroy(); resolve(true); });
  socket.on('error', () => resolve(false));
  socket.on('timeout', () => { socket.destroy(); resolve(false); });
});

const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

describe('pure helpers', () => {
  it('allows https, loopback http and app schemes; refuses unsafe redirects', () => {
    assert.ok(isAllowedRedirectUri('https://claude.ai/api/mcp/auth_callback'));
    assert.ok(isAllowedRedirectUri('http://localhost:33418/callback'));
    assert.ok(isAllowedRedirectUri('http://127.0.0.1:9999/cb'));
    assert.ok(isAllowedRedirectUri('cursor://anysphere.cursor-mcp/oauth/callback'));
    assert.ok(!isAllowedRedirectUri('http://evil.example.com/cb'));
    assert.ok(!isAllowedRedirectUri('javascript:alert(1)'));
    assert.ok(!isAllowedRedirectUri('not a url'));
  });

  it('verifies S256 PKCE only', () => {
    const verifier = 'v'.repeat(50);
    const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
    assert.ok(verifyPkce(verifier, challenge));
    assert.ok(!verifyPkce('wrong', challenge));
    assert.ok(!verifyPkce(verifier, ''));
  });
});

describe('MCP connects from the URL alone (OAuth + Streamable HTTP)', async () => {
  const up = await mongoReachable();
  let app;
  let httpServer;

  before(async () => {
    if (!up) return;
    await mongoose.connect(MONGO_URI);
    await User.deleteMany({});
    await User.create({
      username: 'mcpuser',
      name: 'MCP User',
      authType: 'password',
      passwordHash: await bcrypt.hash('secret123', 4),
      status: 'active'
    });
    app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    setupOAuthRoutes(app);
    setupMcpHttpRoutes(app);
    app.get('/api/protected', protect, (req, res) => res.json({ ok: true }));
    httpServer = app.listen(0);
  });

  after(async () => {
    if (!up) return;
    httpServer.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('runs the whole flow a client runs after pasting the URL', { skip: !up && 'MongoDB not reachable' }, async () => {
    // 1. Unauthenticated call → 401 pointing at the resource metadata.
    const first = await request(httpServer).post('/api/mcp').send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
    assert.strictEqual(first.status, 401);
    const metaUrl = /resource_metadata="([^"]+)"/.exec(first.headers['www-authenticate'])?.[1];
    assert.ok(metaUrl && metaUrl.endsWith('/api/.well-known/oauth-protected-resource'));

    // 2. Discovery.
    const prm = await request(httpServer).get(new URL(metaUrl).pathname);
    assert.ok(prm.body.resource.endsWith('/api/mcp'));
    const issuer = prm.body.authorization_servers[0];
    const asMeta = await request(httpServer).get('/api/.well-known/openid-configuration');
    assert.strictEqual(asMeta.body.issuer, issuer);
    assert.deepStrictEqual(asMeta.body.code_challenge_methods_supported, ['S256']);

    // 3. Dynamic client registration.
    const reg = await request(httpServer).post('/api/oauth/register').send({ client_name: 'Test', redirect_uris: [REDIRECT] });
    assert.strictEqual(reg.status, 201);
    const clientId = reg.body.client_id;
    const badReg = await request(httpServer).post('/api/oauth/register').send({ redirect_uris: ['http://evil.example.com/cb'] });
    assert.strictEqual(badReg.status, 400);

    // 4. Sign-in page, then credentials.
    const verifier = b64url(crypto.randomBytes(32));
    const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
    const q = { response_type: 'code', client_id: clientId, redirect_uri: REDIRECT, state: 'xyz', code_challenge: challenge, code_challenge_method: 'S256' };
    const page = await request(httpServer).get('/api/oauth/authorize').query(q);
    assert.strictEqual(page.status, 200);
    assert.match(page.text, /client\.example\.com/);

    const noPkce = await request(httpServer).get('/api/oauth/authorize').query({ ...q, code_challenge: '' });
    assert.strictEqual(noPkce.status, 400);
    const wrongRedirect = await request(httpServer).post('/api/oauth/authorize').type('form').send({ ...q, redirect_uri: 'https://other.example.com/cb', username: 'mcpuser', password: 'secret123' });
    assert.strictEqual(wrongRedirect.status, 400);

    const wrongPass = await request(httpServer).post('/api/oauth/authorize').type('form').send({ ...q, username: 'mcpuser', password: 'nope' });
    assert.strictEqual(wrongPass.status, 400);
    assert.match(wrongPass.text, /Incorrect username or password/);

    const login = await request(httpServer).post('/api/oauth/authorize').type('form').send({ ...q, username: 'mcpuser', password: 'secret123' });
    assert.strictEqual(login.status, 302);
    const back = new URL(login.headers.location);
    assert.strictEqual(back.origin + back.pathname, REDIRECT);
    assert.strictEqual(back.searchParams.get('state'), 'xyz');
    const code = back.searchParams.get('code');

    // 5. Token exchange (PKCE), and the code is single use.
    const badPkce = await request(httpServer).post('/api/oauth/token').type('form').send({ grant_type: 'authorization_code', code, code_verifier: 'wrong', redirect_uri: REDIRECT, client_id: clientId });
    assert.strictEqual(badPkce.status, 400);
    const login2 = await request(httpServer).post('/api/oauth/authorize').type('form').send({ ...q, username: 'mcpuser', password: 'secret123' });
    const code2 = new URL(login2.headers.location).searchParams.get('code');
    const tok = await request(httpServer).post('/api/oauth/token').type('form').send({ grant_type: 'authorization_code', code: code2, code_verifier: verifier, redirect_uri: REDIRECT, client_id: clientId });
    assert.strictEqual(tok.status, 200);
    assert.strictEqual(tok.body.token_type, 'Bearer');
    const reuse = await request(httpServer).post('/api/oauth/token').type('form').send({ grant_type: 'authorization_code', code: code2, code_verifier: verifier });
    assert.strictEqual(reuse.status, 400);

    const bearer = `Bearer ${tok.body.access_token}`;
    const mcp = (body, extra = {}) => request(httpServer).post('/api/mcp')
      .set('Authorization', bearer)
      .set('Accept', 'application/json, text/event-stream')
      .set(extra)
      .send(body);

    // 6. MCP over Streamable HTTP, including a protocol version newer than the SDK knows.
    const init = await mcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
    assert.strictEqual(init.status, 200, init.text);
    assert.strictEqual(init.body.result.serverInfo.name, 'listbook');

    const list = await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, { 'Mcp-Protocol-Version': '2026-07-28' });
    assert.strictEqual(list.status, 200, list.text);
    const names = list.body.result.tools.map((t) => t.name);
    assert.ok(names.includes('get_board'));
    assert.ok(!names.includes('login'));

    const call = await mcp({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_current_user', arguments: {} } });
    assert.strictEqual(call.status, 200, call.text);
    assert.strictEqual(JSON.parse(call.body.result.content[0].text).username, 'mcpuser');

    // 7. An MCP token is not an app session, and vice versa no query-string login exists.
    const appCall = await request(httpServer).get('/api/protected').set('Authorization', bearer);
    assert.strictEqual(appCall.status, 401);
    const queryLogin = await request(httpServer).post('/api/mcp?username=mcpuser&password=secret123').send({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    assert.strictEqual(queryLogin.status, 401);
    const refreshAsAccess = await request(httpServer).post('/api/mcp').set('Authorization', `Bearer ${tok.body.refresh_token}`).send({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    assert.strictEqual(refreshAsAccess.status, 401);

    // 8. Refresh works; a password change (tokenVersion bump) ends the connection.
    const refreshed = await request(httpServer).post('/api/oauth/token').type('form').send({ grant_type: 'refresh_token', refresh_token: tok.body.refresh_token });
    assert.strictEqual(refreshed.status, 200);
    await User.updateOne({ username: 'mcpuser' }, { $inc: { tokenVersion: 1 } });
    const afterChange = await mcp({ jsonrpc: '2.0', id: 4, method: 'tools/list', params: {} });
    assert.strictEqual(afterChange.status, 401);
  });
});
