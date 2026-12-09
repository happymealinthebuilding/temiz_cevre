// Is kurallari: kullanici olusturma, ay sonu odul hesabi, sertifika, test istatistikleri, CSV.
import fs from 'node:fs';
import path from 'node:path';
import { getDb, save, newId, nowIso, config, CERT_DIR, EXPORT_DIR } from './db.js';
import { hashPassword } from './auth.js';
import { monthKey, LEADERBOARD_CATEGORIES, getType, STATUS } from '../shared/rules.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function createUser({ ad, email, password, role = 'vatandas', adult = true, certConsent = true, demo = false }) {
  const db = getDb();
  ad = String(ad || '').trim();
  email = String(email || '').trim().toLowerCase();
  if (ad.length < 2 || ad.length > 60) throw new HttpError(400, 'Ad 2 ile 60 karakter arasında olmalı.');
  if (!EMAIL_RE.test(email) || email.length > 120) throw new HttpError(400, 'Geçerli bir e-posta girin.');
  if (String(password || '').length < 8) throw new HttpError(400, 'Şifre en az 8 karakter olmalı.');
  if (!['vatandas', 'moderator', 'yetkili'].includes(role)) throw new HttpError(400, 'Geçersiz rol.');
  if (db.users.some((u) => u.email === email)) throw new HttpError(409, 'Bu e-posta ile zaten bir hesap var.');
  const user = {
    id: newId('u_'),
    ad,
    email,
    pass: hashPassword(password),
    role,
    adult: Boolean(adult),
    certConsent: Boolean(certConsent),
    publicName: true,
    trust: 0,
    createdAt: nowIso(),
    demo: Boolean(demo),
  };
  db.users.push(user);
  save();
  return user;
}

export function logAction(userId, type, meta = {}) {
  const db = getDb();
  db.testlog.push({ at: nowIso(), userId, type, ...meta });
}

export function shortName(u) {
  if (!u) return 'Silinmiş kullanıcı';
  if (!u.publicName) return 'Anonim';
  const p = u.ad.trim().split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1][0].toUpperCase()}.` : p[0];
}

// ---------- Ay sonu siralama ve oduller ----------

export function computeMonth(month) {
  const db = getDb();
  const reporter = new Map(); // userId -> {value, actions}
  const volunteer = new Map();
  const cleaner = new Map();
  const bump = (map, userId, value, actions = 1) => {
    const cur = map.get(userId) || { value: 0, actions: 0 };
    cur.value += value;
    cur.actions += actions;
    map.set(userId, cur);
  };
  for (const r of db.reports) {
    if (r.status === 'kaldirildi' || !r.verifiedAt) continue;
    if (monthKey(r.verifiedAt) === month) bump(reporter, r.authorId, 1);
  }
  for (const e of db.events) {
    if (!e.after || monthKey(e.after.at) !== month) continue;
    for (const c of e.after.credits || []) {
      bump(volunteer, c.userId, c.hours);
      if (c.kg > 0) bump(cleaner, c.userId, c.kg);
    }
  }
  const toList = (map) =>
    [...map.entries()].map(([userId, v]) => ({ userId, value: Math.round(v.value * 100) / 100, actions: v.actions })).sort((a, b) => b.value - a.value);
  return { bildirimci: toList(reporter), gonullu: toList(volunteer), temizleyici: toList(cleaner) };
}

// Beraberlikte yer paylasilir: ayni deger = ayni sira. Ilk 3 sira odul alir.
export function rankWithTies(list, min) {
  const eligible = list.filter((x) => x.actions >= min && x.value > 0);
  let rank = 0;
  let prev = null;
  const out = [];
  for (const x of eligible) {
    if (x.value !== prev) {
      rank += 1;
      prev = x.value;
    }
    out.push({ ...x, rank });
  }
  return out;
}

export function coinTotal(userId) {
  const db = getDb();
  const earned = db.rewards.filter((r) => r.userId === userId).reduce((s, r) => s + r.coins, 0);
  const spent = db.trees.filter((t) => t.userId === userId).length * config.coinsPerTree;
  return { earned, spent, balance: earned - spent };
}

export function closeMonth(month, { force = false } = {}) {
  const db = getDb();
  if (!/^\d{4}-\d{2}$/.test(month)) throw new HttpError(400, 'Ay biçimi YYYY-AA olmalı (ör. 2026-11).');
  if (db.closedMonths.some((m) => m.month === month)) throw new HttpError(409, `${month} ayı zaten kapatılmış.`);
  const current = monthKey(nowIso());
  if (month >= current && !(force && config.allowCloseCurrentMonth)) {
    throw new HttpError(400, 'Devam eden ay kapatılamaz.');
  }
  const stats = computeMonth(month);
  const awards = [];
  for (const cat of Object.keys(LEADERBOARD_CATEGORIES)) {
    const ranked = rankWithTies(stats[cat], config.minActionsPerCategory).filter((x) => x.rank <= 3);
    for (const x of ranked) {
      const reward = { id: newId('rw_'), userId: x.userId, month, category: cat, rank: x.rank, value: x.value, coins: 1, at: nowIso() };
      db.rewards.push(reward);
      awards.push(reward);
    }
  }
  db.closedMonths.push({ month, at: nowIso(), awards: awards.length });
  const newTrees = [];
  const touched = [...new Set(awards.map((a) => a.userId))];
  for (const userId of touched) {
    let { balance } = coinTotal(userId);
    while (balance >= config.coinsPerTree) {
      newTrees.push(createTree(userId));
      balance -= config.coinsPerTree;
    }
  }
  save();
  return { month, awards, trees: newTrees };
}

function createTree(userId) {
  const db = getDb();
  const user = db.users.find((u) => u.id === userId);
  const tree = {
    id: newId('tr_'),
    userId,
    coinsSpent: config.coinsPerTree,
    status: 'dikilecek', // dikilecek -> dikildi
    at: nowIso(),
    certificate: null,
  };
  const file = `${tree.id}.html`;
  fs.writeFileSync(path.join(CERT_DIR, file), certificateHtml(user, tree));
  tree.certificate = file;
  db.trees.push(tree);
  const body =
    `Merhaba ${user.ad},\n\n${config.coinsPerTree} jeton biriktirdiğin için senin adına bir fidan dikilecek. ` +
    `Sertifikan ekte (${file}) ve uygulamadaki profilinde. Dikim alanı: ${config.treePlantingArea}.\n\nTemiz Çevre ekibi`;
  db.outbox.push({
    id: newId('mail_'),
    to: user.email,
    subject: 'Temiz Çevre: fidan sertifikan',
    body,
    attachment: file,
    treeId: tree.id,
    status: user.certConsent ? 'bekliyor' : 'izin-yok',
    at: nowIso(),
  });
  return tree;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function certificateHtml(user, tree) {
  const date = new Date(tree.at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' });
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Fidan Sertifikası</title>
<style>
@page{size:A4 landscape;margin:0}
body{margin:0;font-family:Arial,Helvetica,sans-serif;background:#fff;color:#1b3a2a}
.c{box-sizing:border-box;width:297mm;height:210mm;padding:18mm;border:8px double #2e7d4f;text-align:center;display:flex;flex-direction:column;justify-content:center}
h1{font-size:40px;margin:0 0 8px;color:#1f5e3a}
h2{font-size:34px;margin:24px 0;color:#0b3d24}
p{font-size:18px;line-height:1.5;margin:6px 0}
small{display:block;margin-top:28px;color:#555}
</style></head><body><div class="c">
<h1>Fidan Sertifikası</h1>
<p>Temiz Çevre topluluğuna katkıları için</p>
<h2>${esc(user.ad)}</h2>
<p>adına ${esc(date)} tarihinde bir fidan dikilmek üzere kayıt altına alınmıştır.</p>
<p>Dikim alanı: ${esc(config.treePlantingArea)}</p>
<p>Tür: ${esc(config.treeSpecies)}</p>
<small>Sertifika no: ${esc(tree.id)}</small>
</div></body></html>`;
}

// ---------- Test istatistikleri ----------

export function testStats() {
  const db = getDb();
  const testers = db.users.filter((u) => u.role === 'vatandas' && !u.demo && !u.historical);
  const rows = testers.map((u) => {
    const mine = db.testlog.filter((l) => l.userId === u.id);
    const has = (t) => mine.some((l) => l.type === t);
    const fb = db.feedback.find((f) => f.userId === u.id);
    return {
      id: u.id,
      ad: u.ad,
      email: u.email,
      kayit: u.createdAt,
      gorev1_bildirim: has('rapor'),
      gorev2_onay: mine.some((l) => l.type === 'onay' && !l.own),
      gorev3_etkinlik: has('etkinlik_olustur') || has('rsvp'),
      geribildirim: Boolean(fb),
      kolaylik: fb ? fb.ease : '',
      tekrar_kullanir: fb ? fb.wouldUse : '',
      yorum: fb ? fb.comment : '',
      islem_sayisi: mine.length,
    };
  });
  const n = rows.length || 1;
  const pct = (k) => Math.round((rows.filter((r) => r[k]).length / n) * 100);
  const fbs = db.feedback.filter((f) => testers.some((u) => u.id === f.userId));
  const avg = (k) => (fbs.length ? Math.round((fbs.reduce((s, f) => s + f[k], 0) / fbs.length) * 10) / 10 : null);
  return {
    testerCount: rows.length,
    gorev1: pct('gorev1_bildirim'),
    gorev2: pct('gorev2_onay'),
    gorev3: pct('gorev3_etkinlik'),
    feedbackCount: fbs.length,
    kolaylikOrt: avg('ease'),
    tekrarOrt: avg('wouldUse'),
    rows,
  };
}

// ---------- CSV ----------

const csvCell = (v) => {
  let s = v === null || v === undefined ? '' : String(v);
  // CSV enjeksiyonuna karsi: formul gibi baslayan hucreleri etkisizlestir
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};

export function toCsv(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  return '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\r\n') + '\r\n';
}

export function exportAll() {
  const db = getDb();
  const stats = testStats();
  const files = {
    'test_katilimcilari.csv': stats.rows,
    'bildirimler.csv': db.reports.map((r) => ({
      id: r.id,
      tarih: r.createdAt,
      kategori: r.category,
      tur: getType(r.typeId)?.ad,
      siddet: r.severity,
      seviye: r.level,
      durum: STATUS[r.status],
      dogrulanma: r.verifiedAt || '',
      cozum: r.resolvedAt || '',
      tekrar_noktasi: r.repeatHotspot ? 'evet' : '',
      enlem: r.lat,
      boylam: r.lng,
      onay_sayisi: r.confirmations.length,
    })),
    'etkinlikler.csv': db.events.map((e) => ({
      id: e.id,
      baslik: e.title,
      baslangic: e.startsAt,
      durum: e.status,
      kayit: e.rsvps.length,
      giris_yapan: e.checkins.length,
      geri_donusum_kg: e.after?.kgGeri ?? '',
      genel_atik_kg: e.after?.kgGenel ?? '',
    })),
    'islem_kaydi.csv': db.testlog.map((l) => ({ zaman: l.at, kullanici: l.userId, islem: l.type, ayrinti: l.reportId || l.eventId || '' })),
    'geri_bildirim.csv': db.feedback.map((f) => ({ zaman: f.at, kullanici: f.userId, kolaylik: f.ease, tekrar_kullanir: f.wouldUse, yorum: f.comment })),
  };
  const written = [];
  for (const [name, rows] of Object.entries(files)) {
    fs.writeFileSync(path.join(EXPORT_DIR, name), toCsv(rows) || '﻿');
    written.push(name);
  }
  return { dir: EXPORT_DIR, files: written };
}
