// Uctan uca duman testi: gercek sunucuyu gecici veri klasoruyla baslatir ve ana akislari dener.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-'));
const root = path.resolve(import.meta.dirname, '..');
let proc;

async function call(method, url, body, token) {
  const res = await fetch(BASE + url, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* json degil */ }
  return { status: res.status, json, text };
}
const cli = (...args) => new Promise((resolve, reject) => {
  const p = spawn('node', ['server/cli.js', ...args], { cwd: root, env: { ...process.env, DATA_DIR: DATA } });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  p.on('close', (c) => (c === 0 ? resolve(out) : reject(new Error(out))));
});

before(async () => {
  const out = await cli('seed');
  globalThis.__modPass = /şifre: (\S+)/.exec(out.split('Moderatör')[1] || '')?.[1];
  proc = spawn('node', ['server/index.js'], { cwd: root, env: { ...process.env, DATA_DIR: DATA, PORT: String(PORT) } });
  await new Promise((resolve, reject) => {
    proc.stdout.on('data', (d) => { if (String(d).includes('çalışıyor')) resolve(); });
    proc.on('error', reject);
    setTimeout(() => reject(new Error('sunucu açılmadı')), 8000);
  });
});
after(() => { proc?.kill(); fs.rmSync(DATA, { recursive: true, force: true }); });

test('statik dosyalar ve kural dosyasi sunulur', async () => {
  for (const p of ['/', '/style.css', '/js/app.js', '/shared/rules.js', '/vendor/leaflet/leaflet.js']) {
    const r = await call('GET', p);
    assert.equal(r.status, 200, p);
  }
  assert.equal((await call('GET', '/../server/db.js')).status === 200, false);
  assert.equal((await call('GET', '/uploads/../../config.json')).status === 200, false);
});

test('kayit, giris, yetkisiz erisim', async () => {
  assert.equal((await call('GET', '/api/reports')).status, 401);
  const bad = await call('POST', '/api/register', { ad: 'A B', email: 'a@b.com', password: 'sifre1234', adult: true });
  assert.equal(bad.status, 400); // kvkk yok
  const ok = await call('POST', '/api/register', { ad: 'Test Bir', email: 't1@test.com', password: 'sifre1234', adult: true, kvkk: true });
  assert.equal(ok.status, 200);
  assert.ok(ok.json.token);
  const dup = await call('POST', '/api/register', { ad: 'Test Bir', email: 't1@test.com', password: 'sifre1234', adult: true, kvkk: true });
  assert.notEqual(dup.status, 200);
  const login = await call('POST', '/api/login', { email: 't1@test.com', password: 'yanlis-sifre' });
  assert.equal(login.status, 401);
});

test('bildirim, birlestirme, dogrulama, tehlike, etkinlik, ay kapatma', async () => {
  const reg = async (n) => (await call('POST', '/api/register', { ad: 'Kisi ' + n, email: `k${n}@test.com`, password: 'sifre1234', adult: true, kvkk: true })).json.token;
  const [a, b, c, d] = [await reg(1), await reg(2), await reg(3), await reg(4)];

  // pilot disi konum reddedilir
  assert.equal((await call('POST', '/api/reports', { typeId: 'cop', size: 1, persistence: 1, lat: 41, lng: 29 }, a)).status, 400);

  const rep = await call('POST', '/api/reports', { typeId: 'cop', size: 2, persistence: 2, lat: 38.4575, lng: 27.2255, description: 'deneme' }, a);
  assert.equal(rep.status, 200);
  assert.equal(rep.json.report.level, 'bilgi');
  const id = rep.json.report.id;

  // ayni yere ikinci bildirim birlestirilir ve onay sayilir
  const dup = await call('POST', '/api/reports', { typeId: 'cop', size: 2, persistence: 2, lat: 38.45752, lng: 27.22551 }, b);
  assert.equal(dup.json.merged, true);
  assert.equal(dup.json.report.id, id);
  // yazar kendi bildirimini onaylayarak dogrulatamaz
  await call('POST', `/api/reports/${id}/confirm`, { answer: 'seen' }, a);
  assert.equal((await call('GET', '/api/reports/' + id, undefined, a)).json.report.status, 'bildirildi');
  await call('POST', `/api/reports/${id}/confirm`, { answer: 'seen' }, c);
  const ver = await call('GET', '/api/reports/' + id, undefined, d);
  assert.equal(ver.json.report.status, 'dogrulandi');

  // tehlike: e-posta taslagi olusur, etkinlik acilamaz
  const haz = await call('POST', '/api/reports', { typeId: 'tehlikeli_atik', size: 1, persistence: 1, lat: 38.463, lng: 27.22 }, a);
  assert.equal(haz.json.report.level, 'tehlike');
  assert.equal(haz.json.report.forwarded.status, 'taslak');
  const ev0 = await call('POST', '/api/events', { reportId: haz.json.report.id, safety: 'dusuk', startsAt: new Date(Date.now() + 3600e3).toISOString(), durationHours: 2, meetingPoint: 'Giris', capacity: 5 }, a);
  assert.equal(ev0.status, 400);

  // etkinlik: yuksek risk vatandasa kapali
  const body = { reportId: id, title: 'Test temizligi', safety: 'dusuk', startsAt: new Date(Date.now() + 1800e3).toISOString(), durationHours: 2, meetingPoint: 'Fen Fakultesi onu', capacity: 5, checklist: ['Eldiven'] };
  assert.equal((await call('POST', '/api/events', { ...body, safety: 'yuksek' }, a)).status, 403);
  const ev = await call('POST', '/api/events', body, a);
  assert.equal(ev.status, 200);
  const eid = ev.json.event.id;
  const code = ev.json.event.code;
  assert.match(code, /^\d{4}$/);
  assert.equal((await call('GET', '/api/events/' + eid, undefined, b)).json.event.code, undefined); // kod yalniz duzenleyene
  // rapor, giris yapan olmadan gonderilemez
  const early = await call('POST', `/api/events/${eid}/after`, { kgGeri: 1, kgGenel: 1, prevention: 'Kutu konacak' }, a);
  assert.equal(early.status, 400);
  assert.equal((await call('POST', `/api/events/${eid}/rsvp`, { role: 'katilimci' }, b)).status, 200);
  assert.equal((await call('POST', `/api/events/${eid}/checkin`, { code: '0000' }, b)).status, 400);
  assert.equal((await call('POST', `/api/events/${eid}/checkin`, { code }, b)).status, 200);
  const aft = await call('POST', `/api/events/${eid}/after`, { kgGeri: 2, kgGenel: 4, prevention: 'Alana ikinci kutu konacak' }, a);
  assert.equal(aft.status, 200);
  assert.equal(aft.json.event.after.participants, 1);
  const done = await call('GET', '/api/reports/' + id, undefined, b);
  assert.equal(done.json.report.status, 'cozuldu');
  const prof = await call('GET', '/api/profile', undefined, b);
  assert.equal(prof.json.stats.hours, 2);
  assert.equal(prof.json.stats.kg, 6);

  // yonetici islemleri
  const mod = await call('POST', '/api/login', { email: 'mod@temizcevre.test', password: globalThis.__modPass });
  assert.equal(mod.status, 200);
  const m = mod.json.token;
  assert.equal((await call('GET', '/api/admin/summary', undefined, a)).status, 403);
  const sum = await call('GET', '/api/admin/summary', undefined, m);
  assert.equal(sum.status, 200);
  const outbox = await call('GET', '/api/admin/outbox', undefined, m);
  assert.ok(outbox.json.outbox.some((x) => x.reportId === haz.json.report.id && x.status === 'bekliyor'));
  assert.equal((await call('POST', `/api/reports/${haz.json.report.id}/forward`, { status: 'gonderildi', note: 'mail atildi' }, m)).status, 200);

  // ay kapat: demo kullanici Ayse 9 jetonla baslar, bu ay bildirimci birincisi olunca fidan hakki dogar
  const month = sum.json.currentMonth;
  const closed = await call('POST', '/api/admin/close-month', { month }, m);
  assert.equal(closed.status, 200, closed.text);
  assert.ok(closed.json.result.awards.length >= 1);
  assert.equal(closed.json.result.trees.length, 1);
  assert.equal((await call('POST', '/api/admin/close-month', { month }, m)).status, 409); // iki kez kapanmaz
  const ayse = (await call('POST', '/api/login', { email: 'ayse@demo.test', password: 'demo1234' })).json.token;
  const ap = await call('GET', '/api/profile', undefined, ayse);
  assert.equal(ap.json.trees.length, 1);
  const cert = await call('GET', '/api/certificate/' + ap.json.trees[0].id, undefined, ayse);
  assert.equal(cert.status, 200);
  assert.match(cert.text, /<html/i);
  assert.equal((await call('GET', '/api/certificate/' + ap.json.trees[0].id, undefined, b)).status, 404); // baskasi goremez

  // geri bildirim ve test olcumleri
  assert.equal((await call('POST', '/api/feedback', { ease: 5, wouldUse: 4, comment: 'guzel' }, b)).status, 200);
  assert.equal((await call('POST', '/api/feedback', { ease: 9, wouldUse: 4 }, b)).status, 400);
  const csv = await call('GET', '/api/admin/testlog.csv', undefined, m);
  assert.equal(csv.status, 200);
  assert.match(csv.text, /Kisi 2/);
});

test('kullanici metni HTML olarak donmez (JSON) ve buyuk govde reddedilir', async () => {
  const t = (await call('POST', '/api/register', { ad: '<img src=x onerror=alert(1)>', email: 'xss@test.com', password: 'sifre1234', adult: true, kvkk: true })).json.token;
  const prof = await call('GET', '/api/profile', undefined, t);
  assert.equal(prof.status, 200);
  const big = await fetch(BASE + '/api/reports', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify({ photo: 'x'.repeat(9 * 1024 * 1024) }) }).catch(() => ({ status: 413 }));
  assert.ok([413, 400].includes(big.status));
});

test('siddet: 4 puan bilgi olmali', async () => {
  const { computeSeverity } = await import('../shared/rules.js');
  assert.equal(computeSeverity({ typeId: 'cop', size: 2, persistence: 2 }).level, 'bilgi');
  assert.equal(computeSeverity({ typeId: 'cop', size: 3, persistence: 3 }).level, 'uyari');
  assert.equal(computeSeverity({ typeId: 'tehlikeli_atik', size: 1, persistence: 1 }).level, 'tehlike');
  assert.equal(computeSeverity({ typeId: 'cop', size: 1, persistence: 1, hazard: ['yanici'] }).level, 'tehlike');
  assert.equal(computeSeverity({ typeId: 'bulanik', size: 1, persistence: 1 }).level, 'uyari'); // su minimum uyari
});
