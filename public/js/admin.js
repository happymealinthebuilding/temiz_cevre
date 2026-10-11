// Yonetim paneli: ozet, test olcumleri, kullanici ekleme, e-posta taslaklari, fidanlar, ay kapatma, disa aktarma.
import { api, h, field, run, toast, fmtDate, downloadBlob } from './util.js';

const reload = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

export async function adminView(root) {
  const [sum, { users }, { outbox, trees }] = await Promise.all([api.get('/api/admin/summary'), api.get('/api/admin/users'), api.get('/api/admin/outbox')]);
  const c = sum.counts;
  const stat = (n, label) => h('div', null, h('b', null, n), h('span', null, label));
  const pct = (v) => (v === null || v === undefined ? '-' : '%' + v);

  // kullanici ekle (elle kayit)
  const ad = h('input', { type: 'text', required: true, maxlength: 60 });
  const email = h('input', { type: 'email', required: true });
  const pw = h('input', { type: 'text', required: true, minlength: 8, value: 'test' + Math.floor(1000 + Math.random() * 9000) + 'ab' });
  const role = h('select', null, [['vatandas', 'Vatandaş'], ['moderator', 'Moderatör'], ['yetkili', 'Yetkili']].map(([k, v]) => h('option', { value: k }, v)));
  const addBtn = h('button', { class: 'btn block', type: 'submit' }, 'Kullanıcı ekle');
  const addForm = h('form', { onsubmit: (e) => {
    e.preventDefault();
    run(addBtn, async () => { await api.post('/api/admin/users', { ad: ad.value, email: email.value, password: pw.value, role: role.value }); toast('Kullanıcı eklendi.'); reload(); });
  } }, field('Ad Soyad', ad), field('E-posta', email), field('Şifre', pw, 'Test kullanıcısına siz iletin.'), field('Rol', role), addBtn);

  // ay kapat
  const monthSel = h('select', null, [...new Set([sum.currentMonth, ...prevMonths(sum.currentMonth, 6)])].map((m) => h('option', { value: m }, m)));

  root.append(
    h('a', { href: '#/profil' }, '‹ Profil'), h('h1', { style: { marginTop: '8px' } }, 'Yönetim'),
    h('div', { class: 'card' }, h('div', { class: 'stats' }, stat(c.users, 'vatandaş'), stat(c.reports, 'bildirim'), stat(c.verified, 'doğrulanmış'), stat(c.hazard, 'tehlike'), stat(c.resolved, 'çözülen'), stat(c.kg, 'kg atık'),
      stat(c.events, 'etkinlik'), stat(c.eventsDone, 'tamamlanan'), stat(c.repeat, 'tekrarlayan nokta'))),

    h('div', { class: 'card' }, h('h3', null, 'Kullanıcı testi sonuçları'),
      h('p', null, `Test katılımcısı: ${sum.test.testerCount}`),
      h('p', null, `Görev 1 (bildirim): ${pct(sum.test.gorev1)} · Görev 2 (doğrulama): ${pct(sum.test.gorev2)} · Görev 3 (etkinlik): ${pct(sum.test.gorev3)}`),
      h('p', null, `Geri bildirim: ${sum.test.feedbackCount} kişi · kolaylık ort.: ${sum.test.kolaylikOrt ?? '-'} · tekrar kullanma ort.: ${sum.test.tekrarOrt ?? '-'}`),
      h('div', { class: 'row' },
        h('button', { class: 'btn sm', onclick: (e) => run(e.currentTarget, async () => downloadBlob(await api.blob('/api/admin/testlog.csv'), 'test_katilimcilari.csv')) }, 'CSV indir'),
        h('button', { class: 'btn sm ghost', onclick: (e) => run(e.currentTarget, async () => { const r = await api.post('/api/admin/export'); toast('Yazıldı: ' + r.result.dir); }) }, 'data/export klasörüne yaz')),
      sum.testers.length ? h('div', { class: 'scroll-x' }, h('table', { class: 'table' }, h('tr', null, Object.keys(sum.testers[0]).map((k) => h('th', null, k))), sum.testers.map((row) => h('tr', null, Object.values(row).map((v) => h('td', null, String(v ?? ''))))))) : null),

    h('h2', null, 'Elle kullanıcı ekle'), addForm,

    h('h2', null, `Kullanıcılar (${users.length})`),
    h('div', { class: 'scroll-x' }, h('table', { class: 'table' }, h('tr', null, ['Ad', 'E-posta', 'Rol', 'Güven'].map((k) => h('th', null, k))),
      users.map((u) => h('tr', null, h('td', null, u.ad + (u.demo ? ' (demo)' : '')), h('td', null, u.email), h('td', null, u.role), h('td', null, String(u.trust)))))),

    h('h2', null, 'Yetkililere giden e-posta taslakları'),
    h('small', null, 'Uygulama e-postayı kendisi göndermez; taslağı kopyalayıp gönderin ve "Gönderildi say" deyin.'),
    outbox.length ? outbox.map((m) => h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('b', null, m.subject), h('span', { class: 'badge' }, m.status)),
      h('small', null, `${m.to} · ${fmtDate(m.at)}`), h('pre', { style: { whiteSpace: 'pre-wrap', fontSize: '13px' } }, m.body),
      m.status === 'bekliyor' ? h('div', { class: 'row' },
        h('a', { class: 'btn sm ghost', href: `mailto:${encodeURIComponent(m.to)}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}` }, 'E-posta uygulamasında aç'),
        h('button', { class: 'btn sm', onclick: (e) => run(e.currentTarget, async () => { await api.post(`/api/admin/outbox/${m.id}/sent`); reload(); }) }, 'Gönderildi say')) : null)) : h('p', { class: 'empty' }, 'E-posta taslağı yok.'),

    h('h2', null, 'Fidan ve sertifikalar'),
    trees.length ? trees.map((t) => h('div', { class: 'card row between' }, h('span', null, `${(users.find((u) => u.id === t.userId) || {}).ad || t.userId} · ${fmtDate(t.at)} · ${t.status}`),
      h('div', { class: 'row' },
        h('button', { class: 'btn sm ghost', onclick: (e) => run(e.currentTarget, async () => { const b = await api.blob('/api/certificate/' + t.id); window.open(URL.createObjectURL(b), '_blank'); }) }, 'Sertifika'),
        t.status !== 'dikildi' ? h('button', { class: 'btn sm', onclick: (e) => run(e.currentTarget, async () => { await api.post(`/api/admin/trees/${t.id}/planted`); reload(); }) }, 'Dikildi') : null))) : h('p', { class: 'empty' }, 'Henüz fidan hakkı doğmadı.'),

    h('h2', null, 'Ay kapat'),
    h('div', { class: 'card' }, h('small', null, 'Her kategoride ilk 3 kişiye 1 jeton verir; 10 jetonu dolanlar için fidan kaydı ve sertifika oluşturur. Aynı ay tekrar kapatılırsa ikinci kez jeton verilmez.'),
      field('Ay', monthSel),
      h('button', { class: 'btn block', onclick: (e) => run(e.currentTarget, async () => {
        const r = await api.post('/api/admin/close-month', { month: monthSel.value });
        toast(`${r.result.month}: ${r.result.awards.length} jeton, ${r.result.trees.length} fidan hakkı.`); reload();
      }) }, 'Ayı kapat'),
      sum.closedMonths.length ? h('small', null, 'Kapatılanlar: ' + sum.closedMonths.map((m) => m.month).join(', ')) : null),

    h('h2', null, 'Tehlikeli işlem'),
    h('button', { class: 'btn warn block', onclick: (e) => {
      if (!confirm('Tüm demo kullanıcıları ve demo verileri silinecek. Gerçek test öncesi yapılır. Devam?')) return;
      run(e.currentTarget, async () => { await api.post('/api/admin/purge-demo'); toast('Demo verisi silindi.'); reload(); });
    } }, 'Demo verisini sil'));
}

function prevMonths(cur, n) {
  const [y, m] = cur.split('-').map(Number);
  const out = [];
  for (let i = 1; i <= n; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}
