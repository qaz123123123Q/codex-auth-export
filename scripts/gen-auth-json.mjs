#!/usr/bin/env node
// gen-auth-json.mjs — turn a chatgpt.com/api/auth/session JSON dump into Codex's auth.json
//
// Part of the "codex-auth-export" skill.
// The conversion mirrors generateCodexAuthJson() from zhishile/codex-auth-helper (MIT License),
// re-implemented here for Node.js so no browser extension is needed.
//
// Usage:
//   node gen-auth-json.mjs <session.json>            # dry run: print summary only (no secrets)
//   node gen-auth-json.mjs <session.json> --write    # write ~/.codex/auth.json (backs up existing file)
//   node gen-auth-json.mjs <session.json> --out <path> [--write]
//
// The script never prints token values and never touches the network.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const src = args.find((a) => !a.startsWith('--') && (args[args.indexOf(a) - 1] !== '--out'));
const write = args.includes('--write');
const outFlag = args.indexOf('--out');
const customOut = outFlag >= 0 ? args[outFlag + 1] : null;

if (!src) {
  console.error('usage: node gen-auth-json.mjs <session.json> [--write] [--out <path>]');
  process.exit(2);
}

let raw;
try {
  raw = fs.readFileSync(src, 'utf8').replace(/^\uFEFF/, '').trim();
} catch (e) {
  console.error('cannot read session file:', e.message);
  process.exit(1);
}

let session;
try {
  session = JSON.parse(raw);
} catch (e) {
  console.error('session file is not valid JSON:', e.message, '| length =', raw.length);
  process.exit(1);
}

if (!session || typeof session !== 'object' || !session.accessToken) {
  console.error('no accessToken in session JSON (is the browser really logged in to chatgpt.com?)');
  process.exit(1);
}

const b64u = (obj) =>
  Buffer.from(JSON.stringify(obj), 'utf8')
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

const accountId = session.account?.id || '';
const email = session.user?.email || '';
const planType = session.account?.planType || 'free';
const iat = Math.floor(Date.now() / 1000);
const exp = session.expires ? Math.floor(new Date(session.expires).getTime() / 1000) : iat + 30 * 24 * 3600;

// Synthetic (unsigned) id_token — same shape the upstream extension builds.
const header = { alg: 'none', typ: 'JWT', cpa_synthetic: true };
const payload = {
  iat,
  exp,
  'https://api.openai.com/auth': {
    chatgpt_account_id: accountId,
    chatgpt_plan_type: planType,
    chatgpt_user_id: session.user?.id || '',
    user_id: session.user?.id || '',
  },
  email,
};
const syntheticIdToken = `${b64u(header)}.${b64u(payload)}.synthetic`;

const auth = {
  auth_mode: 'chatgpt',
  OPENAI_API_KEY: null,
  tokens: {
    id_token: syntheticIdToken,
    access_token: session.accessToken,
    refresh_token: session.sessionToken || 'placeholder',
    account_id: accountId,
  },
  last_refresh: new Date().toISOString(),
};

function jwtExp(iso) {
  try {
    const p = JSON.parse(Buffer.from(String(iso).split('.')[1], 'base64url').toString('utf8'));
    return p.exp ? new Date(p.exp * 1000).toISOString() : null;
  } catch {
    return null;
  }
}

// Summary only — never print token values.
console.log(
  JSON.stringify(
    {
      email,
      planType,
      accountIdPresent: !!accountId,
      sessionExpires: session.expires || null,
      accessTokenExpires: jwtExp(session.accessToken),
      hasSessionToken: !!session.sessionToken,
      authProvider: session.authProvider || null,
    },
    null,
    2,
  ),
);

if (write) {
  const dir = path.join(os.homedir(), '.codex');
  const dst = customOut ? path.resolve(customOut) : path.join(dir, 'auth.json');
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  if (fs.existsSync(dst)) {
    const bak = dst + '.bak-' + new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(dst, bak);
    console.log('backup:', bak);
  }
  fs.writeFileSync(dst, JSON.stringify(auth, null, 2), { encoding: 'utf8', mode: 0o600 });
  console.log('written:', dst, '| bytes:', fs.statSync(dst).size);
  console.log('next: fully quit and reopen Codex/ChatGPT, then confirm the account name and send a test message.');
  console.log('tip: delete the temporary session file and clear the clipboard now.');
}
