import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { SUPPORTED_PROTOCOL_VERSIONS, LATEST_PROTOCOL_VERSION } from '@modelcontextprotocol/sdk/types.js';
import { McpAuthManager } from './auth.js';
import { registerMcpTools } from './tools.js';
import { registerMcpResources } from './resources.js';
import { registerMcpPrompts } from './prompts.js';
import { getBaseUrl } from './oauth.js';
import { verifyMcpToken } from './tokens.js';

// The one URL people paste into Claude, ChatGPT, Cursor, etc.
export const MCP_PATH = '/api/mcp';

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID');
  res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, Mcp-Session-Id');
}

export function resourceMetadataUrl(req) {
  return `${getBaseUrl(req)}/api/.well-known/oauth-protected-resource`;
}

function bearerToken(req) {
  const auth = req.headers.authorization || '';
  return auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
}

/**
 * Newer clients send an MCP-Protocol-Version this SDK may not list yet, and the
 * SDK answers those with HTTP 400. Downgrade the header so the call is served.
 */
function relaxProtocolHeader(req) {
  const current = req.headers['mcp-protocol-version'];
  if (!current || SUPPORTED_PROTOCOL_VERSIONS.includes(String(current))) return;
  req.headers['mcp-protocol-version'] = LATEST_PROTOCOL_VERSION;
  if (Array.isArray(req.rawHeaders)) {
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      if (String(req.rawHeaders[i]).toLowerCase() === 'mcp-protocol-version') {
        req.rawHeaders[i + 1] = LATEST_PROTOCOL_VERSION;
      }
    }
  }
}

function createServer(user) {
  const authManager = new McpAuthManager();
  authManager.currentUser = user;
  const server = new McpServer({ name: 'listbook', title: 'Listbook', version: '2.0.0' });
  registerMcpTools(server, authManager);
  registerMcpResources(server, authManager);
  registerMcpPrompts(server);
  return server;
}

async function handleMcp(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.sendStatus(204);

  const auth = await verifyMcpToken(bearerToken(req));
  if (!auth) {
    // 401 + resource_metadata is what makes MCP clients start the OAuth sign-in.
    res.setHeader('WWW-Authenticate', `Bearer realm="mcp", resource_metadata="${resourceMetadataUrl(req)}"`);
    return res.status(401).json({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32001, message: 'Sign in required. Connect this URL from your AI client to log in.' }
    });
  }

  relaxProtocolHeader(req);

  // Stateless: one server + transport per request, so restarts never strand a client.
  const server = createServer(auth.user);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  });
  res.on('close', () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('[MCP HTTP Error]:', err);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Internal server error.' } });
    }
  }
}

export function setupMcpHttpRoutes(app) {
  app.all(MCP_PATH, handleMcp);
}
