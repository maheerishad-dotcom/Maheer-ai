import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSessionToken,
  hashPassword,
  parseCookies,
  verifyPassword,
  verifySessionToken,
} from './auth';

test('scrypt password hashing verifies matching password and rejects wrong one', () => {
  const hash = hashPassword('MaheerSecret123');
  assert.notEqual(hash, 'MaheerSecret123');
  assert.equal(hash.includes(':'), true);
  assert.equal(verifyPassword('MaheerSecret123', hash), true);
  assert.equal(verifyPassword('WrongPassword', hash), false);
});

test('HMAC session token round-trips and rejects tampering', () => {
  const token = createSessionToken('usr_abc123');
  const payload = verifySessionToken(token);
  assert.ok(payload);
  assert.equal(payload.userId, 'usr_abc123');

  const tampered = `${token.slice(0, -2)}xx`;
  assert.equal(verifySessionToken(tampered), null);
});

test('parseCookies extracts encoded values cleanly', () => {
  const parsed = parseCookies('foo=bar; maheer_session=abc%2Edef');
  assert.equal(parsed.foo, 'bar');
  assert.equal(parsed.maheer_session, 'abc.def');
});
