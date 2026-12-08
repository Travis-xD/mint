// The Cloudflare Access front adds Mint's gateway headers only for a valid Access token for this
// application and an allowed email; everything else is refused before it reaches Mint.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createServer, request } from 'node:http';
import { checkToken, createAccessFront } from '../lib/accessfront.mjs';

const team = 'example.cloudflareaccess.com';
const aud = 'aud-tag-1';
const emails = ['owner@example.com'];
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const keys = new Map([['k1', publicKey]]);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const claims = { iss: `https://${team}`, aud: [aud], email: 'Owner@example.com', exp: now + 600, iat: now };
function token(c = claims, head = { alg: 'RS256', kid: 'k1' }, key = privateKey) {
  const data = `${b64(head)}.${b64(c)}`;
  return `${data}.${sign('sha256', Buffer.from(data), key).toString('base64url')}`;
}
const opts = { keys, team, aud, emails };

test('a valid token for this app and an allowed email passes', () => {
  assert.equal(checkToken(token(), opts).email, 'Owner@example.com');
});

test('wrong audience, issuer, email, expiry, key or signature is refused', () => {
  assert.throws(() => checkToken(token({ ...claims, aud: ['other-app'] }), opts), /audience/);
  assert.throws(() => checkToken(token({ ...claims, iss: 'https://evil.cloudflareaccess.com' }), opts), /issuer/);
  assert.throws(() => checkToken(token({ ...claims, email: 'someone@example.com' }), opts), /email/);
  assert.throws(() => checkToken(token({ ...claims, email: undefined, common_name: 'svc' }), opts), /email/);
  assert.throws(() => checkToken(token({ ...claims, exp: now - 1 }), opts), /expired/);
  assert.throws(() => checkToken(token(claims, { alg: 'RS256', kid: 'k2' }), opts), /unknown key/);
  assert.throws(() => checkToken(token(claims, { alg: 'none', kid: 'k1' }), opts), /alg/);
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  assert.throws(() => checkToken(token(claims, undefined, other), opts), /signature/);
  assert.throws(() => checkToken(undefined, opts), /no access token/);
});

test('the front forwards with the gateway headers only when the token checks out', async () => {
  const seen = [];
  const mint = createServer((req, res) => { seen.push(req.headers); res.end('book'); }).listen(0, '127.0.0.1');
  await new Promise((r) => mint.once('listening', r));
  const mk = (a) => createAccessFront({ innerPort: mint.address().port, gate: 'g'.repeat(48), host: 'mint.example.com', team, aud: a, emails, getKeys: async () => keys, log: () => {} }).listen(0, '127.0.0.1');
  const front = mk(aud);
  const unset = mk('');
  await Promise.all([front, unset].map((s) => new Promise((r) => s.once('listening', r))));
  // fetch drops a custom Host header, so go through node:http.
  const get = (s, headers) => new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port: s.address().port, path: '/api/accounts', headers: { host: 'mint.example.com', ...headers } }, (r) => { r.resume(); resolve({ status: r.statusCode }); })
      .on('error', reject).end();
  });
  try {
    const ok = await get(front, { 'cf-access-jwt-assertion': token(), 'remote-user': 'mallory' });
    assert.equal(ok.status, 200);
    assert.equal(seen.at(-1)['remote-user'], 'owner');
    assert.equal(seen.at(-1)['x-mint-gate'], 'g'.repeat(48));
    assert.equal((await get(front, {})).status, 403);
    assert.equal((await get(front, { 'cf-access-jwt-assertion': 'x.y.z' })).status, 403);
    assert.equal((await get(front, { host: 'evil.example.com', 'cf-access-jwt-assertion': token() })).status, 403);
    assert.equal((await get(unset, { 'cf-access-jwt-assertion': token() })).status, 503);
    assert.equal(seen.length, 1);
  } finally {
    front.close(); unset.close(); mint.close();
  }
});
