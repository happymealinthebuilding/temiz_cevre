// Bildirim olusturma formu ve bildirim ayrintisi.
import { api, state, h, field, radioGroup, run, toast, fail, fmtDate, ago, levelBadge, statusBadge, photo, resizeImage } from './util.js';
import { TYPES, SIZES, PERSISTENCE, HAZARD_FLAGS, CATEGORIES, computeSeverity, STATUS, FORWARD_STATUS, LEVELS } from '/shared/rules.js';
import { locationPicker } from './map.js';

const LEVEL_TEXT = {
  bilgi: 'Bilgi: Düşük etkili. Topluluk doğrulayınca haritada görünür; gönüllü temizlik düzenlenebilir.',
  uyari: 'Uyarı: Orta etkili. Doğrulanınca uyarı olarak öne çıkar; temizlik güvenlik planıyla yapılmalı.',
  tehlike: 'Tehlike: Yaklaşmayın ve dokunmayın. Bu bildirim için gönüllü temizlik açılmaz; yetkililere iletilir.',
};

export async function reportFormView(root) {
  const f = { cat: 'atik', typeId: 'cop', size: 2, persistence: 2, hazard: new Set(), description: '', photo: null, loc: null };
  const preview = h('div');
  const typeBox = h('div');
  const hazardBox = h('div');
  const photoPrev = h('div');
  const picker = locationPicker((loc) => { f.loc = loc; });

  function drawPreview() {
    const s = computeSeverity({ typeId: f.typeId, size: f.size, persistence: f.persistence, hazard: [...f.hazard] });
    preview.replaceChildren(h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('b', null, 'Önizleme'), levelBadge(s.level)),
      h('div', { class: 'sev-bar lv-' + s.level }, h('i', { style: { width: Math.round((s.score / 27) * 100) + '%' } })),
      h('small', null, `Şiddet puanı: ${s.score} / 27 (tür × boyut × kalıcılık)${s.forced ? ' · tehlikeli madde işareti seviyeyi yükseltti' : ''}`),
      h('div', { class: 'notice' + (s.level === 'tehlike' ? ' danger' : '') }, LEVEL_TEXT[s.level])));
  }
  function drawTypes() {
    typeBox.replaceChildren(radioGroup('typeId', TYPES.filter((t) => t.cat === f.cat).map((t) => ({ v: t.id, ad: t.ad })), f.typeId, (v) => { f.typeId = v; drawPreview(); }));
  }
  function drawHazard() {
    hazardBox.replaceChildren(...HAZARD_FLAGS.map((x) => h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: f.hazard.has(x.id), onchange: (e) => { e.target.checked ? f.hazard.add(x.id) : f.hazard.delete(x.id); drawPreview(); } }), h('span', null, x.ad))));
  }
  const catSeg = h('div', { class: 'seg' });
  function drawCat() {
    catSeg.replaceChildren(...Object.entries(CATEGORIES).map(([id, c]) => h('button', { type: 'button', class: f.cat === id ? 'on' : '', onclick: () => {
      f.cat = id; f.typeId = TYPES.find((t) => t.cat === id).id; drawCat(); drawTypes(); drawPreview();
    } }, c.ad)));
  }

  const fileInput = h('input', { type: 'file', accept: 'image/*', onchange: async () => {
    const file = fileInput.files[0];
    if (!file) return;
    try {
      f.photo = await resizeImage(file);
      photoPrev.replaceChildren(h('img', { class: 'photo', src: f.photo, alt: 'Seçilen fotoğraf' }));
    } catch (e) { fail(e); }
  } });
  const desc = h('textarea', { maxlength: 500, placeholder: 'Ne görüyorsunuz? (isteğe bağlı)', oninput: () => { f.description = desc.value; } });

  const submit = h('button', { class: 'btn block', type: 'button', onclick: () => run(submit, async () => {
    if (!f.loc) throw new Error('Önce haritada konumu seçin.');
    const r = await api.post('/api/reports', { typeId: f.typeId, size: f.size, persistence: f.persistence, hazard: [...f.hazard], description: f.description, photo: f.photo, lat: f.loc.lat, lng: f.loc.lng });
    toast(r.merged ? 'Yakında aynı bildirim vardı; onayınız ona eklendi.' : 'Bildirim gönderildi. İki kişi doğrulayınca haritada öne çıkar.');
    picker.destroy();
    location.hash = '#/rapor/' + r.report.id;
  }) }, 'Bildirimi gönder');

  drawCat(); drawTypes(); drawHazard(); drawPreview();
  root.append(
    h('h1', null, 'Kirliliği bildir'),
    h('p', { class: 'muted' }, 'Tehlikeli madde görürseniz yaklaşmayın, dokunmayın; yalnızca uzaktan fotoğraflayın.'),
    h('h2', null, '1. Tür'), catSeg, typeBox,
    h('h2', null, '2. Boyut'), radioGroup('size', SIZES.map((s) => ({ v: s.v, ad: s.ad, aciklama: s.aciklama })), f.size, (v) => { f.size = Number(v); drawPreview(); }),
    h('h2', null, '3. Ne kadar kalıcı?'), radioGroup('pers', PERSISTENCE.map((s) => ({ v: s.v, ad: s.ad, aciklama: s.aciklama })), f.persistence, (v) => { f.persistence = Number(v); drawPreview(); }),
    h('h2', null, '4. Tehlikeli madde işaretleri'), h('small', null, 'Varsa işaretleyin. Birini seçerseniz bildirim "Tehlike" olur.'), hazardBox,
    preview,
    h('h2', null, '5. Konum'), h('button', { class: 'btn sm ghost', type: 'button', onclick: picker.locate }, 'Konumumu kullan'), picker.el,
    h('h2', null, '6. Fotoğraf ve açıklama'), field('Fotoğraf (isteğe bağlı)', fileInput, 'Kişileri ve araç plakalarını çekmemeye özen gösterin.'), photoPrev, field('Açıklama', desc),
    submit);
  return () => picker.destroy();
}

export async function reportDetailView(root, id) {
  const { report: r } = await api.get('/api/reports/' + id);
  const reload = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
  const answer = (a) => (e) => run(e.currentTarget, async () => { await api.post(`/api/reports/${r.id}/confirm`, { answer: a }); toast('Yanıtınız kaydedildi.'); reload(); });
  const open = ['bildirildi', 'dogrulandi', 'etkinlik_planlandi', 'devam_ediyor'].includes(r.status);
  const staff = state.user.role !== 'vatandas';
  const confirms = r.counts.seen + r.counts.still + r.counts.worse;
  const ANSWER_LABEL = { seen: 'Gördüm', still: 'Hâlâ orada', gone: 'Gitmiş', worse: 'Daha kötü' };

  const verify = r.verifiedAt
    ? h('div', { class: 'notice ok' }, `Doğrulandı (${fmtDate(r.verifiedAt)}).`)
    : h('div', { class: 'notice' }, `Doğrulama bekliyor: ${confirms} / ${r.required} kişi onayladı. Yazar dışında ${r.required} farklı kişi veya bir yetkili onaylayınca doğrulanır.`);

  root.append(
    h('div', { class: 'row between' }, h('a', { href: '#/akis' }, '‹ Geri'), h('small', null, ago(r.createdAt))),
    h('div', { class: 'row', style: { marginTop: '6px' } }, levelBadge(r.level), statusBadge(r.status), h('span', { class: 'badge' }, r.category === 'su' ? 'Su' : 'Atık'), r.demo ? h('span', { class: 'badge' }, 'demo') : null),
    h('h1', { style: { marginTop: '8px' } }, r.typeName),
    photo(r.photo),
    r.description ? h('p', null, r.description) : null,
    h('div', { class: 'sev-bar lv-' + r.level }, h('i', { style: { width: Math.round((r.severity / 27) * 100) + '%' } })),
    h('small', null, `Şiddet ${r.severity}/27 · ${r.sourceLabel} · bildiren: ${r.authorName}${r.mergedCount ? ` · ${r.mergedCount} benzer bildirim birleştirildi` : ''}`),
    r.hazard.length ? h('small', null, 'Tehlike işaretleri: ' + r.hazard.join(', ')) : null,
    r.level === 'tehlike' ? h('div', { class: 'notice danger' }, 'Yaklaşmayın ve dokunmayın. Bu bildirim yetkililere iletilir; gönüllü temizliği açılmaz.') : null,
    r.stale ? h('div', { class: 'notice' }, 'Bu tür hızlı değişir ve uzun süredir yeni onay gelmedi; artık orada olmayabilir.') : null,
    r.repeatHotspot ? h('div', { class: 'notice' }, 'Tekrarlayan nokta: burası son 90 günde temizlenmiş ve yeniden kirlenmiş. Kalıcı çözüm için kampanyalara bakın.') : null,
    verify,
    h('small', null, `Yanıtlar: Gördüm/Orada ${r.counts.seen + r.counts.still}, Daha kötü ${r.counts.worse}, Gitmiş ${r.counts.gone}`),
    r.myAnswer ? h('small', null, 'Sizin yanıtınız: ' + ANSWER_LABEL[r.myAnswer]) : null,
    open ? h('div', { class: 'row', style: { margin: '10px 0' } },
      h('button', { class: 'btn sm', onclick: answer(r.verifiedAt ? 'still' : 'seen') }, r.verifiedAt ? 'Hâlâ orada' : 'Ben de gördüm'),
      h('button', { class: 'btn sm ghost', onclick: answer('worse') }, 'Daha kötü'),
      h('button', { class: 'btn sm ghost', onclick: answer('gone') }, 'Gitmiş')) : null,
    h('button', { class: 'btn sm ' + (r.iSupport ? 'on' : 'ghost'), onclick: (e) => run(e.currentTarget, async () => { await api.post(`/api/reports/${r.id}/support`); reload(); }) }, `${r.iSupport ? 'Desteklendi' : 'Destekle'} (${r.supports})`),
    r.beforeAfter ? h('div', null, h('h2', null, 'Önce / sonra'), h('div', { class: 'pair' }, r.beforeAfter.before ? photo(r.beforeAfter.before, 'Önce') : null, r.beforeAfter.after ? photo(r.beforeAfter.after, 'Sonra') : null)) : null,
    r.resolvedAt ? h('div', { class: 'notice ok' }, `Çözüldü (${fmtDate(r.resolvedAt)}, ${{ etkinlik: 'gönüllü temizliği ile', topluluk: 'topluluk yanıtlarıyla', yonetici: 'moderatör kararıyla', yetkili: 'yetkili kurum tarafından' }[r.resolvedBy] || ''}).`) : null,
    forwardBlock(r),
    eventBlock(r, open),
    staff ? staffBlock(r, reload) : null,
    h('p', null, h('a', { href: `https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=18/${r.lat}/${r.lng}`, target: '_blank', rel: 'noopener' }, 'Haritada aç (OpenStreetMap)')));
}

function forwardBlock(r) {
  if (!r.forwarded) return null;
  return h('div', { class: 'card' }, h('h3', null, 'Yetkililere iletim'), h('p', null, FORWARD_STATUS[r.forwarded.status]),
    r.forwarded.updates.length ? h('ul', { class: 'timeline' }, r.forwarded.updates.map((u) => h('li', null, `${fmtDate(u.at)} · ${FORWARD_STATUS[u.status]}${u.note ? ' · ' + u.note : ''}`))) : h('small', null, 'E-posta taslağı moderatör tarafından gönderilecek.'));
}

function eventBlock(r, open) {
  const list = r.events.map((e) => h('a', { class: 'card link', href: '#/etkinlik/' + e.id, style: { display: 'block', textDecoration: 'none', color: 'inherit' } }, h('b', null, e.title), h('small', null, fmtDate(e.startsAt) + ' · ' + (e.status === 'tamamlandi' ? 'tamamlandı' : 'planlı'))));
  const canCreate = open && r.level !== 'tehlike';
  if (!list.length && !canCreate) return null;
  return h('div', null, h('h2', null, 'Temizlik etkinliği'), list, canCreate ? h('a', { class: 'btn block', href: '#/etkinlik-yeni/' + r.id }, 'Bu nokta için temizlik etkinliği oluştur') : null);
}

function staffBlock(r, reload) {
  const status = h('select', null, Object.entries(STATUS).map(([k, v]) => h('option', { value: k, selected: k === r.status }, v)));
  const fwd = h('select', null, ['gonderildi', 'alindi', 'islemde', 'cozuldu'].map((k) => h('option', { value: k }, FORWARD_STATUS[k])));
  const note = h('input', { type: 'text', maxlength: 300, placeholder: 'Not (isteğe bağlı)' });
  return h('div', { class: 'card' }, h('h3', null, 'Moderatör işlemleri'),
    field('Durum', status),
    h('button', { class: 'btn sm', onclick: (e) => run(e.currentTarget, async () => { await api.post(`/api/reports/${r.id}/status`, { status: status.value }); toast('Durum güncellendi.'); reload(); }) }, 'Durumu kaydet'),
    h('hr'), field('Yetkili iletim durumu', fwd), field('Not', note),
    h('button', { class: 'btn sm', onclick: (e) => run(e.currentTarget, async () => { await api.post(`/api/reports/${r.id}/forward`, { status: fwd.value, note: note.value }); toast('İletim durumu güncellendi.'); reload(); }) }, 'İletimi kaydet'));
}
