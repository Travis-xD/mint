// The Capacitor packages the Android shell builds against. Pinned at 8.6.3, the
// release that fixes GHSA-jjx3-p5hf-mvvc and GHSA-2wpp-cw6c-mj9q; the lock must
// resolve the same versions, or `npm ci` builds something other than what was pinned.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const SHELL = join(dirname(fileURLToPath(import.meta.url)), '..', 'android-shell');
const PACKAGES = ['@capacitor/android', '@capacitor/cli', '@capacitor/core'];
const VERSION = '8.6.3';

const pkg = JSON.parse(readFileSync(join(SHELL, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(SHELL, 'package-lock.json'), 'utf8'));

test('package.json pins every Capacitor package to 8.6.3', () => {
  for (const name of PACKAGES) assert.equal(pkg.dependencies[name], VERSION, name);
});

test('package-lock.json resolves every Capacitor package to 8.6.3', () => {
  for (const name of PACKAGES) assert.equal(lock.packages[`node_modules/${name}`]?.version, VERSION, name);
});
