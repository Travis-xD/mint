---
slug: mint-agents
name: Mint agent guide
repo: .
status: active
last_verified: 2026-12-08
---

# Mint: guide for coding agents

The doc index is docs/README.md. Read docs/ARCHITECTURE.md before changing structure.

## Commands

- No install and no build step: Node 22 built-ins only, run straight from the tree. <!-- src: Dockerfile:1-3, CONTRIBUTING.md:9 -->
- Syntax check, the closest thing to a typecheck: `node --check *.mjs lib/*.mjs scripts/*.mjs`. <!-- src: .github/workflows/ci.yml:27-28 -->
- Tests: `node --test test/` for the suite, `node --test test/<name>.test.mjs` for one file. Every test uses invented data and a temporary `MINT_HOME`. <!-- src: .github/workflows/ci.yml:29-30, CONTRIBUTING.md:26-30 -->
- Secret and personal-data scan, also run in CI: `node scripts/secret-scan.mjs . --tracked` must print `clean`. <!-- src: .github/workflows/ci.yml:31-32, scripts/secret-scan.mjs:1-6 -->
- No linter or formatter is configured; match the surrounding code. <!-- src: .github/workflows/ci.yml, CONTRIBUTING.md:10 -->
- Demo over invented data: `node scripts/demo-seed.mjs`, on http://127.0.0.1:8980/. <!-- src: scripts/demo-seed.mjs:8, scripts/demo-seed.mjs:18 -->
- Local mode, the real book on one machine with no login proxy: `node scripts/local.mjs`, front on 8981 (`MINT_PORT`), inner server on a free port unless `MINT_INNER_PORT` pins it. <!-- src: scripts/local.mjs:1-4, scripts/local.mjs:19-23 -->
- Behind Cloudflare Access: `node scripts/access.mjs` runs the real server on `MINT_INNER_PORT` (default 8970) and the Access front on `MINT_PORT` (default 8971); it refuses to start without `MINT_ACCESS_HOST` and `MINT_ACCESS_TEAM`. <!-- src: scripts/access.mjs:1-23 -->
- Fingerprint lock break glass: `node scripts/lock-reset.mjs` shows what is enrolled, `--yes` removes every fingerprint and session. <!-- src: scripts/lock-reset.mjs:1-10 -->

## Conventions

- Money is integer cents everywhere; dates are `YYYY-MM-DD` in the API and DD/MM/YYYY on screen; timestamps are UTC ISO. <!-- src: lib/db.mjs:1-3, CONTRIBUTING.md:8 -->
- `lib/dates.mjs` is the only module that names a timezone (`MINT_TZ`, default Australia/Perth); `test/tz-guard.test.mjs` enforces it. <!-- src: lib/dates.mjs:1-10 -->
- No npm dependencies on the server and no bundler: `node:http`, `node:sqlite`, plain JS in `public/`. <!-- src: CONTRIBUTING.md:9, server.mjs:1-8 -->
- Schema changes are additive migrations in `lib/db.mjs`. <!-- src: CONTRIBUTING.md:37 -->
- Tests and fixtures use invented data only, never a real book, real names or keys. <!-- src: CONTRIBUTING.md:7 -->
- A change comes with a test that fails without it. <!-- src: CONTRIBUTING.md:30 -->
- No em dashes in code, comments or docs; `test/repo-furniture.test.mjs` fails on one in the README and docs. Australian spelling in user copy. <!-- src: CONTRIBUTING.md:11-12, test/repo-furniture.test.mjs:115-118 -->
- Commits carry a `Signed-off-by` line (`git commit -s`). <!-- src: CONTRIBUTING.md:39-45 -->
- Every relative link in the README and `docs/*.md` must resolve, or `test/repo-furniture.test.mjs` fails. <!-- src: test/repo-furniture.test.mjs:25-29 -->

## Traps

- The assistant bearer key (`MINT_API_KEY`) is honoured only for a direct loopback caller with no proxy headers. The local and Access fronts add `remote-user` and `x-mint-gate`, so a key sent through a front is refused like a wrong one: call the inner port directly. <!-- src: lib/apikey.mjs:1-4, lib/apikey.mjs:8-9, lib/apikey.mjs:24-26, lib/localfront.mjs:39, lib/accessfront.mjs:63 -->
- The first fingerprint enrolled needs only the gate identity; every later one needs an unlocked session. Whoever enrols first owns the book, so never enrol a passkey on a live install. <!-- src: server.mjs:368-375, docs/access.md -->
- `MINT_LOCK=off` is honoured only until the first fingerprint is enrolled; after that it takes `scripts/lock-reset.mjs --yes --disable`. <!-- src: server.mjs:92-94, scripts/lock-reset.mjs:8-10 -->
- With `MINT_ACCESS_AUD` or `MINT_ACCESS_EMAILS` empty the Access front refuses every request (503); a missing or invalid Access token is a 403. That is by design. <!-- src: lib/accessfront.mjs:53-61 -->
- `test/backup.test.mjs` and `test/check-env.test.mjs` call the `age-keygen` binary, so they fail on a machine without `age` installed. <!-- src: test/backup.test.mjs:21, test/check-env.test.mjs:15, .github/workflows/ci.yml:24-26 -->
- This repo is a fork of the public Mint. Its own additions are `MINT_INNER_PORT` in local mode and the Access front (`lib/accessfront.mjs`, `scripts/access.mjs`, `test/access-front.test.mjs`, `docs/access.md`): keep them when merging upstream updates. <!-- src: scripts/local.mjs:21-23, scripts/access.mjs, lib/accessfront.mjs, test/access-front.test.mjs, docs/access.md -->
- The pin links in `dossiers/` must be relative (`../docs/PRD.md`). Upstream exports commit them as absolute `/tmp/mint-export-*` paths, which breaks `dossier-scribe` after every upstream merge: keep ours on conflict. <!-- src: dossier-scribe.json, dossiers/prd.md -->
- `scripts/export-public.mjs` never exports `AGENTS.md`, `CLAUDE.md` or the `dossiers/agents.md` pin link, so upstream updates do not carry them. It also drops the agent file's dossier lock entry and turns any markdown link to a left-out file into plain text, so the `docs/README.md` row that links `AGENTS.md` stays a link here and is plain text in public. <!-- src: scripts/export-public.mjs:66-76, scripts/export-public.mjs:103-119 -->

## Unverified

- The `kyle` remote (upstream, push URL set to `DISABLED`) and `origin` (the fork) are local git config, not a committed file. Pull upstream from `kyle`, push to `origin`.
- The live install runs as the `mint.service` user unit with `MINT_HOME` outside the repo; the unit file is not in this repo.
