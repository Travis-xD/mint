// The front for a Mint reached through a Cloudflare Tunnel with Cloudflare Access in front of it.
// cloudflared cannot add Mint's gateway headers, so this does, but only for a request carrying a
// valid Access token for this one application and an allowed email. Without that it refuses, so a
// tunnel route that exists before (or without) the Access application still shows nothing.
import { createPublicKey, verify } from 'node:crypto';
import { createServer, request } from 'node:http';

const b64json = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

/** Claims of a valid Access token, or throws with the reason. keys: kid -> KeyObject. */
export function checkToken(token, { keys, team, aud, emails, now = Date.now() }) {
  const parts = String(token ?? '').split('.');
  if (parts.length !== 3) throw new Error('no access token');
  const head = b64json(parts[0]);
  if (head.alg !== 'RS256') throw new Error('bad alg');
  const key = keys.get(head.kid);
  if (!key) throw new Error('unknown key');
  const ok = verify('sha256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'));
  if (!ok) throw new Error('bad signature');
  const c = b64json(parts[1]);
  const sec = now / 1000;
  if (c.iss !== `https://${team}`) throw new Error('wrong issuer');
  if (!(Array.isArray(c.aud) ? c.aud : [c.aud]).includes(aud)) throw new Error('wrong audience');
  if (!(c.exp > sec) || (c.nbf ?? 0) > sec + 60) throw new Error('expired');
  if (!emails.includes(String(c.email ?? '').toLowerCase())) throw new Error('email not allowed');
  return c;
}

/** Cloudflare's signing keys for the team, refetched hourly and on an unknown kid (at most once a minute). */
export function teamKeys(team, fetchImpl = fetch) {
  let keys = new Map();
  let at = 0;
  return async (kid) => {
    const age = Date.now() - at;
    if (age > 3600_000 || (!keys.has(kid) && age > 60_000)) {
      const r = await fetchImpl(`https://${team}/cdn-cgi/access/certs`);
      if (!r.ok) throw new Error(`certs ${r.status}`);
      const { keys: jwks } = await r.json();
      keys = new Map(jwks.map((k) => [k.kid, createPublicKey({ key: k, format: 'jwk' })]));
      at = Date.now();
    }
    return keys;
  };
}

/** An http.Server (not listening) that passes Access-approved requests for host to Mint on innerPort. */
export function createAccessFront({ innerPort, gate, user = 'owner', host, team, aud, emails, getKeys, log = console.log }) {
  return createServer(async (req, res) => {
    const deny = (code, why) => {
      res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(`${why}\n`);
    };
    if (req.headers.host !== host) return deny(403, 'wrong host');
    if (!aud || !emails.length) return deny(503, 'Mint is not open yet: the Cloudflare Access application is not set up.');
    const token = req.headers['cf-access-jwt-assertion'];
    try {
      const kid = b64json(String(token ?? '').split('.')[0] || 'e30').kid;
      checkToken(token, { keys: await getKeys(kid), team, aud, emails });
    } catch (e) {
      log(`access: refused ${req.method} ${req.url.split('?')[0]}: ${e.message}`);
      return deny(403, 'Sign in through Cloudflare Access first.');
    }
    const headers = { ...req.headers, 'remote-user': user, 'x-mint-gate': gate };
    const up = request({ host: '127.0.0.1', port: innerPort, path: req.url, method: req.method, headers }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    up.on('error', () => {
      if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Mint is not up yet.\n');
    });
    req.pipe(up);
  });
}
