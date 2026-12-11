import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from './config.js';
import { getSetting, setSetting } from './db.js';

const COOKIE = 'gh_auth';
const MAX_AGE_MS = 30 * 24 * 3600 * 1000;

let secret = getSetting('cookie_secret');
if (!secret) setSetting('cookie_secret', (secret = crypto.randomBytes(32).toString('hex')));

// Password is part of the key, so changing it logs out existing sessions.
const sign = (ts: string) => crypto.createHmac('sha256', `${secret}:${config.adminPassword}`).update(ts).digest('hex');

function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
}

export function isAuthed(req: Request): boolean {
  const [ts, sig] = (readCookie(req, COOKIE) ?? '').split('.');
  if (!ts || !sig || Date.now() - Number(ts) > MAX_AGE_MS) return false;
  const want = Buffer.from(sign(ts));
  const got = Buffer.from(sig);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (isAuthed(req)) return next();
  res.status(401).json({ error: 'not logged in' });
}

const failures = new Map<string, { n: number; until: number }>();

export async function login(req: Request, res: Response) {
  const ip = req.ip ?? '?';
  const f = failures.get(ip);
  if (f && f.n >= 5 && Date.now() < f.until) return res.status(429).json({ error: 'too many attempts, wait a minute' });

  const pw = Buffer.from(String(req.body?.password ?? ''));
  const want = Buffer.from(config.adminPassword);
  const ok = pw.length === want.length && crypto.timingSafeEqual(pw, want);
  if (!ok) {
    const n = (f && Date.now() < f.until ? f.n : 0) + 1;
    failures.set(ip, { n, until: Date.now() + 60_000 });
    await new Promise((r) => setTimeout(r, 600));
    return res.status(401).json({ error: 'wrong password' });
  }
  failures.delete(ip);
  const ts = String(Date.now());
  res.cookie(COOKIE, `${ts}.${sign(ts)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    maxAge: MAX_AGE_MS,
  });
  res.json({ ok: true });
}

export function logout(_req: Request, res: Response) {
  res.clearCookie(COOKIE);
  res.json({ ok: true });
}
