import { describe, it } from 'node:test';
import assert from 'node:assert';
import jwt from 'jsonwebtoken';

describe('Security and Token Tests', () => {
  const TEST_SECRET = 'test_secret_key_12345';

  it('generates and verifies JWT token with sessionId and tokenVersion', () => {
    const payload = {
      id: 'user_123',
      sessionId: 'sess_abc123',
      tokenVersion: 2
    };

    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '1h' });
    assert.ok(token);

    const decoded = jwt.verify(token, TEST_SECRET);
    assert.strictEqual(decoded.id, 'user_123');
    assert.strictEqual(decoded.sessionId, 'sess_abc123');
    assert.strictEqual(decoded.tokenVersion, 2);
  });

  it('rejects expired token', async () => {
    const token = jwt.sign({ id: 'user_123' }, TEST_SECRET, { expiresIn: '1ms' });
    await new Promise(r => setTimeout(r, 10));

    assert.throws(() => {
      jwt.verify(token, TEST_SECRET);
    }, (err) => {
      return err.name === 'TokenExpiredError';
    });
  });

  it('rejects token signed with wrong secret', () => {
    const token = jwt.sign({ id: 'user_123' }, 'wrong_secret');

    assert.throws(() => {
      jwt.verify(token, TEST_SECRET);
    }, (err) => {
      return err.name === 'JsonWebTokenError';
    });
  });

  it('detects outdated tokenVersion for multi-session revocation', () => {
    const oldTokenPayload = { id: 'u1', tokenVersion: 1 };
    const currentUser = { tokenVersion: 2 };

    const isTokenValid = oldTokenPayload.tokenVersion >= currentUser.tokenVersion;
    assert.strictEqual(isTokenValid, false);

    const freshTokenPayload = { id: 'u1', tokenVersion: 2 };
    assert.strictEqual(freshTokenPayload.tokenVersion >= currentUser.tokenVersion, true);
  });
});
