// Komut satiri araclari: kullanici ekleme, demo verisi, ay kapatma, CSV disa aktarma.
// Ornek: node server/cli.js add-user "Ali Veli" ali@example.com sifre1234
import { load, getDb, save, resetDb, DATA_DIR } from './db.js';
import { createUser, closeMonth, exportAll, testStats } from './services.js';
import { hashPassword } from './auth.js';
import { seedDemo, seedHistory, purgeDemo } from './seed.js';

load();
const [cmd, ...args] = process.argv.slice(2);

const help = `
Komutlar:
  seed                                   Demo verisi ekler (5 demo kullanici + ornek bildirimler)
  seed-history                           4 tamamlanmis gecmis etkinligi (Buca, Gaziemir, Akyaka, VMU) ekler
  purge-demo                             Tum demo verisini siler (gercek test oncesi calistirin)
  reset                                  TUM veriyi siler (data/db.json sifirlanir)
  add-user "Ad Soyad" e-posta sifre [rol]  Kullanici ekler (rol: vatandas | moderator | yetkili)
  set-password e-posta yeniSifre         Sifre degistirir
  list-users                             Kullanicilari listeler
  close-month YYYY-AA                    Ay sonu jeton/fidan hesabini yapar
  stats                                  Test gorevi ozetini yazdirir
  export                                 data/export/ klasorune CSV dosyalari yazar
`;

try {
  switch (cmd) {
    case 'seed': {
      const r = seedDemo();
      seedHistory();
      if (r.skipped) console.log('Demo verisi zaten var.');
      else {
        console.log('Demo verisi eklendi: 13 demo hesap. Şifre hepsinde: demo1234');
        console.log('  ayse, mehmet, elif, can, zeynep, burak (18 yaş altı), selin (düşük güven), deniz (su ve tehlike), emre (tekrarlayan nokta), gizem (güncel olmayan bildirim), oguz (anonim), melis (yeni kullanıcı), yetkili  ->  hepsi @demo.test');
        if (r.moderator.password) console.log(`Moderatör hesabı: ${r.moderator.email}  şifre: ${r.moderator.password}  (bir kez gösterilir, not alın)`);
      }
      break;
    }
    case 'seed-history': {
      const r = seedHistory();
      console.log(r.skipped ? 'Geçmiş etkinlikler zaten ekli.' : `${r.events} tamamlanmış etkinlik eklendi.`);
      break;
    }
    case 'purge-demo':
      purgeDemo();
      console.log('Demo verisi silindi.');
      break;
    case 'reset':
      resetDb();
      console.log(`Tüm veri silindi (${DATA_DIR}).`);
      break;
    case 'add-user': {
      const [ad, email, password, role] = args;
      if (!ad || !email || !password) throw new Error('Kullanım: add-user "Ad Soyad" e-posta sifre [rol]');
      const u = createUser({ ad, email, password, role: role || 'vatandas' });
      console.log(`Eklendi: ${u.ad} <${u.email}> (${u.role})`);
      break;
    }
    case 'set-password': {
      const [email, pw] = args;
      const u = getDb().users.find((x) => x.email === String(email || '').toLowerCase());
      if (!u) throw new Error('Kullanıcı bulunamadı.');
      if (!pw || pw.length < 8) throw new Error('Şifre en az 8 karakter olmalı.');
      u.pass = hashPassword(pw);
      getDb().sessions = getDb().sessions.filter((s) => s.userId !== u.id);
      save();
      console.log('Şifre güncellendi.');
      break;
    }
    case 'list-users':
      for (const u of getDb().users) console.log(`${u.role.padEnd(10)} ${u.email.padEnd(32)} ${u.ad}${u.demo ? '  (demo)' : ''}`);
      break;
    case 'close-month': {
      const r = closeMonth(args[0], { force: true });
      console.log(`${r.month}: ${r.awards.length} jeton verildi, ${r.trees.length} fidan hakkı oluştu.`);
      break;
    }
    case 'stats': {
      const s = testStats();
      console.log(`Test katılımcısı: ${s.testerCount}  Görev1 %${s.gorev1}  Görev2 %${s.gorev2}  Görev3 %${s.gorev3}  Geri bildirim: ${s.feedbackCount}  Kolaylık ort.: ${s.kolaylikOrt}`);
      break;
    }
    case 'export': {
      const r = exportAll();
      console.log(`Yazıldı: ${r.dir}\n  ${r.files.join('\n  ')}`);
      break;
    }
    default:
      console.log(help);
  }
} catch (err) {
  console.error('Hata:', err.message);
  process.exitCode = 1;
}
