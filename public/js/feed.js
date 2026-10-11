// Akis (uyari seridi, hikayeler, kartlar) ve liste gorunumu.
import { api, h, fmtDate, ago, photo, run, toast, fail, resizeImage, openModal, state } from './util.js';
import { reportCard, stillThereQuestion } from './components.js';
import { LEVELS } from '/shared/rules.js';

export async function feedView(root) {
  const [{ reports }, { posts }, { events }, { campaigns }] = await Promise.all([
    api.get('/api/reports'), api.get('/api/posts'), api.get('/api/events'), api.get('/api/campaigns'),
  ]);
  const open = ['bildirildi', 'dogrulandi', 'etkinlik_planlandi', 'devam_ediyor'];

  // 1) uyari seridi: dogrulanmis veya tehlike seviyesindeki acik bildirimler
  const alerts = reports.filter((r) => open.includes(r.status) && r.level !== 'bilgi' && (r.verifiedAt || r.level === 'tehlike')).slice(0, 6);
  const alertStrip = alerts.length
    ? h('div', { class: 'alerts' }, alerts.map((r) => h('a', { class: 'alert lv-' + r.level, href: '#/rapor/' + r.id },
      h('b', null, LEVELS[r.level] + ': ' + r.typeName), h('small', null, ago(r.createdAt) + (r.stale ? ' · güncel olmayabilir' : '')))))
    : null;

  // 2) hikayeler (24 saat)
  const stories = posts.filter((p) => p.type === 'hikaye');
  const fileInput = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const f = fileInput.files[0];
    if (!f) return;
    try {
      const dataUrl = await resizeImage(f, 1080);
      await api.post('/api/posts', { photo: dataUrl, caption: '' });
      toast('Hikaye eklendi (24 saat görünür).');
      location.hash = '#/akis';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (e) { fail(e); }
  } });
  const storyRow = h('div', { class: 'stories' },
    h('button', { class: 'story', type: 'button', onclick: () => fileInput.click(), 'aria-label': 'Hikaye ekle' }, h('span', { class: 'ring add' }, '+'), 'Hikaye'),
    stories.map((s) => h('button', { class: 'story', type: 'button', onclick: () => openModal([
      h('img', { src: s.photo, alt: 'Hikaye' }),
      s.caption ? h('p', null, s.caption) : null,
      h('small', null, `${s.authorName} · ${ago(s.createdAt)}`),
    ]) }, h('span', { class: 'ring' }, h('img', { src: s.photo, alt: '' })), s.authorName.split(' ')[0])),
    fileInput);

  // 3) birlesik akis
  const items = [];
  reports.slice(0, 25).forEach((r) => items.push({ at: r.createdAt, node: reportCard(r) }));
  posts.filter((p) => p.type === 'oncesi_sonrasi').forEach((p) => items.push({ at: p.createdAt, node: h('div', { class: 'card' },
    h('div', { class: 'row between' }, h('span', { class: 'badge st-cozuldu' }, 'Temizlendi'), h('small', null, ago(p.createdAt))),
    h('p', null, h('b', null, p.caption)),
    h('div', { class: 'pair' }, p.beforePhoto ? h('div', null, photo(p.beforePhoto, 'Önce'), h('small', null, 'Önce')) : null, p.afterPhoto ? h('div', null, photo(p.afterPhoto, 'Sonra'), h('small', null, 'Sonra')) : null),
    h('small', null, p.authorName + ' · ' + p.supports + ' destek')) }));
  events.filter((e) => e.status === 'planli' && Date.parse(e.startsAt) > Date.now() - 3600 * 1000).forEach((e) => items.push({ at: e.startsAt, node: h('a', { class: 'card link', href: '#/etkinlik/' + e.id, style: { display: 'block', textDecoration: 'none', color: 'inherit' } },
    h('span', { class: 'badge st-etkinlik_planlandi' }, 'Yaklaşan etkinlik'), h('h3', { style: { marginTop: '6px' } }, e.title),
    h('small', null, `${fmtDate(e.startsAt)} · ${e.meetingPoint} · ${e.rsvpCount}/${e.capacity} kişi`)) }));
  campaigns.filter((c) => c.status === 'aktif').slice(0, 3).forEach((c) => items.push({ at: c.createdAt, node: h('a', { class: 'card link', href: '#/kampanyalar', style: { display: 'block', textDecoration: 'none', color: 'inherit' } },
    h('span', { class: 'badge st-dogrulandi' }, 'Önleme kampanyası'), h('h3', { style: { marginTop: '6px' } }, c.title),
    h('small', null, `${c.targetLabel} · ${c.supports} destek`)) }));
  items.sort((a, b) => b.at.localeCompare(a.at));

  root.append(
    h('div', { class: 'links' }, h('a', { class: 'btn sm ghost', href: '#/kampanyalar' }, 'Kampanyalar'), h('a', { class: 'btn sm ghost', href: '#/siralama' }, 'Sıralama'), h('a', { class: 'btn sm ghost', href: '#/liste' }, 'Liste')),
    alertStrip, storyRow,
    stillThereQuestion(reports, () => window.dispatchEvent(new HashChangeEvent('hashchange'))),
    items.length ? items.map((i) => i.node) : h('p', { class: 'empty' }, 'Henüz paylaşım yok. İlk bildirimi sen yap.'));
}

// Harita yerine erisilebilir liste: tur / seviye filtresi
export async function listView(root) {
  const { reports } = await api.get('/api/reports');
  let cat = '';
  let showResolved = false;
  const list = h('div');
  const draw = () => {
    list.replaceChildren();
    const order = { tehlike: 0, uyari: 1, bilgi: 2 };
    const shown = reports.filter((r) => (!cat || r.category === cat) && (showResolved || r.status !== 'cozuldu')).sort((a, b) => order[a.level] - order[b.level] || b.createdAt.localeCompare(a.createdAt));
    list.append(shown.length ? shown.map(reportCard) : h('p', { class: 'empty' }, 'Bu filtreyle bildirim yok.'));
  };
  const chip = (label, active, fn) => h('button', { class: 'chip' + (active ? ' on' : ''), type: 'button', onclick: fn }, label);
  const bar = h('div', { class: 'row', style: { marginBottom: '10px' } });
  const drawBar = () => {
    bar.replaceChildren(chip('Tümü', !cat, () => { cat = ''; drawBar(); draw(); }), chip('Atık', cat === 'atik', () => { cat = 'atik'; drawBar(); draw(); }),
      chip('Su', cat === 'su', () => { cat = 'su'; drawBar(); draw(); }), chip('Çözülenler', showResolved, () => { showResolved = !showResolved; drawBar(); draw(); }));
  };
  drawBar(); draw();
  root.append(h('div', { class: 'row between' }, h('h1', null, 'Bildirim listesi'), h('a', { class: 'btn sm ghost', href: '#/harita' }, 'Harita')), bar, list);
}
