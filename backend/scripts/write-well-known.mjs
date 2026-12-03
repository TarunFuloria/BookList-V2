// Writes the OAuth discovery JSON for the public domain into frontend/public/.well-known,
// so the web server answers root /.well-known/* paths with JSON even when only /api/*
// reaches the backend. Run after changing discovery metadata in src/mcp/oauth.js:
//   node scripts/write-well-known.mjs [domain]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { setupOAuthRoutes } from '../src/mcp/oauth.js';

export const PUBLIC_DOMAIN = 'mydeepwork.in';
// Root path a client asks for  →  backend route that answers it.
export const WELL_KNOWN_FILES = {
  'oauth-protected-resource/api/mcp': '/api/.well-known/oauth-protected-resource',
  'oauth-authorization-server/api': '/api/.well-known/oauth-authorization-server',
  'openid-configuration/api': '/api/.well-known/openid-configuration'
};
const here = path.dirname(fileURLToPath(import.meta.url));
export const WELL_KNOWN_DIR = path.resolve(here, '../../frontend/public/.well-known');

export async function renderWellKnown(domain = PUBLIC_DOMAIN) {
  const app = express();
  setupOAuthRoutes(app);
  const server = app.listen(0);
  const { port } = server.address();
  try {
    const out = {};
    for (const [file, route] of Object.entries(WELL_KNOWN_FILES)) {
      const res = await fetch(`http://127.0.0.1:${port}${route}`, { headers: { 'X-Forwarded-Host': domain } });
      out[file] = JSON.stringify(await res.json(), null, 2) + '\n';
    }
    return out;
  } finally {
    server.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = await renderWellKnown(process.argv[2] || PUBLIC_DOMAIN);
  for (const [file, body] of Object.entries(files)) {
    const target = path.join(WELL_KNOWN_DIR, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, body);
    console.log('wrote', path.relative(process.cwd(), target));
  }
}
