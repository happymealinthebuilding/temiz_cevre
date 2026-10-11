import crypto from 'node:crypto';
import { getDb, save, nowIso } from './db.js';

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(pw, salt, 64);
  const real = Buffer.from(hash, 'hex');
  return real.length === test.length && crypto.timingSafeEqual(real, test);
}

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const SESSION_DAYS = 30;

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const db = getDb();
  db.sessions.push({ h: sha(token), userId, at: nowIso() });
  // eski oturumlari temizle
  const limit = Date.now() - SESSION_DAYS * 86400000;
  db.sessions = db.sessions.filter((s) => Date.parse(s.at) > limit);
  save();
  return token;
}

export function userFromToken(token) {
  if (!token) return null;
  const db = getDb();
  const h = sha(token);
  const s = db.sessions.find((x) => x.h === h);
  if (!s) return null;
  if (Date.parse(s.at) < Date.now() - SESSION_DAYS * 86400000) return null;
  return db.users.find((u) => u.id === s.userId) || null;
}

export function destroySession(token) {
  const db = getDb();
  const h = sha(token);
  db.sessions = db.sessions.filter((s) => s.h !== h);
  save();
}

export const isStaff = (u) => Boolean(u) && (u.role === 'moderator' || u.role === 'yetkili');
