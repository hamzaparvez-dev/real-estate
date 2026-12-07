'use strict';

const crypto = require('node:crypto');
const COOKIE = 'pe_admin';
const SESSION_SECONDS = 28800;

function sendJson(res, status, body, headers) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (headers) Object.entries(headers).forEach(([k, v]) => res.setHeader(k, v));
  res.end(JSON.stringify(body));
}

function getConfig() {
  const url = String(process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || '';
  const passwordHash = process.env.ADMIN_PASSWORD_HASH || '';
  const passwordPlain = process.env.ADMIN_PASSWORD || '';
  const authSecret = process.env.AUTH_SECRET || '';
  if (!/^https:\/\//i.test(url) || !token || !(passwordHash || passwordPlain) || !authSecret || authSecret.length < 32) {
    return null;
  }
  return { url, token, passwordHash, passwordPlain, authSecret };
}

async function redis(config, commands, endpoint = '/pipeline') {
  const r = await fetch(config.url + endpoint, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + config.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    cache: 'no-store',
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(data) || data.some((x) => x && x.error)) throw new Error('Storage unavailable');
  return data.map((x) => x.result);
}

async function command(config, cmd) {
  const r = await fetch(config.url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + config.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
    cache: 'no-store',
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data || data.error) throw new Error('Storage unavailable');
  return data.result;
}

async function readJson(req, max) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > max) throw new Error('Request too large');
    return JSON.parse(req.body.toString('utf8') || '{}');
  }
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body) > max) throw new Error('Request too large');
    return JSON.parse(req.body || '{}');
  }
  const chunks = [];
  let n = 0;
  for await (const chunk of req) {
    n += chunk.length;
    if (n > max) throw new Error('Request too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return !!host && new URL(origin).host.toLowerCase() === host;
  } catch {
    return false;
  }
}

function clientHash(req, secret) {
  const ip =
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    String((req.socket && req.socket.remoteAddress) || 'unknown');
  return crypto.createHmac('sha256', secret).update(ip).digest('hex').slice(0, 32);
}

async function rateLimit(config, req, scope, max, windowSeconds) {
  const key = 'prestige:rate:' + scope + ':' + clientHash(req, config.authSecret);
  const script =
    "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return n";
  return Number(await command(config, ['EVAL', script, 1, key, windowSeconds])) <= max;
}

function makeCookie(secret) {
  const payload = Buffer.from(
    JSON.stringify({ exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS })
  ).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return payload + '.' + signature;
}

function cookieValue(req) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i >= 0 && part.slice(0, i).trim() === COOKIE) {
      return decodeURIComponent(part.slice(i + 1).trim());
    }
  }
  return '';
}

function verifySession(req, secret) {
  const t = cookieValue(req).split('.');
  if (t.length !== 2) return false;
  const expected = crypto.createHmac('sha256', secret).update(t[0]).digest();
  let supplied;
  try {
    supplied = Buffer.from(t[1], 'base64url');
  } catch {
    return false;
  }
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return false;
  try {
    const p = JSON.parse(Buffer.from(t[0], 'base64url').toString('utf8'));
    return Number.isInteger(p.exp) && p.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

function setCookie(req, secret) {
  const secure =
    process.env.CF_PAGES === '1' ||
    process.env.VERCEL === '1' ||
    String(req.headers['x-forwarded-proto'] || '').includes('https');
  return (
    COOKIE +
    '=' +
    encodeURIComponent(makeCookie(secret)) +
    '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
    SESSION_SECONDS +
    (secure ? '; Secure' : '')
  );
}

function verifyPasswordHash(password, encoded) {
  const p = String(encoded || '').split(':');
  if (p.length !== 2 || !/^[a-f0-9]{32}$/i.test(p[0]) || !/^[a-f0-9]{128}$/i.test(p[1])) return false;
  const actual = crypto.scryptSync(password, Buffer.from(p[0], 'hex'), 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  const expected = Buffer.from(p[1], 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function verifyPasswordPlain(password, plain) {
  const a = Buffer.from(String(password || ''), 'utf8');
  const b = Buffer.from(String(plain || ''), 'utf8');
  if (!a.length || !b.length || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyPassword(password, config) {
  if (config && typeof config === 'object') {
    if (config.passwordPlain) return verifyPasswordPlain(password, config.passwordPlain);
    if (config.passwordHash) return verifyPasswordHash(password, config.passwordHash);
    return false;
  }
  return verifyPasswordHash(password, config);
}

module.exports = {
  sendJson,
  getConfig,
  redis,
  command,
  readJson,
  sameOrigin,
  rateLimit,
  verifySession,
  setCookie,
  verifyPassword,
  clientHash,
  COOKIE,
};
