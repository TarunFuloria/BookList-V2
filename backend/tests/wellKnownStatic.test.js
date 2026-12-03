import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { renderWellKnown, WELL_KNOWN_DIR } from '../scripts/write-well-known.mjs';

// The web server answers root /.well-known/* from frontend/public. Those files must
// match what the backend serves, or MCP clients get stale OAuth endpoints.
describe('static OAuth discovery files', () => {
  it('match the backend metadata (run: node backend/scripts/write-well-known.mjs)', async () => {
    const expected = await renderWellKnown();
    for (const [file, body] of Object.entries(expected)) {
      const onDisk = fs.readFileSync(path.join(WELL_KNOWN_DIR, file), 'utf8');
      assert.deepStrictEqual(JSON.parse(onDisk), JSON.parse(body), `${file} is out of date`);
    }
  });
});
