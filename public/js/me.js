// Profil: jeton ilerlemesi, fidanlar, test gorevleri, geri bildirim, ayarlar.
import { api, state, h, field, run, toast, fmtDate, setToken, openHtmlBlob } from './util.js';

const reload = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

export async function profileView(root) {
  const p = await api.get('/api/profile');
  const staff = p.user.role !== 'vatandas';
  const pct = Math.min(100, Math.round((p.coins.balance / p.coins.perTree) * 100));
  const task = (ok, text, href) => h('li', null, ok ? 'Tamam: ' : 'Sırada: ', href && !ok ? h('a', { href }, text) : text);

  // geri bildirim
  let ease = 0;
  let again = 0;
  const scale = (label, set) => {
    const box = h('div', { class: 'row' });
    for (let i = 1; i <= 5; i++) box.append(h('label', { class: 'chip' }, h('input', { type: 'radio', name: label, value: i, style: { display: 'none' }, onchange: () => set(i) }), String(i)));
    box.addEventListener('change', () => [...box.children].forEach((c, idx) => c.classList.toggle('on', c.firstChild.checked && idx >= 0)));
    return box;
  };
  const comment = h('textarea', { maxlength: 600, placeholder: 'Neyi beğendin, nerede zorlandın?' });
  const fbSubmit = h('button', { class: 'btn block', type: 'button', onclick: () => run(fbSubmit, async () => {
    if (!ease || !again) throw new Error('İki soruyu da 1-5 arasında puanlayın.');
    await api.post('/api/feedback', { ease, wouldUse: again, comment: comment.value });
    toast('Geri bildiriminiz için teşekkürler.'); reload();
  }) }, 'Geri bildirimi gönder');

  const publicName = h('input', { type: 'checkbox', checked: p.user.publicName !== false });
  const certConsent = h('input', { type: 'checkbox', checked: p.user.certConsent !== false });

  root.append(
    h('h1', null, p.user.ad),
    h('small', null, p.user.email + ' · ' + ({ vatandas: 'Vatandaş', moderator: 'Moderatör', yetkili: 'Yetkili' }[p.user.role])),
    h('div', { class: 'card', style: { marginTop: '12px' } },
      h('h3', null, `Jeton: ${p.coins.balance} / ${p.coins.perTree}`),
      h('div', { class: 'progress' }, h('i', { style: { width: pct + '%' } })),
      h('small', null, p.coins.toNext > 0 ? `Fidan için ${p.coins.toNext} jeton daha. Her ay her kategoride ilk 3 kişi 1 jeton kazanır.` : 'Fidan hakkın doğdu. Ay kapanışında otomatik işlenir.'),
      h('div', { class: 'row', style: { marginTop: '8px' } }, h('a', { class: 'btn sm ghost', href: '#/siralama' }, 'Sıralama'), h('a', { class: 'btn sm ghost', href: '#/kampanyalar' }, 'Kampanyalar'))),
    h('div', { class: 'card' }, h('div', { class: 'stats' },
      h('div', null, h('b', null, p.stats.reports), h('span', null, 'bildirim')), h('div', null, h('b', null, p.stats.verified), h('span', null, 'doğrulanmış')), h('div', null, h('b', null, p.stats.events), h('span', null, 'etkinlik')),
      h('div', null, h('b', null, p.stats.hours), h('span', null, 'gönüllü saati')), h('div', null, h('b', null, p.stats.kg), h('span', null, 'kg atık')))),
    p.trees.length ? h('div', { class: 'card' }, h('h3', null, 'Fidanlarım'), p.trees.map((t) => h('div', { class: 'row between', style: { padding: '6px 0' } },
      h('span', null, `${fmtDate(t.at)} · ${t.status === 'dikildi' ? 'dikildi' : 'dikilecek'}`),
      h('button', { class: 'btn sm ghost', onclick: (e) => run(e.currentTarget, async () => openHtmlBlob(await api.blob('/api/certificate/' + t.id))) }, 'Sertifika')))) : null,
    p.rewards.length ? h('div', { class: 'card' }, h('h3', null, 'Kazandığım jetonlar'), p.rewards.map((r) => h('small', null, `${r.month} · ${r.category} · ${r.rank}. sıra`))) : null,

    h('div', { class: 'card' }, h('h3', null, 'Test görevleri'), h('small', null, 'Bu uygulamayı deniyorsanız lütfen şu üç görevi yapın:'),
      h('ul', null,
        task(p.tasks.gorev1, 'Görev 1: Bir kirlilik bildir', '#/olustur'),
        task(p.tasks.gorev2, 'Görev 2: Başkasının bildirimini doğrula ("Ben de gördüm")', '#/liste'),
        task(p.tasks.gorev3, 'Görev 3: Bir etkinliğe katıl veya etkinlik oluştur', '#/etkinlikler'),
        task(p.tasks.feedback, 'Aşağıdaki geri bildirim formunu doldur'))),

    p.tasks.feedback ? h('div', { class: 'notice ok' }, 'Geri bildiriminiz alındı. Dilerseniz aşağıdan güncelleyebilirsiniz.') : null,
    h('div', { class: 'card' }, h('h3', null, 'Geri bildirim'),
      field('Uygulamayı kullanmak ne kadar kolaydı? (1 zor, 5 çok kolay)', scale('ease', (v) => { ease = v; })),
      field('Gerçek hayatta tekrar kullanır mıydın? (1 hayır, 5 kesinlikle)', scale('again', (v) => { again = v; })),
      field('Yorum', comment), fbSubmit),

    h('div', { class: 'card' }, h('h3', null, 'Ayarlar'),
      h('label', { class: 'check' }, publicName, h('span', null, 'Sıralamalarda adım görünsün (kapalıysa "Anonim" görünür).')),
      h('label', { class: 'check' }, certConsent, h('span', null, 'Sertifikam e-postama gönderilebilir.')),
      h('button', { class: 'btn sm', onclick: (e) => run(e.currentTarget, async () => { await api.post('/api/me/settings', { publicName: publicName.checked, certConsent: certConsent.checked }); toast('Ayarlar kaydedildi.'); }) }, 'Kaydet')),

    staff ? h('a', { class: 'btn block', href: '#/yonetim', style: { marginBottom: '10px' } }, 'Yönetim paneli') : null,
    h('button', { class: 'btn ghost block', style: { marginBottom: '10px' }, onclick: (e) => run(e.currentTarget, async () => {
      try { await api.post('/api/logout'); } catch { /* oturum zaten kapali olabilir */ }
      setToken(null); state.user = null; location.hash = '#/giris';
    }) }, 'Çıkış yap'),
    staff ? null : h('button', { class: 'btn warn sm block', onclick: (e) => {
      if (!confirm('Hesabınız ve kişisel verileriniz kalıcı olarak silinecek. Bildirimleriniz anonim kalır. Emin misiniz?')) return;
      run(e.currentTarget, async () => { await api.del('/api/me'); setToken(null); state.user = null; location.hash = '#/giris'; });
    } }, 'Hesabımı ve verilerimi sil'));
}
