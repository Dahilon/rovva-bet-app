import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeEthiopianPhone, validatePhoneSignup } from '../src/auth/phone.js';

test('Ethiopian mobile formats resolve to one account identifier', () => {
  for (const value of ['912345678', '0912345678', '+251912345678', '251 912 345 678']) {
    assert.equal(normalizeEthiopianPhone(value), '+251912345678');
  }
  assert.equal(normalizeEthiopianPhone('712345678'), '+251712345678');
});

test('invalid phone formats and weak signup inputs are refused', () => {
  for (const value of ['812345678', '91234567', '+252912345678', '09123456789']) {
    assert.throws(() => normalizeEthiopianPhone(value));
  }
  assert.throws(() => validatePhoneSignup('A', 'long-password'));
  assert.throws(() => validatePhoneSignup('Abebe Kebede', 'short'));
  assert.equal(validatePhoneSignup('  Abebe   Kebede  ', 'long-password'), 'Abebe Kebede');
});
