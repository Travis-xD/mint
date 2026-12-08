// Mint behind a Cloudflare Tunnel with Cloudflare Access in front: the real server on MINT_INNER_PORT,
// and lib/accessfront.mjs on MINT_PORT for cloudflared to point at. The fingerprint lock stays on.
//
//   MINT_ACCESS_HOST    the public host name, e.g. mint.example.com (also sets MINT_ORIGIN)
//   MINT_ACCESS_TEAM    the Access team domain, e.g. myteam.cloudflareaccess.com
//   MINT_ACCESS_AUD     the Access application's audience tag; until it is set every request is refused
//   MINT_ACCESS_EMAILS  comma-separated emails allowed in
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAccessFront, teamKeys } from '../lib/accessfront.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = (k) => (process.env[k] ?? '').trim();
const host = env('MINT_ACCESS_HOST');
const team = env('MINT_ACCESS_TEAM');
if (!host || !team) {
  console.error('MINT_ACCESS_HOST and MINT_ACCESS_TEAM are required, refusing to start');
  process.exit(1);
}
const PORT = Number(env('MINT_PORT') || 8971);
const inner = Number(env('MINT_INNER_PORT') || 8970);
const gate = randomBytes(24).toString('hex');
const emails = env('MINT_ACCESS_EMAILS').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
const aud = env('MINT_ACCESS_AUD');

const server = spawn(process.execPath, [join(ROOT, 'server.mjs')], {
  env: { ...process.env, MINT_PORT: String(inner), MINT_HOST: '127.0.0.1', MINT_USER: 'owner', MINT_GATE_KEY: gate, MINT_ORIGIN: `https://${host}`, NODE_NO_WARNINGS: '1' },
  stdio: ['ignore', 'inherit', 'inherit'],
});
const front = createAccessFront({ innerPort: inner, gate, host, team, aud, emails, getKeys: teamKeys(team) })
  .listen(PORT, '127.0.0.1', () => console.log(`access front on 127.0.0.1:${PORT} for https://${host}${aud ? '' : ' (no MINT_ACCESS_AUD yet: refusing everything)'}`));

const stop = () => { front.close(); server.kill('SIGTERM'); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
server.on('exit', (code) => process.exit(code ?? 0));
