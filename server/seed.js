// Tanitim (demo) verisi. Hepsi "demo: true" ile isaretlidir ve purgeDemo() ile tek seferde silinir.
// Konumlar Ege Universitesi / Bornova civarinda yaklasik noktalardir; olaylar kurgusaldir.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb, save, newId, nowIso, UPLOAD_DIR } from './db.js';
import { createUser } from './services.js';
import { computeSeverity, getType } from '../shared/rules.js';

const H = 3600 * 1000;
const ago = (hours) => new Date(Date.now() - hours * H).toISOString();
const inHours = (hours) => new Date(Date.now() + hours * H).toISOString();

export function seedDemo() {
  const db = getDb();
  if (db.users.some((u) => u.demo)) return { skipped: true };

  let modPassword = null;
  let mod = db.users.find((u) => u.role === 'moderator');
  if (!mod) {
    modPassword = crypto.randomBytes(6).toString('base64url');
    mod = createUser({ ad: 'Moderatör', email: 'mod@temizcevre.test', password: modPassword, role: 'moderator' });
  }

  const mk = (ad, email, extra = {}) => createUser({ ad, email, password: 'demo1234', demo: true, ...extra });
  const ayse = mk('Ayşe Demir', 'ayse@demo.test');
  const mehmet = mk('Mehmet Kaya', 'mehmet@demo.test');
  const elif = mk('Elif Yılmaz', 'elif@demo.test');
  const can = mk('Can Bulut', 'can@demo.test');
  const zeynep = mk('Zeynep Tan', 'zeynep@demo.test');
  const burak = mk('Burak Şahin', 'burak@demo.test', { adult: false });
  const selin = mk('Selin Arslan', 'selin@demo.test');
  const deniz = mk('Deniz Koç', 'deniz@demo.test');
  const emre = mk('Emre Çelik', 'emre@demo.test');
  const gizem = mk('Gizem Aydın', 'gizem@demo.test');
  const oguz = mk('Oğuz Demir', 'oguz@demo.test');
  const melis = mk('Melis Kurt', 'melis@demo.test');
  const ece = mk('Ece Yurt (Belediye yetkilisi)', 'yetkili@demo.test', { role: 'yetkili' });
  oguz.publicName = false; // sıralamada "Anonim" görünür

  const mkReport = ({ author, typeId, size, persistence, hazard = [], lat, lng, description, hoursAgo, confirmBy = [], extra = {} }) => {
    const t = getType(typeId);
    const sev = computeSeverity({ typeId, size, persistence, hazard });
    const r = {
      id: newId('r_'), authorId: author.id, category: t.cat, typeId, title: t.ad, source: t.source, size, persistence, typeScore: t.typeScore,
      severity: sev.score, level: sev.level, hazardFlags: hazard, description, photo: null, lat, lng, status: 'bildirildi',
      createdAt: ago(hoursAgo), verifiedAt: null, resolvedAt: null, resolvedBy: null, confirmations: [], supports: [], mergedCount: 0,
      forwarded: null, repeatHotspot: false, demo: true, ...extra,
    };
    confirmBy.forEach((u, i) => r.confirmations.push({ userId: u.id, answer: 'seen', at: ago(hoursAgo - 1 - i * 0.2) }));
    if (confirmBy.length >= 2) {
      r.status = 'dogrulandi';
      r.verifiedAt = ago(Math.max(0.5, hoursAgo - 2));
      author.trust += 1;
      r.trustCredited = true;
    }
    db.reports.push(r);
    return r;
  };

  mkReport({ author: ayse, typeId: 'cop', size: 2, persistence: 2, lat: 38.4566, lng: 27.2288, description: 'Fen Fakültesi arkasındaki yeşil alanda dağınık plastik ve ambalaj atıkları (demo verisi).', hoursAgo: 30, confirmBy: [mehmet, elif] });
  mkReport({ author: ayse, typeId: 'tasan_kutu', size: 2, persistence: 1, lat: 38.4551, lng: 27.2262, description: 'Kampüs girişindeki çöp kutusu taşmış (demo verisi).', hoursAgo: 20, confirmBy: [can, zeynep] });
  mkReport({ author: ayse, typeId: 'kacak_dokum', size: 2, persistence: 3, lat: 38.4608, lng: 27.2201, description: 'Boş arsada moloz ve hafriyat dökümü (demo verisi).', hoursAgo: 12, confirmBy: [mehmet, can] });
  mkReport({ author: mehmet, typeId: 'kopuk', size: 2, persistence: 1, lat: 38.4592, lng: 27.2243, description: 'Dere kenarında su yüzeyinde beyaz köpük (demo verisi).', hoursAgo: 3, confirmBy: [elif] });
  const haz = mkReport({ author: elif, typeId: 'tehlikeli_atik', size: 1, persistence: 3, hazard: ['zehirli'], lat: 38.4631, lng: 27.216, description: 'Terk edilmiş binanın yanında etiketsiz varil (demo verisi). Dokunulmadı.', hoursAgo: 8, confirmBy: [mehmet, ayse] });
  haz.forwarded = { status: 'taslak', at: ago(8), updates: [] };
  db.outbox.push({
    id: newId('mail_'), to: 'cevre@bornova.example', status: 'bekliyor', at: ago(8), reportId: haz.id, subject: 'Tehlikeli atık / kirlilik bildirimi (demo)',
    body: 'Demo bildirimi: etiketsiz varil. Konum: 38.46310, 27.21600',
  });

  const planned = mkReport({ author: zeynep, typeId: 'bulanik', size: 2, persistence: 1, lat: 38.458, lng: 27.225, description: 'Dere suyu çamurlu ve bulanık, kıyıda atıklar var (demo verisi).', hoursAgo: 40, confirmBy: [ayse, can] });
  planned.status = 'etkinlik_planlandi';
  db.events.push({
    id: newId('e_'), reportId: planned.id, organizerId: zeynep.id, title: 'Dere kenarı temizliği', startsAt: inHours(72), durationHours: 2,
    meetingPoint: 'Köprü başındaki durak', capacity: 20, safety: 'orta', checklist: ['Eldiven', 'Çöp torbası', 'Kapalı ayakkabı'],
    sortingPlan: 'Cam, metal ve plastik ayrı torbalara; geri kalanı genel atığa.', riskChecklist: true, status: 'planli', code: '4821',
    rsvps: [{ userId: zeynep.id, role: 'guvenlik', at: ago(30) }, { userId: ayse.id, role: 'katilimci', at: ago(20) }], checkins: [], after: null, createdAt: ago(30), demo: true,
  });

  // tamamlanmis etkinlik (once/sonra)
  const done = mkReport({ author: can, typeId: 'cop', size: 3, persistence: 2, lat: 38.454, lng: 27.2299, description: 'Spor alanı çevresinde yoğun çöp (demo verisi).', hoursAgo: 60, confirmBy: [ayse, mehmet] });
  done.status = 'cozuldu';
  done.resolvedAt = ago(5);
  done.resolvedBy = 'etkinlik';
  const attendees = [can, ayse, mehmet, elif, oguz];
  db.events.push({
    id: newId('e_'), reportId: done.id, organizerId: can.id, title: 'Spor alanı temizliği', startsAt: ago(30), durationHours: 2, meetingPoint: 'Spor salonu önü',
    capacity: 15, safety: 'dusuk', checklist: ['Eldiven', 'Torba'], sortingPlan: 'Geri dönüştürülebilirler ayrı.', riskChecklist: false, status: 'tamamlandi', code: '1357',
    rsvps: attendees.map((u) => ({ userId: u.id, role: 'katilimci', at: ago(40) })), checkins: attendees.map((u) => ({ userId: u.id, at: ago(30) })),
    after: { at: ago(5), kgGeri: 7.5, kgGenel: 11, prevention: 'Alana iki ayrı atık kutusu için belediyeye talep verilecek.', afterPhoto: null, hoursEach: 2, credits: attendees.map((u) => ({ userId: u.id, hours: 2, kg: 3.7 })) },
    createdAt: ago(55), demo: true,
  });
  db.posts.push({ id: newId('p_'), type: 'oncesi_sonrasi', authorId: can.id, caption: 'Spor alanı temizliği: 18.5 kg atık toplandı.', beforePhoto: null, afterPhoto: null, photo: null, reportId: done.id, supports: [ayse.id, mehmet.id], createdAt: ago(5), demo: true });
  db.campaigns.push({
    id: newId('c_'), authorId: can.id, title: 'Spor alanı: tekrarını önleme', description: 'Alana iki ayrı atık kutusu için belediyeye talep verilecek.', target: 'belediye',
    status: 'aktif', origin: 'etkinlik', reportId: done.id, supports: [can.id, ayse.id, elif.id], createdAt: ago(5), demo: true,
  });
  db.campaigns.push({
    id: newId('c_'), authorId: elif.id, title: 'Kampüste yeniden kullanılabilir bardak haftası', description: 'Kafeteryalarda tek kullanımlık bardak yerine kendi bardağını getirenlere indirim istenecek.', target: 'kurum',
    status: 'aktif', origin: 'kullanici', reportId: null, supports: [elif.id, zeynep.id], createdAt: ago(48), demo: true,
  });

  // ---------- ek senaryolar ----------
  // Selin: düşük güven puanı (3 onay gerekir) + moderatörün kaldırdığı yanlış bildirim
  const selinRep = mkReport({ author: selin, typeId: 'cop', size: 2, persistence: 2, lat: 38.4572, lng: 27.2236, description: 'Yol kenarında çöp birikintisi (demo). Güven puanı düşük olduğu için 3 onay gerekir; şu an 2 onayı var.', hoursAgo: 9, confirmBy: [mehmet, elif] });
  selinRep.status = 'bildirildi';
  selinRep.verifiedAt = null;
  selinRep.trustCredited = false;
  mkReport({ author: selin, typeId: 'cop', size: 1, persistence: 1, lat: 38.46, lng: 27.23, description: 'Yanlış bildirim (demo): moderatör kaldırdı.', hoursAgo: 100, extra: { status: 'kaldirildi' } });
  selin.trust = -3;

  // Gizem: hızlı değişen tür (köpük) uzun süredir onaysız = "güncel olmayabilir"; ve 2 "gitmiş" yanıtı alan, bir yanıtla çözülecek bildirim
  mkReport({ author: gizem, typeId: 'kopuk', size: 1, persistence: 1, lat: 38.4601, lng: 27.2262, description: 'Dere yüzeyinde köpük (demo). Uzun süredir kimse yeniden teyit etmedi.', hoursAgo: 60 });
  const almostGone = mkReport({ author: gizem, typeId: 'tasan_kutu', size: 2, persistence: 1, lat: 38.4535, lng: 27.2208, description: 'Taşan çöp kutusu (demo). İki kişi "gitmiş" dedi; bir kişi daha derse otomatik çözülür.', hoursAgo: 10, confirmBy: [mehmet, can] });
  almostGone.confirmations.push({ userId: elif.id, answer: 'gone', at: ago(3) }, { userId: zeynep.id, answer: 'gone', at: ago(2) });

  // Deniz: tehlike seviyesinde balık ölümü; yetkili süreci "işlemde" ve e-posta gönderilmiş
  const fish = mkReport({ author: deniz, typeId: 'balik_olumu', size: 3, persistence: 3, lat: 38.469, lng: 27.214, description: 'Dere kıyısında çok sayıda ölü balık (demo). Yaklaşılmadı.', hoursAgo: 26, confirmBy: [mehmet, can] });
  fish.forwarded = {
    status: 'islemde', at: ago(25),
    updates: [
      { at: ago(24), by: 'Moderatör', status: 'gonderildi', note: 'E-posta belediyeye gönderildi.' },
      { at: ago(10), by: 'Ece Y.', status: 'alindi', note: 'Çevre ekibine yönlendirildi.' },
      { at: ago(4), by: 'Ece Y.', status: 'islemde', note: 'Su numunesi alındı.' },
    ],
  };
  db.outbox.push({ id: newId('mail_'), to: 'cevre@bornova.example', status: 'gonderildi', at: ago(25), reportId: fish.id, subject: 'Tehlikeli atık / kirlilik bildirimi (demo): balık ölümü', body: 'Demo bildirimi: dere kıyısında ölü balıklar. Konum: 38.46900, 27.21400' });
  // Deniz'in düzenlediği su kenarı etkinliği (risk kontrol listesi onaylı)
  const waterRep = mkReport({ author: deniz, typeId: 'tikali_dere', size: 2, persistence: 1, lat: 38.4655, lng: 27.221, description: 'Dere mazgalı tıkanmış, su taşıyor (demo).', hoursAgo: 14, confirmBy: [ayse, mehmet] });
  waterRep.status = 'etkinlik_planlandi';
  db.events.push({
    id: newId('e_'), reportId: waterRep.id, organizerId: deniz.id, title: 'Dere mazgalı temizliği', startsAt: inHours(120), durationHours: 2,
    meetingPoint: 'Köprü altı yaya yolu', capacity: 12, safety: 'orta', checklist: ['Eldiven', 'Kapalı ayakkabı', 'Çöp torbası'],
    sortingPlan: 'Çamur ve dal ayrı; plastikler geri dönüşüme.', riskChecklist: true, status: 'planli', code: '2468',
    rsvps: [{ userId: deniz.id, role: 'guvenlik', at: ago(12) }, { userId: ayse.id, role: 'ayristirma', at: ago(8) }], checkins: [], after: null, createdAt: ago(12), demo: true,
  });

  // Emre: tekrarlayan nokta (90 gün içinde temizlenmiş, yeniden kirlenmiş) + belediyeye kalıcı çözüm kampanyası
  const oldRep = mkReport({ author: emre, typeId: 'cop', size: 2, persistence: 2, lat: 38.4528, lng: 27.2275, description: 'Park girişinde çöp (demo). 18 gün önce temizlenmişti.', hoursAgo: 24 * 20, confirmBy: [ayse, can] });
  oldRep.status = 'cozuldu';
  oldRep.resolvedAt = ago(24 * 18);
  oldRep.resolvedBy = 'etkinlik';
  mkReport({ author: emre, typeId: 'cop', size: 2, persistence: 2, lat: 38.45282, lng: 27.22752, description: 'Aynı noktada yine çöp birikti (demo): tekrarlayan nokta.', hoursAgo: 6, confirmBy: [mehmet, zeynep], extra: { repeatHotspot: true } });
  db.campaigns.push({ id: newId('c_'), authorId: emre.id, title: 'Park girişine kalıcı çözüm: ek çöp kutusu', description: 'Aynı nokta 18 günde yeniden kirlendi. Belediyeden iki ayrı atık kutusu ve haftalık toplama istenecek.', target: 'belediye', status: 'aktif', origin: 'kullanici', reportId: null, supports: [emre.id, ayse.id, mehmet.id, can.id], createdAt: ago(5), demo: true });

  // Burak (18 yaş altı): yalnızca düşük riskli etkinliğe katılabilir. Orta riskli "Dere kenarı temizliği"ne katılmayı denerse engellenir.
  const lowRep = mkReport({ author: can, typeId: 'terk_esya', size: 1, persistence: 1, lat: 38.452, lng: 27.231, description: 'Bisiklet park alanında terk edilmiş eşya (demo).', hoursAgo: 18, confirmBy: [elif, zeynep] });
  lowRep.status = 'etkinlik_planlandi';
  db.events.push({
    id: newId('e_'), reportId: lowRep.id, organizerId: can.id, title: 'Bisiklet alanı toplama (düşük risk)', startsAt: inHours(48), durationHours: 1.5,
    meetingPoint: 'Bisiklet park alanı', capacity: 10, safety: 'dusuk', checklist: ['Eldiven', 'Torba'], sortingPlan: 'Geri dönüştürülebilirler ayrı.', riskChecklist: false,
    status: 'planli', code: '1122', rsvps: [{ userId: can.id, role: 'guvenlik', at: ago(16) }], checkins: [], after: null, createdAt: ago(16), demo: true,
  });

  // Aylık sıralama senaryosu: 2 ek tamamlanmış etkinlik. Ayşe, Can ve Oğuz 3 etkinlikte olup aynı saate ulaşır (beraberlik, 1. sıra paylaşılır).
  // Mehmet 2 etkinlikte kalır: kategoride en az 3 işlem kuralı yüzünden sıralamaya giremez.
  const mkDone = ({ title, org, attendees, hours, kgGeri, kgGenel, hoursAgo, lat, lng, typeId, prevention, code }) => {
    const rep = mkReport({ author: org, typeId, size: 2, persistence: 2, lat, lng, description: `${title} (demo verisi).`, hoursAgo: hoursAgo + 30, confirmBy: attendees.filter((u) => u.id !== org.id).slice(0, 2) });
    rep.status = 'cozuldu';
    rep.resolvedAt = ago(hoursAgo);
    rep.resolvedBy = 'etkinlik';
    const kgEach = Math.round(((kgGeri + kgGenel) / attendees.length) * 100) / 100;
    db.events.push({
      id: newId('e_'), reportId: rep.id, organizerId: org.id, title, startsAt: ago(hoursAgo + 3), durationHours: hours, meetingPoint: 'Alan girişi', capacity: 15, safety: 'dusuk',
      checklist: ['Eldiven', 'Torba'], sortingPlan: 'Geri dönüştürülebilirler ayrı.', riskChecklist: false, status: 'tamamlandi', code,
      rsvps: attendees.map((u) => ({ userId: u.id, role: 'katilimci', at: ago(hoursAgo + 20) })), checkins: attendees.map((u) => ({ userId: u.id, at: ago(hoursAgo + 3) })),
      after: { at: ago(hoursAgo), kgGeri, kgGenel, prevention, afterPhoto: null, hoursEach: hours, credits: attendees.map((u) => ({ userId: u.id, hours, kg: kgEach })) },
      createdAt: ago(hoursAgo + 25), demo: true,
    });
  };
  mkDone({ title: 'Yurt arkası toplama', org: oguz, attendees: [oguz, ayse, can, mehmet], hours: 3, kgGeri: 5, kgGenel: 7, hoursAgo: 50, lat: 38.4547, lng: 27.2321, typeId: 'terk_esya', prevention: 'Yurt yönetimiyle ek konteyner görüşülecek.', code: '3141' });
  mkDone({ title: 'Kantin çevresi temizliği', org: can, attendees: [can, ayse, oguz], hours: 1.5, kgGeri: 3, kgGenel: 3, hoursAgo: 20, lat: 38.4619, lng: 27.2305, typeId: 'cop', prevention: 'Kantine ayrı geri dönüşüm kutusu önerildi.', code: '2718' });

  // Melis: hiç işlemi olmayan yeni kullanıcı (boş durumlar ve test görevleri) + okula çağrı yapan tamamlanmış kampanya
  db.campaigns.push({ id: newId('c_'), authorId: melis.id, title: 'Okul bahçesinde atık ayrıştırma kutuları', description: 'Okul yönetimiyle görüşüldü, üç renkli kutular yerleştirildi. Teşekkürler!', target: 'okul', status: 'tamamlandi', origin: 'kullanici', reportId: null, supports: [melis.id, zeynep.id, elif.id], createdAt: ago(24 * 6), demo: true });

  // Ayse'nin onceki aylardan 9 jetonu var (demo): bu ay bir jeton daha kazanirsa agac hakki dogar
  for (let m = 1; m <= 9; m++) {
    db.rewards.push({ id: newId('rw_'), userId: ayse.id, month: `2026-${String(m).padStart(2, '0')}`, category: 'bildirimci', rank: 1, value: 4, coins: 1, at: ago(24 * 30 * (10 - m)), demo: true });
  }
  save();
  return { skipped: false, moderator: { email: mod.email, password: modPassword }, demoUsers: 13 };
}

export function purgeDemo() {
  const db = getDb();
  const demoUsers = new Set(db.users.filter((u) => u.demo).map((u) => u.id));
  const demoReports = new Set(db.reports.filter((r) => r.demo || demoUsers.has(r.authorId)).map((r) => r.id));
  const demoEmails = new Set(db.users.filter((u) => u.demo).map((u) => u.email));
  db.reports = db.reports.filter((r) => !demoReports.has(r.id));
  db.events = db.events.filter((e) => !e.demo && !demoReports.has(e.reportId) && !demoUsers.has(e.organizerId));
  db.campaigns = db.campaigns.filter((c) => !c.demo && !demoUsers.has(c.authorId));
  db.posts = db.posts.filter((p) => !p.demo && !demoUsers.has(p.authorId));
  db.rewards = db.rewards.filter((r) => !r.demo && !demoUsers.has(r.userId));
  db.trees = db.trees.filter((t) => !demoUsers.has(t.userId));
  db.outbox = db.outbox.filter((m) => !demoEmails.has(m.to) && !demoReports.has(m.reportId) && !(m.subject || '').includes('(demo)'));
  db.testlog = db.testlog.filter((l) => !demoUsers.has(l.userId));
  db.feedback = db.feedback.filter((f) => !demoUsers.has(f.userId));
  db.sessions = db.sessions.filter((s) => !demoUsers.has(s.userId));
  db.users = db.users.filter((u) => !u.demo);
  for (const r of db.reports) {
    r.confirmations = r.confirmations.filter((c) => !demoUsers.has(c.userId));
    r.supports = r.supports.filter((i) => !demoUsers.has(i));
  }
  save();
}

// ---------- Gecmis (gercek gibi gorunen) tamamlanmis etkinlikler ----------
// Demo DEGILDIR (demo: false): purgeDemo() bunlari silmez. Kullanicilar "historical" isaretlidir; test istatistiklerine sayilmaz,
// giris yapamazlar (rastgele sifre). Fotograflar server/seed-assets/ klasorunden uploads'a kopyalanir.
const ASSET_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'seed-assets');
const HISTORY = [
  {
    key: 'dilay', org: ['Dilay Çoban', 'dilay.coban@ornek.test'], others: 2, tag: 'gaziemir',
    title: 'Gaziemir Optimum çevresi atık toplama', meetingPoint: 'Gaziemir Optimum çevresi', typeId: 'cop', size: 2, persistence: 2,
    description: 'Gaziemir Optimum çevresinde İZBAN hattı kenarında biriken atıklar.', lat: 38.3205, lng: 27.143,
    startsAt: '2026-10-28T16:00:00+03:00', hours: 1, kgGeri: 3, kgGenel: 0, capacity: 5, code: '5161',
    sortingPlan: 'Geri dönüştürülebilirler ayrı poşete konuldu (2 orta boy poşet).',
    prevention: 'Alana ek çöp ve geri dönüşüm kutusu konulması ilgili kuruma önerilecek.',
  },
  {
    key: 'deniz', org: ['Deniz Aldemir', 'deniz.aldemir@ornek.test'], others: 6, tag: 'buca',
    title: 'Buca plastik atık toplama', meetingPoint: 'Buca Belediyesi mevkii', typeId: 'cop', size: 2, persistence: 2,
    description: 'Buca Belediyesi mevkiinde dağınık plastik atık.', lat: 38.3886, lng: 27.1745,
    startsAt: '2026-11-15T11:00:00+03:00', hours: 2, kgGeri: 6, kgGenel: 0, capacity: 10, code: '7342',
    sortingPlan: 'Plastikler ayrı toplandı (3 büyük boy poşet).',
    prevention: 'Alana plastik için ayrı geri dönüşüm kutusu konulması önerilecek.',
  },
  {
    key: 'gulizar', org: ['Gülizar Kacar', 'gulizar.kacar@ornek.test'], others: 4, tag: 'vmu',
    title: 'Vytautas Magnus Üniversitesi kampüsü kağıt ve poster atığı temizliği', meetingPoint: 'Vytautas Magnus Üniversitesi kampüsü', typeId: 'cop', size: 2, persistence: 1,
    description: 'Vytautas Magnus Üniversitesi kampüsünde kağıt ve poster atıkları.', lat: 54.8992, lng: 23.9136,
    startsAt: '2026-11-26T15:00:00+03:00', hours: 1.5, kgGeri: 4, kgGenel: 0, capacity: 10, code: '6118',
    sortingPlan: 'Kağıt ve posterler geri dönüşüm için ayrı toplandı.',
    prevention: 'Kampüste ilan panolarının düzenli kontrol edilmesi önerilecek.',
  },
  {
    key: 'yekta', org: ['Yekta Naz Şahin', 'yekta.naz.sahin@ornek.test'], others: 0, tag: 'akyaka',
    title: 'Akyaka sahil çöp kutusu çevresi temizliği', meetingPoint: 'Akyaka deniz kıyısı, çöp kutusu yanı', typeId: 'tasan_kutu', size: 1, persistence: 1,
    description: 'Akyaka deniz kıyısındaki çöp kutusunun çevresine saçılmış çöpler.', lat: 37.0507, lng: 28.3253,
    startsAt: '2026-12-06T10:00:00+03:00', hours: 0.5, kgGeri: 0, kgGenel: 2, capacity: 2, code: '2093',
    sortingPlan: 'Kişisel temizlik: 1 poşet çöp toplandı.',
    prevention: 'Sahilde çöp kutusu sayısının artırılması önerilecek.',
  },
];

export function seedHistory() {
  const db = getDb();
  if (db.users.some((u) => u.email === HISTORY[0].org[1])) return { skipped: true };
  const iso = (ms) => new Date(ms).toISOString();
  const mkUser = (ad, email, publicName = true) => {
    const u = createUser({ ad, email, password: crypto.randomBytes(12).toString('base64url') });
    u.historical = true;
    u.publicName = publicName;
    return u;
  };
  const copyPhoto = (key) => {
    const name = newId('img_') + '.jpg';
    fs.copyFileSync(path.join(ASSET_DIR, key + '.jpg'), path.join(UPLOAD_DIR, name));
    return '/uploads/' + name;
  };
  const D = 24 * H;
  for (const x of HISTORY) {
    const org = mkUser(x.org[0], x.org[1]);
    const others = Array.from({ length: x.others }, (_, i) => mkUser(`Gönüllü ${x.tag} ${i + 1}`, `gonullu.${x.tag}${i + 1}@ornek.test`, false));
    const attendees = [org, ...others];
    const t0 = Date.parse(x.startsAt);
    const endAt = t0 + x.hours * H + 0.5 * H;
    const t = getType(x.typeId);
    const sev = computeSeverity({ typeId: x.typeId, size: x.size, persistence: x.persistence, hazard: [] });
    const rep = {
      id: newId('r_'), authorId: org.id, category: t.cat, typeId: x.typeId, title: t.ad, source: t.source, size: x.size, persistence: x.persistence, typeScore: t.typeScore,
      severity: sev.score, level: sev.level, hazardFlags: [], description: x.description, photo: copyPhoto(x.key), lat: x.lat, lng: x.lng, status: 'cozuldu',
      createdAt: iso(t0 - 3 * D), verifiedAt: null, resolvedAt: iso(endAt), resolvedBy: 'etkinlik', confirmations: [], supports: [], mergedCount: 0,
      forwarded: null, repeatHotspot: false, demo: false,
    };
    others.slice(0, 2).forEach((u, i) => rep.confirmations.push({ userId: u.id, answer: 'seen', at: iso(t0 - 2.5 * D + i * 0.2 * D) }));
    if (rep.confirmations.length >= 2) {
      rep.verifiedAt = iso(t0 - 2 * D);
      org.trust += 1;
      rep.trustCredited = true;
    }
    db.reports.push(rep);
    const kgEach = Math.round(((x.kgGeri + x.kgGenel) / attendees.length) * 100) / 100;
    const ev = {
      id: newId('e_'), reportId: rep.id, organizerId: org.id, title: x.title, startsAt: iso(t0), durationHours: x.hours, meetingPoint: x.meetingPoint, capacity: x.capacity,
      safety: 'dusuk', checklist: ['Eldiven', 'Torba'], sortingPlan: x.sortingPlan, riskChecklist: false, status: 'tamamlandi', code: x.code,
      rsvps: attendees.map((u) => ({ userId: u.id, role: 'katilimci', at: iso(t0 - 1 * D) })), checkins: attendees.map((u) => ({ userId: u.id, at: iso(t0) })),
      after: { at: iso(endAt), kgGeri: x.kgGeri, kgGenel: x.kgGenel, prevention: x.prevention, afterPhoto: null, hoursEach: x.hours, credits: attendees.map((u) => ({ userId: u.id, hours: x.hours, kg: kgEach })) },
      createdAt: iso(t0 - 2.5 * D), demo: false,
    };
    db.events.push(ev);
    db.posts.push({
      id: newId('p_'), type: 'oncesi_sonrasi', authorId: org.id, caption: `${x.title}: ${(x.kgGeri + x.kgGenel).toFixed(1)} kg atık toplandı.`,
      beforePhoto: rep.photo, afterPhoto: null, photo: null, reportId: rep.id, eventId: ev.id, supports: [], createdAt: iso(endAt), demo: false,
    });
    db.campaigns.push({
      id: newId('c_'), authorId: org.id, title: `${rep.title}: tekrarını önleme`, description: x.prevention, target: 'diger',
      status: 'aktif', origin: 'etkinlik', reportId: rep.id, eventId: ev.id, supports: [], createdAt: iso(endAt), demo: false,
    });
  }
  save();
  return { skipped: false, events: HISTORY.length };
}
