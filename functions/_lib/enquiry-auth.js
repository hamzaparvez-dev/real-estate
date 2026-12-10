'use strict';

import crypto from 'node:crypto';

const COOKIE = 'pe_admin';
const SESSION_SECONDS = 28800;

/** @type {Record<string, any>} */
let runtimeEnv = {};

export function setRuntimeEnv(env) {
  runtimeEnv = env && typeof env === 'object' ? env : {};
  for (const [key, value] of Object.entries(runtimeEnv)) {
    if (typeof value === 'string') process.env[key] = value;
  }
}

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
  const passwordHash = process.env.ADMIN_PASSWORD_HASH || '';
  const passwordPlain = process.env.ADMIN_PASSWORD || '';
  const authSecret = process.env.AUTH_SECRET || '';
  const kv = runtimeEnv.PRESTIGE_KV || null;
  const url = String(process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || '';

  if (!(passwordHash || passwordPlain) || !authSecret || authSecret.length < 32) return null;

  // Prefer Cloudflare KV when bound; fall back to Upstash REST if configured.
  if (kv) return { kv, passwordHash, passwordPlain, authSecret };
  if (/^https:\/\//i.test(url) && token) return { url, token, passwordHash, passwordPlain, authSecret };
  return null;
}

async function kvReadJson(kv, key, fallback) {
  const raw = await kv.get(key);
  if (raw == null || raw === '') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function kvWriteJson(kv, key, value, expirationTtl) {
  const opts = expirationTtl ? { expirationTtl: Number(expirationTtl) } : undefined;
  await kv.put(key, JSON.stringify(value), opts);
}

function sortZset(entries) {
  return entries
    .map((e) => ({ member: String(e.member), score: Number(e.score) || 0 }))
    .sort((a, b) => (a.score === b.score ? a.member.localeCompare(b.member) : a.score - b.score));
}

async function hashGetAll(kv, key) {
  const data = await kvReadJson(kv, 'h:' + key, {});
  return data && typeof data === 'object' ? data : {};
}

async function hashSetField(kv, key, field, value) {
  const data = await hashGetAll(kv, key);
  data[field] = value;
  await kvWriteJson(kv, 'h:' + key, data);
}

async function hashGetField(kv, key, field) {
  const data = await hashGetAll(kv, key);
  return Object.prototype.hasOwnProperty.call(data, field) ? data[field] : null;
}

async function hashDelField(kv, key, field) {
  const data = await hashGetAll(kv, key);
  if (!Object.prototype.hasOwnProperty.call(data, field)) return 0;
  delete data[field];
  await kvWriteJson(kv, 'h:' + key, data);
  return 1;
}

async function zsetGet(kv, key) {
  const data = await kvReadJson(kv, 'z:' + key, []);
  return Array.isArray(data) ? sortZset(data) : [];
}

async function zsetPut(kv, key, entries) {
  await kvWriteJson(kv, 'z:' + key, sortZset(entries));
}

async function zadd(kv, key, score, member) {
  const entries = await zsetGet(kv, key);
  const next = entries.filter((e) => e.member !== member);
  next.push({ member, score: Number(score) || 0 });
  await zsetPut(kv, key, next);
  return 1;
}

async function zrem(kv, key, member) {
  const entries = await zsetGet(kv, key);
  const next = entries.filter((e) => e.member !== member);
  if (next.length === entries.length) return 0;
  await zsetPut(kv, key, next);
  return 1;
}

async function zcard(kv, key) {
  return (await zsetGet(kv, key)).length;
}

async function zrange(kv, key, start, stop) {
  const entries = await zsetGet(kv, key);
  const len = entries.length;
  let s = Number(start) || 0;
  let e = Number(stop);
  if (s < 0) s = Math.max(0, len + s);
  if (!Number.isFinite(e)) e = len - 1;
  if (e < 0) e = len + e;
  if (s >= len || e < s) return [];
  return entries.slice(s, e + 1).map((x) => x.member);
}

async function zrevrange(kv, key, start, stop) {
  const entries = (await zsetGet(kv, key)).slice().reverse();
  const len = entries.length;
  let s = Number(start) || 0;
  let e = Number(stop);
  if (s < 0) s = Math.max(0, len + s);
  if (!Number.isFinite(e)) e = len - 1;
  if (e < 0) e = len + e;
  if (s >= len || e < s) return [];
  return entries.slice(s, e + 1).map((x) => x.member);
}

async function zremrangebyrank(kv, key, start, stop) {
  const entries = await zsetGet(kv, key);
  const len = entries.length;
  let s = Number(start) || 0;
  let e = Number(stop);
  if (s < 0) s = Math.max(0, len + s);
  if (!Number.isFinite(e)) e = len - 1;
  if (e < 0) e = len + e;
  if (s >= len || e < s) return 0;
  const next = entries.slice(0, s).concat(entries.slice(e + 1));
  await zsetPut(kv, key, next);
  return len - next.length;
}

async function evalSave(kv, dataKey, indexKey, id, raw, score) {
  await hashSetField(kv, dataKey, id, raw);
  await zadd(kv, indexKey, score, id);
  const old = await zrange(kv, indexKey, 0, -5001);
  for (const oid of old) {
    await zrem(kv, indexKey, oid);
    await hashDelField(kv, dataKey, oid);
  }
  return zcard(kv, indexKey);
}

async function evalListEnquiries(kv, indexKey, dataKey, offset, limit, statusFilter, consentFilter, query) {
  const ids = await zrevrange(kv, indexKey, 0, -1);
  const out = [0, 0, 0, 0, 0];
  const off = Number(offset) || 0;
  const lim = Number(limit) || 25;
  const q = String(query || '').toLowerCase();
  for (const id of ids) {
    const raw = await hashGetField(kv, dataKey, id);
    if (!raw) continue;
    let item;
    try {
      item = JSON.parse(raw);
    } catch {
      continue;
    }
    const status = item.status || 'new';
    if (status === 'new') out[1] += 1;
    else if (status === 'contacted') out[2] += 1;
    else if (status === 'qualified') out[3] += 1;
    else if (status === 'closed') out[4] += 1;
    const consent = item.marketingConsent === true;
    const matchesStatus = statusFilter === 'all' || status === statusFilter;
    const matchesConsent =
      consentFilter === 'all' ||
      (consentFilter === 'yes' && consent) ||
      (consentFilter === 'no' && !consent);
    const haystack = String(
      (item.name || '') +
        ' ' +
        (item.phone || '') +
        ' ' +
        (item.configuration || '') +
        ' ' +
        (item.purpose || '') +
        ' ' +
        (item.message || '') +
        ' ' +
        (item.source || '')
    ).toLowerCase();
    const matchesQuery = !q || haystack.includes(q);
    if (matchesStatus && matchesConsent && matchesQuery) {
      out[0] += 1;
      if (out[0] > off && out.length - 5 < lim) out.push(raw);
    }
  }
  return out;
}

async function evalListVisitors(kv, indexKey, dataKey, limit) {
  const ids = await zrevrange(kv, indexKey, 0, -1);
  const out = [];
  const lim = Number(limit) || 500;
  const sessions = new Set();
  const pages = Object.create(null);
  let top = '';
  let topCount = 0;
  for (const id of ids) {
    const raw = await hashGetField(kv, dataKey, id);
    if (!raw) continue;
    let item;
    try {
      item = JSON.parse(raw);
    } catch {
      continue;
    }
    out.push(raw);
    if (item.sessionId) sessions.add(item.sessionId);
    const page = item.page || '';
    pages[page] = (pages[page] || 0) + 1;
    if (pages[page] > topCount) {
      top = page;
      topCount = pages[page];
    }
    if (out.length >= lim) break;
  }
  return [await zcard(kv, indexKey), sessions.size, top, out];
}

async function evalUpdate(kv, dataKey, id, status, notes, updatedAt) {
  const raw = await hashGetField(kv, dataKey, id);
  if (!raw) return null;
  let item;
  try {
    item = JSON.parse(raw);
  } catch {
    return null;
  }
  item.status = status;
  item.notes = notes;
  item.updatedAt = updatedAt;
  const encoded = JSON.stringify(item);
  await hashSetField(kv, dataKey, id, encoded);
  return encoded;
}

async function evalDelete(kv, dataKey, indexKey, id) {
  const removed = await hashDelField(kv, dataKey, id);
  await zrem(kv, indexKey, id);
  return removed;
}

async function cacheRateLimit(key, windowSeconds) {
  // Use Cache API so login/rate-limits do not consume the free KV daily write quota.
  const cache = caches.default;
  const req = new Request('https://prestige-rate.internal/' + encodeURIComponent(key));
  const hit = await cache.match(req);
  const n = (hit ? Number(await hit.text()) || 0 : 0) + 1;
  const ttl = Math.max(60, Number(windowSeconds) || 60);
  await cache.put(
    req,
    new Response(String(n), {
      headers: {
        'Content-Type': 'text/plain',
        'Cache-Control': 'public, max-age=' + ttl,
      },
    })
  );
  return n;
}

async function cacheRateClear(key) {
  try {
    await caches.default.delete(new Request('https://prestige-rate.internal/' + encodeURIComponent(key)));
  } catch (_) {}
}

async function kvCommand(kv, cmd) {
  const op = String(cmd[0] || '').toUpperCase();
  if (op === 'EVAL') {
    const script = String(cmd[1] || '');
    const keyCount = Number(cmd[2]) || 0;
    const keys = cmd.slice(3, 3 + keyCount);
    const args = cmd.slice(3 + keyCount).map(String);

    if (script.includes('HSET') && script.includes('ZADD') && script.includes('-5001')) {
      // Shared SAVE script for enquiries + visitors
      return evalSave(kv, keys[0], keys[1], args[0], args[1], args[2]);
    }
    if (script.includes('statusFilter') || script.includes('matchesConsent')) {
      return evalListEnquiries(kv, keys[0], keys[1], args[0], args[1], args[2], args[3], args[4]);
    }
    if (script.includes('unique') || script.includes('topCount') || script.includes('sessions[item.sessionId]')) {
      return evalListVisitors(kv, keys[0], keys[1], args[0]);
    }
    if (script.includes('item.status = ARGV[2]')) {
      return evalUpdate(kv, keys[0], args[0], args[1], args[2], args[3]);
    }
    if (script.includes("redis.call('HDEL'") && script.includes("redis.call('ZREM'")) {
      return evalDelete(kv, keys[0], keys[1], args[0]);
    }
    if (script.includes('INCR') && script.includes('EXPIRE')) {
      return cacheRateLimit(keys[0], args[0]);
    }
    throw new Error('Unsupported EVAL script');
  }

  if (op === 'GET') return kv.get('s:' + cmd[1]);
  if (op === 'SET') {
    const key = 's:' + cmd[1];
    const value = String(cmd[2] ?? '');
    try {
      if (String(cmd[3] || '').toUpperCase() === 'EX') {
        await kv.put(key, value, { expirationTtl: Math.max(60, Number(cmd[4]) || 60) });
      } else {
        await kv.put(key, value);
      }
    } catch (e) {
      // Geo/cache writes are best-effort; never break auth/CRM on KV daily limits.
      if (String(e && e.message || e).includes('limit exceeded')) return 'OK';
      throw e;
    }
    return 'OK';
  }
  if (op === 'DEL') {
    const key = String(cmd[1] || '');
    if (key.startsWith('prestige:rate:')) {
      await cacheRateClear(key);
      return 1;
    }
    try {
      await kv.delete('s:' + key);
      await kv.delete('h:' + key);
      await kv.delete('z:' + key);
    } catch (_) {}
    return 1;
  }
  if (op === 'HGET') return hashGetField(kv, cmd[1], cmd[2]);
  if (op === 'HSET') {
    await hashSetField(kv, cmd[1], cmd[2], cmd[3]);
    return 1;
  }
  if (op === 'HDEL') return hashDelField(kv, cmd[1], cmd[2]);
  if (op === 'HMGET') {
    const data = await hashGetAll(kv, cmd[1]);
    return cmd.slice(2).map((field) => (Object.prototype.hasOwnProperty.call(data, field) ? data[field] : null));
  }
  if (op === 'ZADD') return zadd(kv, cmd[1], cmd[2], cmd[3]);
  if (op === 'ZREM') return zrem(kv, cmd[1], cmd[2]);
  if (op === 'ZCARD') return zcard(kv, cmd[1]);
  if (op === 'ZRANGE') return zrange(kv, cmd[1], cmd[2], cmd[3]);
  if (op === 'ZREVRANGE') return zrevrange(kv, cmd[1], cmd[2], cmd[3]);
  if (op === 'ZREMRANGEBYRANK') return zremrangebyrank(kv, cmd[1], cmd[2], cmd[3]);
  throw new Error('Unsupported command ' + op);
}

async function redis(config, commands, endpoint = '/pipeline') {
  if (config.kv) {
    const out = [];
    for (const cmd of commands) out.push(await kvCommand(config.kv, cmd));
    return out;
  }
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
  if (config.kv) return kvCommand(config.kv, cmd);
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
  // Always prefer Cache API on Cloudflare so auth keeps working when KV write quota is exhausted.
  try {
    return Number(await cacheRateLimit(key, windowSeconds)) <= max;
  } catch (_) {
    if (config.kv) return true;
  }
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

export {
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
