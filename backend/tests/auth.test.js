import { describe, it } from 'node:test';
import assert from 'node:assert';
import { parseUserAgent, isLoopbackIp, extractIp } from '../src/controllers/authController.js';

describe('Auth Utility Tests', () => {
  describe('parseUserAgent', () => {
    it('identifies Chrome on Windows', () => {
      const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
      const parsed = parseUserAgent(ua);
      assert.strictEqual(parsed.browser, 'Chrome');
      assert.strictEqual(parsed.os, 'Windows');
      assert.strictEqual(parsed.deviceType, 'desktop');
      assert.strictEqual(parsed.label, 'Chrome on Windows');
    });

    it('identifies Safari on iPhone', () => {
      const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
      const parsed = parseUserAgent(ua);
      assert.strictEqual(parsed.browser, 'Safari');
      assert.strictEqual(parsed.os, 'iOS');
      assert.strictEqual(parsed.deviceType, 'mobile');
      assert.strictEqual(parsed.label, 'Safari on iOS');
    });

    it('identifies Chrome on Android', () => {
      const ua = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36';
      const parsed = parseUserAgent(ua);
      assert.strictEqual(parsed.browser, 'Chrome');
      assert.strictEqual(parsed.os, 'Android');
      assert.strictEqual(parsed.deviceType, 'mobile');
      assert.strictEqual(parsed.label, 'Chrome on Android');
    });

    it('identifies Edge on macOS', () => {
      const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0';
      const parsed = parseUserAgent(ua);
      assert.strictEqual(parsed.browser, 'Edge');
      assert.strictEqual(parsed.os, 'macOS');
      assert.strictEqual(parsed.deviceType, 'desktop');
    });

    it('identifies Firefox on Linux', () => {
      const ua = 'Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0';
      const parsed = parseUserAgent(ua);
      assert.strictEqual(parsed.browser, 'Firefox');
      assert.strictEqual(parsed.os, 'Linux');
      assert.strictEqual(parsed.deviceType, 'desktop');
    });

    it('handles empty or unknown user agent gracefully', () => {
      const parsed = parseUserAgent('');
      assert.strictEqual(parsed.browser, 'Browser');
      assert.strictEqual(parsed.os, 'Unknown OS');
    });
  });

  describe('isLoopbackIp', () => {
    it('detects 127.0.0.1 as loopback', () => {
      assert.strictEqual(isLoopbackIp('127.0.0.1'), true);
    });

    it('detects ::1 as loopback', () => {
      assert.strictEqual(isLoopbackIp('::1'), true);
    });

    it('detects IPv6-mapped ::ffff:127.0.0.1 as loopback', () => {
      assert.strictEqual(isLoopbackIp('::ffff:127.0.0.1'), true);
    });

    it('detects localhost as loopback', () => {
      assert.strictEqual(isLoopbackIp('localhost'), true);
    });

    it('identifies public IPv4 as non-loopback', () => {
      assert.strictEqual(isLoopbackIp('49.36.14.88'), false);
    });

    it('identifies public IPv6 as non-loopback', () => {
      assert.strictEqual(isLoopbackIp('2405:201:2002:10a4::1'), false);
    });
  });

  describe('extractIp', () => {
    it('prioritizes CF-Connecting-IP over other headers', () => {
      const req = {
        headers: {
          'cf-connecting-ip': '103.21.244.2',
          'x-real-ip': '127.0.0.1',
          'x-forwarded-for': '127.0.0.1'
        },
        ip: '127.0.0.1'
      };
      assert.strictEqual(extractIp(req), '103.21.244.2');
    });

    it('uses X-Client-Public-IP if valid', () => {
      const req = {
        headers: {
          'x-client-public-ip': '49.36.14.88',
          'x-real-ip': '127.0.0.1'
        },
        ip: '127.0.0.1'
      };
      assert.strictEqual(extractIp(req), '49.36.14.88');
    });

    it('uses X-Real-IP if no CF or client public IP', () => {
      const req = {
        headers: {
          'x-real-ip': '152.58.21.104'
        },
        ip: '127.0.0.1'
      };
      assert.strictEqual(extractIp(req), '152.58.21.104');
    });

    it('finds non-loopback IP in comma-separated X-Forwarded-For list', () => {
      const req = {
        headers: {
          'x-forwarded-for': '127.0.0.1, 203.0.113.195, 10.0.0.1'
        },
        ip: '127.0.0.1'
      };
      assert.strictEqual(extractIp(req), '203.0.113.195');
    });

    it('strips ::ffff: prefix from IP addresses', () => {
      const req = {
        headers: {
          'x-real-ip': '::ffff:152.58.21.104'
        },
        ip: '127.0.0.1'
      };
      assert.strictEqual(extractIp(req), '152.58.21.104');
    });
  });
});
