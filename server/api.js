// REST API: tum uc noktalar burada. Girdiler dogrulanir, kullanici metinleri tarayicida kacislanir.
import fs from 'node:fs';
import path from 'node:path';
import { getDb, save, newId, nowIso, config, saveImage, CERT_DIR } from './db.js';
import { createSession, destroySession, verifyPassword, userFromToken, isStaff } from './auth.js';
import { HttpError, createUser, logAction, shortName, computeMonth, rankWithTies, coinTotal, closeMonth, testStats, toCsv, exportAll } from './services.js';
import { purgeDemo } from './seed.js';
import {
  TYPES, getType, computeSeverity, haversine, monthKey, STATUS, OPEN_STATUSES, FORWARD_STATUS, SOURCE_LABEL,
  HAZARD_FLAGS, SAFETY, EVENT_ROLES, CAMPAIGN_TARGETS, LEADERBOARD_CATEGORIES, LEADERBOARD_UNITS,
} from '../shared/rules.js';

const H = 3600 * 1000;
const routes = [];
function route(method, pattern, handler, opts = {}) {
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$');
  routes.push({ method, re, handler, opts });
}

// ---------- dogrulama yardimcilari ----------
const bad = (m) => new HttpError(400, m);
function str(v, min, max, name) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length < min || s.length > max) throw bad(`${name} ${min}-${max} karakter olmalı.`);
  return s;
}
function optStr(v, max, name) {
  if (v === undefined || v === null || v === '') return '';
  return str(v, 0, max, name);
}
function int(v, min, max, name) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${name} ${min} ile ${max} arasında bir tam sayı olmalı.`);
  return n;
}
function num(v, min, max, name) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw bad(`${name} ${min} ile ${max} arasında olmalı.`);
  return n;
}
function oneOf(v, list, name) {
  if (!list.includes(v)) throw bad(`Geçersiz ${name}.`);
  return v;
}
const need = (cond, status, msg) => {
  if (!cond) throw new HttpError(status, msg);
};

// kaba hiz siniri (bellekte)
const hits = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) throw new HttpError(429, 'Çok fazla deneme. Biraz sonra tekrar deneyin.');
  arr.push(now);
  hits.set(key, arr);
}

// ---------- gorunum donusturuculer ----------
const userById = (id) => getDb().users.find((u) => u.id === id);

function latestAnswers(r) {
  const m = new Map();
  for (const c of r.confirmations) m.set(c.userId, c);
  return [...m.values()];
}

function requiredConfirmations(r) {
  const a = userById(r.authorId);
  return a && a.trust < -2 ? config.lowTrustConfirmationsRequired : config.confirmationsRequired;
}

function isStale(r) {
  const t = getType(r.typeId);
  if (!t || !t.fastHours || !OPEN_STATUSES.includes(r.status)) return false;
  const touches = latestAnswers(r).filter((a) => a.answer !== 'gone').map((a) => Date.parse(a.at));
  const last = Math.max(Date.parse(r.createdAt), ...touches);
  return Date.now() - last > t.fastHours * H;
}

function viewReport(r, me) {
  const db = getDb();
  const ans = latestAnswers(r);
  const counts = { seen: 0, still: 0, gone: 0, worse: 0 };
  ans.forEach((a) => (counts[a.answer] += 1));
  const t = getType(r.typeId);
  const mine = me ? ans.find((a) => a.userId === me.id) : null;
  const post = db.posts.find((p) => p.type === 'oncesi_sonrasi' && p.reportId === r.id);
  return {
    id: r.id, category: r.category, typeId: r.typeId, typeName: t ? t.ad : r.typeId, title: r.title,
    source: r.source, sourceLabel: SOURCE_LABEL[r.source], size: r.size, persistence: r.persistence,
    severity: r.severity, level: r.level, hazard: r.hazardFlags, description: r.description, photo: r.photo,
    lat: r.lat, lng: r.lng, status: r.status, createdAt: r.createdAt, verifiedAt: r.verifiedAt || null,
    resolvedAt: r.resolvedAt || null, resolvedBy: r.resolvedBy || null,
    authorId: r.authorId, authorName: shortName(userById(r.authorId)), mine: Boolean(me && me.id === r.authorId),
    myAnswer: mine ? mine.answer : null, counts, supports: r.supports.length, iSupport: Boolean(me && r.supports.includes(me.id)),
    stale: isStale(r), repeatHotspot: Boolean(r.repeatHotspot), mergedCount: r.mergedCount || 0,
    forwarded: r.forwarded || null, required: requiredConfirmations(r), demo: Boolean(r.demo),
    events: db.events.filter((e) => e.reportId === r.id).map((e) => ({ id: e.id, title: e.title, startsAt: e.startsAt, status: e.status })),
    beforeAfter: post ? { before: post.beforePhoto, after: post.afterPhoto } : null,
  };
}

function viewEvent(e, me) {
  const db = getDb();
  const r = db.reports.find((x) => x.id === e.reportId);
  const org = userById(e.organizerId);
  const isOrg = Boolean(me && (me.id === e.organizerId || isStaff(me)));
  const mineRsvp = me ? e.rsvps.find((x) => x.userId === me.id) : null;
  return {
    id: e.id, reportId: e.reportId, reportTitle: r ? r.title : '', reportLevel: r ? r.level : null, reportCategory: r ? r.category : null,
    lat: r ? r.lat : null, lng: r ? r.lng : null, photo: r ? r.photo : null,
    organizerId: e.organizerId, organizerName: shortName(org), mine: isOrg,
    title: e.title, startsAt: e.startsAt, durationHours: e.durationHours, meetingPoint: e.meetingPoint, capacity: e.capacity,
    safety: e.safety, checklist: e.checklist, sortingPlan: e.sortingPlan, riskChecklist: e.riskChecklist, status: e.status,
    rsvpCount: e.rsvps.length, myRole: mineRsvp ? mineRsvp.role : null, myCheckin: Boolean(me && e.checkins.some((c) => c.userId === me.id)),
    checkinCount: e.checkins.length,
    code: isOrg ? e.code : undefined,
    attendees: isOrg ? e.rsvps.map((x) => ({ name: shortName(userById(x.userId)), role: x.role, checkedIn: e.checkins.some((c) => c.userId === x.userId) })) : undefined,
    after: e.after ? { kgGeri: e.after.kgGeri, kgGenel: e.after.kgGenel, prevention: e.after.prevention, afterPhoto: e.after.afterPhoto, at: e.after.at, hoursEach: e.after.hoursEach, participants: e.after.credits.length } : null,
    demo: Boolean(e.demo),
  };
}

function viewCampaign(c, me) {
  return {
    id: c.id, title: c.title, description: c.description, target: c.target, targetLabel: CAMPAIGN_TARGETS[c.target],
    status: c.status, origin: c.origin, reportId: c.reportId || null, createdAt: c.createdAt,
    authorName: shortName(userById(c.authorId)), supports: c.supports.length, iSupport: Boolean(me && c.supports.includes(me.id)),
    mine: Boolean(me && (me.id === c.authorId || isStaff(me))), demo: Boolean(c.demo),
  };
}

function viewPost(p, me) {
  return {
    id: p.id, type: p.type, caption: p.caption, photo: p.photo, beforePhoto: p.beforePhoto || null, afterPhoto: p.afterPhoto || null,
    reportId: p.reportId || null, authorName: shortName(userById(p.authorId)), createdAt: p.createdAt,
    supports: p.supports.length, iSupport: Boolean(me && p.supports.includes(me.id)), demo: Boolean(p.demo),
  };
}

const publicUser = (u) => ({ id: u.id, ad: u.ad, email: u.email, role: u.role, adult: u.adult, certConsent: u.certConsent, publicName: u.publicName });

// ---------- kimlik ----------
route('POST', '/api/register', ({ body, ip }) => {
  rateLimit('reg:' + ip, 20, 3600 * 1000);
  need(body.kvkk === true, 400, 'Devam etmek için aydınlatma metnini onaylamalısınız.');
  const adult = body.adult === true;
  need(adult || body.guardian === true, 400, '18 yaşından küçükseniz veli onayı gerekir.');
  const user = createUser({ ad: body.ad, email: body.email, password: body.password, adult, certConsent: body.certConsent !== false });
  logAction(user.id, 'kayit');
  save();
  return { token: createSession(user.id), user: publicUser(user) };
}, { auth: false });

route('POST', '/api/login', ({ body, ip }) => {
  const email = String(body.email || '').trim().toLowerCase();
  rateLimit('login:' + ip + ':' + email, 8, 10 * 60 * 1000);
  const user = getDb().users.find((u) => u.email === email);
  need(user && verifyPassword(String(body.password || ''), user.pass), 401, 'E-posta veya şifre hatalı.');
  logAction(user.id, 'giris');
  save();
  return { token: createSession(user.id), user: publicUser(user) };
}, { auth: false });

route('POST', '/api/logout', ({ token }) => {
  destroySession(token);
  return { ok: true };
});

route('GET', '/api/me', ({ user }) => ({ user: publicUser(user) }));

route('POST', '/api/me/settings', ({ user, body }) => {
  if (typeof body.publicName === 'boolean') user.publicName = body.publicName;
  if (typeof body.certConsent === 'boolean') user.certConsent = body.certConsent;
  save();
  return { user: publicUser(user) };
});

route('DELETE', '/api/me', ({ user, token }) => {
  // hesabi ve kisisel verileri sil; bildirimler anonimlestirilir
  const db = getDb();
  need(!isStaff(user), 400, 'Yönetici hesapları buradan silinemez.');
  db.users = db.users.filter((u) => u.id !== user.id);
  db.sessions = db.sessions.filter((s) => s.userId !== user.id);
  db.outbox = db.outbox.filter((m) => m.to !== user.email);
  db.feedback = db.feedback.filter((f) => f.userId !== user.id);
  for (const r of db.reports) if (r.authorId === user.id) r.authorId = 'silindi';
  save();
  return { ok: true };
});

route('GET', '/api/config', () => ({
  appName: config.appName, mapCenter: config.mapCenter, coinsPerTree: config.coinsPerTree,
  minActions: config.minActionsPerCategory, dedupMeters: config.dedupMeters,
}), { auth: false });

// ---------- bildirimler ----------
route('GET', '/api/reports', ({ user, query }) => {
  let list = getDb().reports.filter((r) => r.status !== 'kaldirildi');
  if (query.cat) list = list.filter((r) => r.category === query.cat);
  return { reports: list.map((r) => viewReport(r, user)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
});

route('GET', '/api/reports/:id', ({ user, params }) => {
  const r = getDb().reports.find((x) => x.id === params.id && x.status !== 'kaldirildi');
  need(r, 404, 'Bildirim bulunamadı.');
  return { report: viewReport(r, user) };
});

route('POST', '/api/reports', ({ user, body }) => {
  const db = getDb();
  const t = getType(body.typeId);
  need(t, 400, 'Geçersiz tür.');
  const size = int(body.size, 1, 3, 'Boyut');
  const persistence = int(body.persistence, 1, 3, 'Kalıcılık');
  const lat = num(body.lat, -90, 90, 'Enlem');
  const lng = num(body.lng, -180, 180, 'Boylam');
  const b = config.pilotBounds;
  need(lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng, 400, 'Konum pilot bölgenin (İzmir) dışında.');
  const hazard = Array.isArray(body.hazard) ? [...new Set(body.hazard.filter((h) => HAZARD_FLAGS.some((f) => f.id === h)))] : [];
  const description = optStr(body.description, 500, 'Açıklama');
  const sev = computeSeverity({ typeId: t.id, size, persistence, hazard });

  // 30 m icinde ayni turde acik bildirim varsa birlestir
  const dup = db.reports.find((r) => r.typeId === t.id && OPEN_STATUSES.includes(r.status) && haversine(r.lat, r.lng, lat, lng) <= config.dedupMeters);
  if (dup) {
    dup.mergedCount = (dup.mergedCount || 0) + 1;
    if (dup.authorId !== user.id) {
      dup.confirmations.push({ userId: user.id, answer: 'seen', at: nowIso() });
      evaluate(dup);
    }
    logAction(user.id, 'onay', { reportId: dup.id, own: dup.authorId === user.id, merged: true });
    save();
    return { merged: true, report: viewReport(dup, user) };
  }

  const photo = body.photo ? saveImage(body.photo) : null;
  need(!body.photo || photo, 400, 'Fotoğraf geçersiz (JPEG, PNG veya WebP, en fazla 4 MB).');
  const repeat = db.reports.some((r) => r.status === 'cozuldu' && r.resolvedAt && Date.now() - Date.parse(r.resolvedAt) < 90 * 24 * H && haversine(r.lat, r.lng, lat, lng) <= 50);
  const r = {
    id: newId('r_'), authorId: user.id, category: t.cat, typeId: t.id, title: t.ad, source: t.source, size, persistence,
    typeScore: t.typeScore, severity: sev.score, level: sev.level, hazardFlags: hazard, description, photo, lat, lng,
    status: 'bildirildi', createdAt: nowIso(), verifiedAt: null, resolvedAt: null, resolvedBy: null,
    confirmations: [], supports: [], mergedCount: 0, forwarded: null, repeatHotspot: repeat, demo: false,
  };
  db.reports.push(r);
  if (r.level === 'tehlike') {
    r.forwarded = { status: 'taslak', at: nowIso(), updates: [] };
    db.outbox.push({
      id: newId('mail_'), to: config.municipalityEmail, status: 'bekliyor', at: nowIso(), reportId: r.id,
      subject: `Tehlikeli atık / kirlilik bildirimi (${r.title})`,
      body: `Temiz Çevre uygulamasında tehlike seviyesinde bir bildirim yapıldı.\nTür: ${r.title}\nKonum: ${lat.toFixed(5)}, ${lng.toFixed(5)}\nTarih: ${r.createdAt}\nAçıklama: ${description || '-'}\nTehlike işaretleri: ${hazard.length ? hazard.join(', ') : t.forceHazard ? 'tehlikeli tür' : '-'}\nHarita: https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`,
    });
  }
  logAction(user.id, 'rapor', { reportId: r.id });
  save();
  return { merged: false, report: viewReport(r, user) };
});

// Dogrulama ve cozum kurallari
function evaluate(r) {
  const answers = latestAnswers(r);
  const confirmers = answers.filter((a) => a.userId !== r.authorId && (a.answer === 'seen' || a.answer === 'still' || a.answer === 'worse'));
  const staffConfirm = confirmers.some((a) => isStaff(userById(a.userId)));
  if (r.status === 'bildirildi' && (confirmers.length >= requiredConfirmations(r) || staffConfirm)) {
    r.status = 'dogrulandi';
    r.verifiedAt = nowIso();
    const author = userById(r.authorId);
    if (author && !r.trustCredited) {
      author.trust += 1;
      r.trustCredited = true;
    }
  }
  const gone = answers.filter((a) => a.answer === 'gone' && Date.now() - Date.parse(a.at) < 48 * H);
  if (OPEN_STATUSES.includes(r.status) && gone.length >= 3) {
    r.status = 'cozuldu';
    r.resolvedAt = nowIso();
    r.resolvedBy = 'topluluk';
  }
}

route('POST', '/api/reports/:id/confirm', ({ user, params, body }) => {
  const db = getDb();
  const r = db.reports.find((x) => x.id === params.id && x.status !== 'kaldirildi');
  need(r, 404, 'Bildirim bulunamadı.');
  const answer = oneOf(body.answer, ['seen', 'still', 'gone', 'worse'], 'cevap');
  r.confirmations.push({ userId: user.id, answer, at: nowIso() });
  evaluate(r);
  logAction(user.id, 'onay', { reportId: r.id, own: r.authorId === user.id });
  save();
  return { report: viewReport(r, user) };
});

route('POST', '/api/reports/:id/support', ({ user, params }) => {
  const r = getDb().reports.find((x) => x.id === params.id);
  need(r, 404, 'Bildirim bulunamadı.');
  r.supports = r.supports.includes(user.id) ? r.supports.filter((i) => i !== user.id) : [...r.supports, user.id];
  save();
  return { report: viewReport(r, user) };
});

route('POST', '/api/reports/:id/status', ({ user, params, body }) => {
  const r = getDb().reports.find((x) => x.id === params.id);
  need(r, 404, 'Bildirim bulunamadı.');
  const status = oneOf(body.status, Object.keys(STATUS), 'durum');
  r.status = status;
  if (status === 'dogrulandi' && !r.verifiedAt) r.verifiedAt = nowIso();
  if (status === 'cozuldu') {
    r.resolvedAt = nowIso();
    r.resolvedBy = 'yonetici';
  }
  if (status === 'kaldirildi') {
    const a = userById(r.authorId);
    if (a) a.trust -= 2;
  }
  save();
  return { report: viewReport(r, user) };
}, { staff: true });

route('POST', '/api/reports/:id/forward', ({ user, params, body }) => {
  const r = getDb().reports.find((x) => x.id === params.id);
  need(r, 404, 'Bildirim bulunamadı.');
  const status = oneOf(body.status, ['gonderildi', 'alindi', 'islemde', 'cozuldu'], 'durum');
  const note = optStr(body.note, 300, 'Not');
  r.forwarded = r.forwarded || { status: 'taslak', at: nowIso(), updates: [] };
  r.forwarded.status = status;
  r.forwarded.updates.push({ at: nowIso(), by: shortName(user), status, note });
  if (status === 'gonderildi') for (const m of getDb().outbox) if (m.reportId === r.id && m.status === 'bekliyor') m.status = 'gonderildi';
  if (status === 'cozuldu') {
    r.status = 'cozuldu';
    r.resolvedAt = nowIso();
    r.resolvedBy = 'yetkili';
  }
  save();
  return { report: viewReport(r, user) };
}, { staff: true });

// ---------- etkinlikler ----------
route('GET', '/api/events', ({ user }) => ({ events: getDb().events.map((e) => viewEvent(e, user)).sort((a, b) => a.startsAt.localeCompare(b.startsAt)) }));

route('GET', '/api/events/:id', ({ user, params }) => {
  const e = getDb().events.find((x) => x.id === params.id);
  need(e, 404, 'Etkinlik bulunamadı.');
  return { event: viewEvent(e, user) };
});

route('POST', '/api/events', ({ user, body }) => {
  const db = getDb();
  const r = db.reports.find((x) => x.id === body.reportId);
  need(r && OPEN_STATUSES.includes(r.status), 404, 'Bu bildirim için etkinlik oluşturulamaz.');
  need(r.level !== 'tehlike', 400, 'Tehlike seviyesindeki bildirimler için gönüllü etkinliği açılamaz. Yetkililere iletilir.');
  const safety = oneOf(body.safety, Object.keys(SAFETY), 'risk seviyesi');
  need(safety !== 'yuksek' || isStaff(user), 403, 'Yüksek riskli etkinlikleri yalnızca doğrulanmış kurumlar açabilir.');
  if (r.category === 'su') need(body.riskChecklist === true, 400, 'Su kenarındaki etkinlikler için risk kontrol listesini onaylamalısınız.');
  const startsAt = new Date(str(body.startsAt, 10, 40, 'Başlangıç')).toISOString();
  need(Date.parse(startsAt) > Date.now() - 2 * H && Date.parse(startsAt) < Date.now() + 365 * 24 * H, 400, 'Başlangıç zamanı geçersiz.');
  const checklist = Array.isArray(body.checklist) ? body.checklist.slice(0, 12).map((c) => str(c, 1, 80, 'Liste öğesi')) : [];
  const e = {
    id: newId('e_'), reportId: r.id, organizerId: user.id,
    title: optStr(body.title, 80, 'Başlık') || `${r.title} temizliği`,
    startsAt, durationHours: num(body.durationHours, 0.5, 12, 'Süre'),
    meetingPoint: str(body.meetingPoint, 3, 120, 'Buluşma noktası'), capacity: int(body.capacity, 2, 500, 'Kontenjan'),
    safety, checklist, sortingPlan: optStr(body.sortingPlan, 300, 'Ayrıştırma planı'),
    riskChecklist: body.riskChecklist === true, status: 'planli',
    code: String(Math.floor(1000 + Math.random() * 9000)), rsvps: [], checkins: [], after: null, createdAt: nowIso(), demo: false,
  };
  db.events.push(e);
  if (['bildirildi', 'dogrulandi'].includes(r.status)) r.status = 'etkinlik_planlandi';
  logAction(user.id, 'etkinlik_olustur', { eventId: e.id });
  save();
  return { event: viewEvent(e, user) };
});

route('POST', '/api/events/:id/rsvp', ({ user, params, body }) => {
  const e = getDb().events.find((x) => x.id === params.id);
  need(e && e.status === 'planli', 404, 'Etkinlik bulunamadı veya tamamlandı.');
  if (body.cancel === true) {
    e.rsvps = e.rsvps.filter((x) => x.userId !== user.id);
  } else {
    need(user.adult || e.safety === 'dusuk', 403, '18 yaşından küçükler yalnızca düşük riskli etkinliklere katılabilir.');
    const role = oneOf(body.role || 'katilimci', Object.keys(EVENT_ROLES), 'rol');
    need(e.rsvps.length < e.capacity || e.rsvps.some((x) => x.userId === user.id), 409, 'Kontenjan dolu.');
    const cur = e.rsvps.find((x) => x.userId === user.id);
    if (cur) cur.role = role;
    else {
      e.rsvps.push({ userId: user.id, role, at: nowIso() });
      logAction(user.id, 'rsvp', { eventId: e.id });
    }
  }
  save();
  return { event: viewEvent(e, user) };
});

route('POST', '/api/events/:id/checkin', ({ user, params, body }) => {
  const db = getDb();
  const e = db.events.find((x) => x.id === params.id);
  need(e && e.status === 'planli', 404, 'Etkinlik bulunamadı veya tamamlandı.');
  need(e.rsvps.some((x) => x.userId === user.id), 400, 'Önce etkinliğe katılım kaydı yapmalısınız.');
  const start = Date.parse(e.startsAt);
  const w = config.checkinWindowHours * H;
  need(Date.now() >= start - 2 * H && Date.now() <= start + e.durationHours * H + w, 400, 'Giriş zamanı dışındasınız.');
  rateLimit('checkin:' + user.id + e.id, 10, 10 * 60 * 1000);
  need(String(body.code || '').trim() === e.code, 400, 'Kod yanlış.');
  if (!e.checkins.some((c) => c.userId === user.id)) e.checkins.push({ userId: user.id, at: nowIso() });
  const r = db.reports.find((x) => x.id === e.reportId);
  if (r && r.status !== 'cozuldu') r.status = 'devam_ediyor';
  logAction(user.id, 'checkin', { eventId: e.id });
  save();
  return { event: viewEvent(e, user) };
});

route('POST', '/api/events/:id/after', ({ user, params, body }) => {
  const db = getDb();
  const e = db.events.find((x) => x.id === params.id);
  need(e && e.status === 'planli', 404, 'Etkinlik bulunamadı veya zaten tamamlandı.');
  need(user.id === e.organizerId || isStaff(user), 403, 'Raporu yalnızca düzenleyen gönderebilir.');
  need(e.checkins.length >= 1, 400, 'Raporlamadan önce en az bir katılımcının giriş yapması gerekir.');
  const kgGeri = num(body.kgGeri, 0, 5000, 'Geri dönüştürülebilir (kg)');
  const kgGenel = num(body.kgGenel, 0, 5000, 'Genel atık (kg)');
  const prevention = str(body.prevention, 5, 400, 'Bunun tekrarını ne önler?');
  let afterPhoto = null;
  if (body.afterPhoto) {
    afterPhoto = saveImage(body.afterPhoto);
    need(afterPhoto, 400, 'Sonrası fotoğrafı geçersiz.');
  }
  const r = db.reports.find((x) => x.id === e.reportId);
  const kgEach = (kgGeri + kgGenel) / e.checkins.length;
  const credits = e.checkins.map((c) => ({ userId: c.userId, hours: e.durationHours, kg: Math.round(kgEach * 100) / 100 }));
  e.after = { at: nowIso(), kgGeri, kgGenel, prevention, afterPhoto, hoursEach: e.durationHours, credits };
  e.status = 'tamamlandi';
  if (r) {
    r.status = 'cozuldu';
    r.resolvedAt = nowIso();
    r.resolvedBy = 'etkinlik';
    db.posts.push({
      id: newId('p_'), type: 'oncesi_sonrasi', authorId: e.organizerId, caption: `${e.title}: ${(kgGeri + kgGenel).toFixed(1)} kg atık toplandı.`,
      beforePhoto: r.photo, afterPhoto, photo: afterPhoto, reportId: r.id, eventId: e.id, supports: [], createdAt: nowIso(), demo: false,
    });
    db.campaigns.push({
      id: newId('c_'), authorId: e.organizerId, title: `${r.title}: tekrarını önleme`, description: prevention, target: 'diger',
      status: 'aktif', origin: 'etkinlik', reportId: r.id, eventId: e.id, supports: [], createdAt: nowIso(), demo: false,
    });
  }
  logAction(user.id, 'after', { eventId: e.id });
  save();
  return { event: viewEvent(e, user) };
});

// ---------- kampanyalar ve paylasimlar ----------
route('GET', '/api/campaigns', ({ user }) => ({ campaigns: getDb().campaigns.map((c) => viewCampaign(c, user)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }));

route('POST', '/api/campaigns', ({ user, body }) => {
  const db = getDb();
  let reportId = null;
  if (body.reportId) {
    need(db.reports.some((r) => r.id === body.reportId), 400, 'Bildirim bulunamadı.');
    reportId = body.reportId;
  }
  const c = {
    id: newId('c_'), authorId: user.id, title: str(body.title, 5, 100, 'Başlık'), description: str(body.description, 10, 600, 'Açıklama'),
    target: oneOf(body.target, Object.keys(CAMPAIGN_TARGETS), 'hedef'), status: 'aktif', origin: 'kullanici', reportId, supports: [user.id], createdAt: nowIso(), demo: false,
  };
  db.campaigns.push(c);
  logAction(user.id, 'kampanya');
  save();
  return { campaign: viewCampaign(c, user) };
});

route('POST', '/api/campaigns/:id/support', ({ user, params }) => {
  const c = getDb().campaigns.find((x) => x.id === params.id);
  need(c, 404, 'Kampanya bulunamadı.');
  c.supports = c.supports.includes(user.id) ? c.supports.filter((i) => i !== user.id) : [...c.supports, user.id];
  save();
  return { campaign: viewCampaign(c, user) };
});

route('POST', '/api/campaigns/:id/status', ({ user, params, body }) => {
  const c = getDb().campaigns.find((x) => x.id === params.id);
  need(c, 404, 'Kampanya bulunamadı.');
  need(c.authorId === user.id || isStaff(user), 403, 'Yetkiniz yok.');
  c.status = oneOf(body.status, ['aktif', 'tamamlandi'], 'durum');
  save();
  return { campaign: viewCampaign(c, user) };
});

route('GET', '/api/posts', ({ user }) => {
  const posts = getDb().posts
    .filter((p) => p.type !== 'hikaye' || Date.now() - Date.parse(p.createdAt) < 24 * H)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 60);
  return { posts: posts.map((p) => viewPost(p, user)) };
});

route('POST', '/api/posts', ({ user, body }) => {
  const photo = saveImage(body.photo);
  need(photo, 400, 'Hikaye için geçerli bir fotoğraf gerekir.');
  const p = { id: newId('p_'), type: 'hikaye', authorId: user.id, caption: optStr(body.caption, 200, 'Yazı'), photo, supports: [], createdAt: nowIso(), demo: false };
  getDb().posts.push(p);
  logAction(user.id, 'hikaye');
  save();
  return { post: viewPost(p, user) };
});

route('POST', '/api/posts/:id/support', ({ user, params }) => {
  const p = getDb().posts.find((x) => x.id === params.id);
  need(p, 404, 'Paylaşım bulunamadı.');
  p.supports = p.supports.includes(user.id) ? p.supports.filter((i) => i !== user.id) : [...p.supports, user.id];
  save();
  return { post: viewPost(p, user) };
});

// ---------- siralama, profil, geri bildirim ----------
route('GET', '/api/leaderboard', ({ user, query }) => {
  const db = getDb();
  const current = monthKey(nowIso());
  const month = /^\d{4}-\d{2}$/.test(query.month || '') ? query.month : current;
  const closed = db.closedMonths.some((m) => m.month === month);
  const months = [...new Set([current, ...db.closedMonths.map((m) => m.month)])].sort().reverse();
  const stats = computeMonth(month);
  const categories = {};
  for (const cat of Object.keys(LEADERBOARD_CATEGORIES)) {
    const ranked = rankWithTies(stats[cat], config.minActionsPerCategory);
    const mineRaw = stats[cat].find((x) => x.userId === user.id);
    const mineRanked = ranked.find((x) => x.userId === user.id);
    categories[cat] = {
      ad: LEADERBOARD_CATEGORIES[cat], unit: LEADERBOARD_UNITS[cat],
      top: ranked.filter((x) => x.rank <= 3).map((x) => ({ rank: x.rank, name: shortName(userById(x.userId)), value: x.value, mine: x.userId === user.id })),
      me: mineRaw ? { value: mineRaw.value, actions: mineRaw.actions, rank: mineRanked ? mineRanked.rank : null, eligible: Boolean(mineRanked) } : null,
    };
  }
  return { month, months, closed, minActions: config.minActionsPerCategory, categories };
});

route('GET', '/api/profile', ({ user }) => {
  const db = getDb();
  const coins = coinTotal(user.id);
  const mineLog = db.testlog.filter((l) => l.userId === user.id);
  const has = (t) => mineLog.some((l) => l.type === t);
  let hours = 0;
  let kg = 0;
  for (const e of db.events) for (const c of e.after?.credits || []) if (c.userId === user.id) { hours += c.hours; kg += c.kg; }
  return {
    user: publicUser(user),
    coins: { balance: coins.balance, perTree: config.coinsPerTree, toNext: Math.max(0, config.coinsPerTree - coins.balance) },
    stats: {
      reports: db.reports.filter((r) => r.authorId === user.id && r.status !== 'kaldirildi').length,
      verified: db.reports.filter((r) => r.authorId === user.id && r.verifiedAt && r.status !== 'kaldirildi').length,
      hours: Math.round(hours * 10) / 10, kg: Math.round(kg * 10) / 10,
      events: db.events.filter((e) => e.checkins.some((c) => c.userId === user.id)).length,
    },
    trees: db.trees.filter((t) => t.userId === user.id).map((t) => ({ id: t.id, status: t.status, at: t.at })),
    rewards: db.rewards.filter((r) => r.userId === user.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20).map((r) => ({ month: r.month, category: LEADERBOARD_CATEGORIES[r.category], rank: r.rank })),
    tasks: {
      gorev1: has('rapor'),
      gorev2: db.testlog.some((l) => l.userId === user.id && l.type === 'onay' && !l.own),
      gorev3: has('etkinlik_olustur') || has('rsvp'),
      feedback: db.feedback.some((f) => f.userId === user.id),
    },
  };
});

route('POST', '/api/feedback', ({ user, body }) => {
  const db = getDb();
  db.feedback = db.feedback.filter((f) => f.userId !== user.id);
  db.feedback.push({
    userId: user.id, at: nowIso(), ease: int(body.ease, 1, 5, 'Kolaylık'), wouldUse: int(body.wouldUse, 1, 5, 'Tekrar kullanma'),
    comment: optStr(body.comment, 600, 'Yorum'),
  });
  logAction(user.id, 'geri_bildirim');
  save();
  return { ok: true };
});

// sertifika dosyasi (sahibi veya yonetici)
route('GET', '/api/certificate/:id', ({ user, params }) => {
  const t = getDb().trees.find((x) => x.id === params.id);
  need(t && (t.userId === user.id || isStaff(user)), 404, 'Sertifika bulunamadı.');
  const file = path.join(CERT_DIR, path.basename(t.certificate));
  need(fs.existsSync(file), 404, 'Sertifika dosyası bulunamadı.');
  return { raw: fs.readFileSync(file, 'utf8'), contentType: 'text/html; charset=utf-8' };
});

// ---------- yonetim ----------
route('GET', '/api/admin/summary', () => {
  const db = getDb();
  const s = testStats();
  const reports = db.reports.filter((r) => r.status !== 'kaldirildi');
  return {
    counts: {
      users: db.users.filter((u) => u.role === 'vatandas').length,
      reports: reports.length,
      verified: reports.filter((r) => r.verifiedAt).length,
      hazard: reports.filter((r) => r.level === 'tehlike').length,
      resolved: reports.filter((r) => r.status === 'cozuldu').length,
      events: db.events.length, eventsDone: db.events.filter((e) => e.status === 'tamamlandi').length,
      campaigns: db.campaigns.length,
      kg: Math.round(db.events.reduce((t, e) => t + (e.after ? e.after.kgGeri + e.after.kgGenel : 0), 0) * 10) / 10,
      repeat: reports.filter((r) => r.repeatHotspot).length,
    },
    test: { testerCount: s.testerCount, gorev1: s.gorev1, gorev2: s.gorev2, gorev3: s.gorev3, feedbackCount: s.feedbackCount, kolaylikOrt: s.kolaylikOrt, tekrarOrt: s.tekrarOrt },
    testers: s.rows,
    closedMonths: db.closedMonths,
    currentMonth: monthKey(nowIso()),
  };
}, { staff: true });

route('GET', '/api/admin/users', () => ({
  users: getDb().users.map((u) => ({ id: u.id, ad: u.ad, email: u.email, role: u.role, adult: u.adult, trust: u.trust, demo: Boolean(u.demo), createdAt: u.createdAt })),
}), { staff: true });

route('POST', '/api/admin/users', ({ body }) => {
  const u = createUser({ ad: body.ad, email: body.email, password: body.password, role: body.role || 'vatandas', adult: body.adult !== false });
  logAction(u.id, 'kayit', { manual: true });
  save();
  return { user: publicUser(u) };
}, { staff: true });

route('GET', '/api/admin/outbox', () => ({ outbox: [...getDb().outbox].sort((a, b) => b.at.localeCompare(a.at)), trees: getDb().trees }), { staff: true });

route('POST', '/api/admin/outbox/:id/sent', ({ params }) => {
  const m = getDb().outbox.find((x) => x.id === params.id);
  need(m, 404, 'Kayıt bulunamadı.');
  m.status = 'gonderildi';
  save();
  return { ok: true };
}, { staff: true });

route('POST', '/api/admin/trees/:id/planted', ({ params }) => {
  const t = getDb().trees.find((x) => x.id === params.id);
  need(t, 404, 'Fidan kaydı bulunamadı.');
  t.status = 'dikildi';
  t.plantedAt = nowIso();
  save();
  return { ok: true };
}, { staff: true });

route('POST', '/api/admin/close-month', ({ body }) => ({ result: closeMonth(String(body.month || ''), { force: true }) }), { staff: true });

route('POST', '/api/admin/purge-demo', () => {
  purgeDemo();
  return { ok: true };
}, { staff: true });

route('GET', '/api/admin/testlog.csv', () => {
  const s = testStats();
  return { raw: toCsv(s.rows), contentType: 'text/csv; charset=utf-8', download: 'test_katilimcilari.csv' };
}, { staff: true });

route('POST', '/api/admin/export', () => ({ result: exportAll() }), { staff: true });

// ---------- yonlendirici ----------
export async function handleApi(req, url, body, ip) {
  const route0 = routes.find((r) => r.method === req.method && r.re.test(url.pathname));
  if (!route0) throw new HttpError(404, 'Bulunamadı.');
  const params = route0.re.exec(url.pathname).groups || {};
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const user = userFromToken(token);
  if (route0.opts.auth !== false) need(user, 401, 'Giriş yapmalısınız.');
  if (route0.opts.staff) need(isStaff(user), 403, 'Bu işlem için yetkiniz yok.');
  const query = Object.fromEntries(url.searchParams.entries());
  return route0.handler({ user, body: body || {}, params, query, ip, token });
}
