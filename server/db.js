// Basit JSON dosya veritabani. Tum veri data/db.json icinde durur; VS Code'da acip okuyabilir,
// elle duzenleyebilirsiniz. Dosya disaridan degisirse (VS Code, CLI) sunucu bir sonraki istekte yeniden okur.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT_DIR = ROOT;
export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const CERT_DIR = path.join(DATA_DIR, 'certificates');
export const EXPORT_DIR = path.join(DATA_DIR, 'export');
const DB_FILE = path.join(DATA_DIR, 'db.json');

export const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));

const COLLECTIONS = ['users', 'sessions', 'reports', 'events', 'campaigns', 'posts', 'rewards', 'trees', 'closedMonths', 'outbox', 'testlog', 'feedback'];

let db = null;
let lastMtime = 0;
const mtime = () => {
  try { return fs.statSync(DB_FILE).mtimeMs; } catch { return 0; }
};

function emptyDb() {
  const d = {};
  for (const c of COLLECTIONS) d[c] = [];
  return d;
}

export function load() {
  for (const dir of [DATA_DIR, UPLOAD_DIR, CERT_DIR, EXPORT_DIR]) fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    for (const c of COLLECTIONS) if (!Array.isArray(db[c])) db[c] = [];
    lastMtime = mtime();
  } else {
    db = emptyDb();
    save();
  }
  return db;
}

export function getDb() {
  if (!db) load();
  else if (mtime() !== lastMtime) {
    // dosya disaridan degisti (elle duzenleme veya CLI): yeniden oku; bozuksa eski veriyle devam et
    const keep = db;
    try { load(); } catch (e) {
      db = keep;
      lastMtime = mtime();
      console.error('db.json okunamadı (JSON hatası olabilir), bellekteki veri kullanılıyor:', e.message);
    }
  }
  return db;
}

export function save() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
  lastMtime = mtime();
}

export function resetDb() {
  db = emptyDb();
  for (const dir of [UPLOAD_DIR, CERT_DIR, EXPORT_DIR]) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
  }
  save();
  return db;
}

export const newId = (prefix) => prefix + crypto.randomBytes(5).toString('hex');
export const nowIso = () => new Date().toISOString();

// data:image/... base64 -> dosya. Yalnizca jpeg/png/webp kabul edilir, uzantiyi dosya imzasindan belirleriz.
export function saveImage(dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length < 100 || buf.length > 4 * 1024 * 1024) return null;
  let ext = null;
  if (buf[0] === 0xff && buf[1] === 0xd8) ext = 'jpg';
  else if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) ext = 'png';
  else if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') ext = 'webp';
  if (!ext) return null;
  const name = newId('img_') + '.' + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  return '/uploads/' + name;
}
