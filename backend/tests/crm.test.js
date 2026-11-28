import { describe, it } from 'node:test';
import assert from 'node:assert';
import { CrmMember } from '../src/models/CrmMember.js';

describe('CRM Member DOB & Model Tests', () => {
  it('creates a CRM member with an optional valid DOB', () => {
    const member = new CrmMember({
      id: 'test-mem-1',
      name: 'Hardeep Sharma',
      mobile: '9814214000',
      email: 'hardeep@example.com',
      dob: '1990-05-20',
      plan: 'QBR'
    });

    assert.strictEqual(member.name, 'Hardeep Sharma');
    assert.strictEqual(member.dob, '1990-05-20');
    assert.strictEqual(member.mobile, '9814214000');
  });

  it('allows omitting DOB (non-mandatory, defaults to empty string)', () => {
    const member = new CrmMember({
      id: 'test-mem-2',
      name: 'Rohan Mehta',
      mobile: '9810012345',
      plan: 'Boardroom'
    });

    assert.strictEqual(member.name, 'Rohan Mehta');
    assert.strictEqual(member.dob, '');
  });
});
