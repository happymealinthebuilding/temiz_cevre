// Etkinlik listesi, ayrinti (katilim, giris kodu, sonuc raporu) ve olusturma formu.
import { api, state, h, field, run, toast, fmtDate, photo, resizeImage, fail, levelBadge } from './util.js';
import { SAFETY, EVENT_ROLES } from '/shared/rules.js';

const reload = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
const cardLink = { display: 'block', textDecoration: 'none', color: 'inherit' };

export async function eventsView(root) {
  const { events } = await api.get('/api/events');
  const upcoming = events.filter((e) => e.status === 'planli');
  const done = events.filter((e) => e.status === 'tamamlandi').reverse();
  const card = (e) => h('a', { class: 'card link', href: '#/etkinlik/' + e.id, style: cardLink },
    h('div', { class: 'row between' }, h('b', null, e.title), e.myRole ? h('span', { class: 'badge st-dogrulandi' }, 'Kayıtlısın') : null),
    h('small', null, `${fmtDate(e.startsAt)} · ${e.meetingPoint}`),
    h('small', null, `${e.rsvpCount}/${e.capacity} kişi · ${SAFETY[e.safety]}`),
    e.after ? h('small', null, `${(e.after.kgGeri + e.after.kgGenel).toFixed(1)} kg atık toplandı`) : null);
  root.append(h('h1', null, 'Temizlik etkinlikleri'),
    h('p', { class: 'muted' }, 'Etkinlik oluşturmak için haritadan veya akıştan bir bildirimi açıp "temizlik etkinliği oluştur" düğmesini kullanın.'),
    h('h2', null, 'Yaklaşan'), upcoming.length ? upcoming.map(card) : h('p', { class: 'empty' }, 'Yaklaşan etkinlik yok.'),
    done.length ? [h('h2', null, 'Tamamlanan'), done.map(card)] : null);
}

export async function eventDetailView(root, id) {
  const { event: e } = await api.get('/api/events/' + id);
  const planned = e.status === 'planli';
  const role = h('select', null, Object.entries(EVENT_ROLES).map(([k, v]) => h('option', { value: k, selected: k === (e.myRole || 'katilimci') }, v)));
  const code = h('input', { type: 'text', inputmode: 'numeric', maxlength: 4, placeholder: '4 haneli kod', autocomplete: 'off' });

  root.append(
    h('a', { href: '#/etkinlikler' }, '‹ Etkinlikler'),
    h('h1', { style: { marginTop: '8px' } }, e.title),
    h('div', { class: 'row' }, h('span', { class: 'badge' }, SAFETY[e.safety]), e.reportLevel ? levelBadge(e.reportLevel) : null, h('span', { class: 'badge ' + (planned ? 'st-etkinlik_planlandi' : 'st-cozuldu') }, planned ? 'Planlı' : 'Tamamlandı')),
    photo(e.photo),
    h('p', null, h('b', null, 'Ne zaman: '), `${fmtDate(e.startsAt)} (${e.durationHours} saat)`),
    h('p', null, h('b', null, 'Buluşma: '), e.meetingPoint),
    h('p', null, h('b', null, 'Düzenleyen: '), e.organizerName),
    h('p', null, h('b', null, 'Katılım: '), `${e.rsvpCount}/${e.capacity} · giriş yapan ${e.checkinCount}`),
    e.checklist.length ? h('div', null, h('b', null, 'Getirilecekler'), h('ul', null, e.checklist.map((c) => h('li', null, c)))) : null,
    e.sortingPlan ? h('p', null, h('b', null, 'Ayrıştırma planı: '), e.sortingPlan) : null,
    e.riskChecklist ? h('div', { class: 'notice' }, 'Su kenarı: düzenleyen risk kontrol listesini onayladı. Kıyıya yaklaşırken eldiven ve kapalı ayakkabı kullanın, suya girmeyin.') : null,
    h('a', { href: '#/rapor/' + e.reportId }, 'İlgili bildirimi gör'),

    planned ? h('div', { class: 'card', style: { marginTop: '12px' } },
      e.myRole ? h('div', { class: 'stack' },
        h('div', { class: 'notice ok' }, 'Kayıtlısınız. Rol: ' + EVENT_ROLES[e.myRole]),
        field('Rolünü değiştir', role),
        h('div', { class: 'row' },
          h('button', { class: 'btn sm', onclick: (ev) => run(ev.currentTarget, async () => { await api.post(`/api/events/${e.id}/rsvp`, { role: role.value }); reload(); }) }, 'Rolü kaydet'),
          h('button', { class: 'btn sm ghost', onclick: (ev) => run(ev.currentTarget, async () => { await api.post(`/api/events/${e.id}/rsvp`, { cancel: true }); reload(); }) }, 'Katılımı iptal et')),
        e.myCheckin ? h('div', { class: 'notice ok' }, 'Girişiniz yapıldı. Saatiniz ve kg katkınız etkinlik raporuyla hesaplanır.') : h('div', null,
          field('Alanda giriş kodu', code, 'Kodu düzenleyen alanda paylaşır. Etkinlikten 2 saat önce açılır.'),
          h('button', { class: 'btn', onclick: (ev) => run(ev.currentTarget, async () => { await api.post(`/api/events/${e.id}/checkin`, { code: code.value }); toast('Giriş yapıldı.'); reload(); }) }, 'Giriş yap')))
        : h('div', { class: 'stack' }, field('Rolün', role), h('button', { class: 'btn block', onclick: (ev) => run(ev.currentTarget, async () => { await api.post(`/api/events/${e.id}/rsvp`, { role: role.value }); toast('Katılım kaydedildi.'); reload(); }) }, 'Katılıyorum'))) : null,

    e.mine && planned ? organizerBlock(e) : null,
    e.after ? h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', null, 'Sonuç'),
      h('p', null, `Geri dönüştürülebilir: ${e.after.kgGeri} kg · genel atık: ${e.after.kgGenel} kg · ${e.after.participants} katılımcı · kişi başı ${e.after.hoursEach} saat`),
      h('p', null, h('b', null, 'Tekrarını ne önler? '), e.after.prevention), photo(e.after.afterPhoto, 'Sonrası')) : null);
}

function organizerBlock(e) {
  const kgGeri = h('input', { type: 'number', min: 0, step: '0.1', value: '0' });
  const kgGenel = h('input', { type: 'number', min: 0, step: '0.1', value: '0' });
  const prevention = h('textarea', { maxlength: 400, placeholder: 'Örn: Alana ikinci bir atık kutusu için belediyeye talep verilecek.' });
  let afterPhoto = null;
  const fileInput = h('input', { type: 'file', accept: 'image/*', onchange: async () => { try { afterPhoto = await resizeImage(fileInput.files[0]); } catch (err) { fail(err); } } });
  return h('div', { class: 'card', style: { marginTop: '12px' } },
    h('h3', null, 'Düzenleyen paneli'),
    h('div', { class: 'notice ok' }, h('b', null, 'Giriş kodu: '), h('span', { style: { fontSize: '24px', letterSpacing: '4px' } }, e.code), h('small', null, 'Katılımcılara alanda söyleyin.')),
    h('b', null, 'Katılımcılar'),
    e.attendees.length ? h('ul', null, e.attendees.map((a) => h('li', null, `${a.name} · ${EVENT_ROLES[a.role]}${a.checkedIn ? ' · giriş yaptı' : ''}`))) : h('p', { class: 'muted' }, 'Henüz kayıt yok.'),
    h('h3', null, 'Etkinlik sonu raporu'),
    h('small', null, 'En az bir katılımcı giriş yaptıktan sonra gönderilir. Rapor bildirimi "çözüldü" yapar, önce/sonra paylaşımı ve önleme kampanyası oluşturur.'),
    field('Geri dönüştürülebilir atık (kg)', kgGeri), field('Genel atık (kg)', kgGenel),
    field('Bunun tekrarını ne önler? (zorunlu)', prevention), field('Sonrası fotoğrafı', fileInput),
    h('button', { class: 'btn block', onclick: (ev) => run(ev.currentTarget, async () => {
      await api.post(`/api/events/${e.id}/after`, { kgGeri: Number(kgGeri.value), kgGenel: Number(kgGenel.value), prevention: prevention.value, afterPhoto });
      toast('Rapor gönderildi, bildirim çözüldü olarak işaretlendi.'); reload();
    }) }, 'Raporu gönder'));
}

export async function eventFormView(root, reportId) {
  const { report: r } = await api.get('/api/reports/' + reportId);
  if (r.level === 'tehlike') throw new Error('Tehlike seviyesindeki bildirimler için gönüllü etkinliği açılamaz.');
  const staff = state.user.role !== 'vatandas';
  const soon = new Date(Date.now() + 3 * 24 * 3600 * 1000);
  soon.setMinutes(0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  const localValue = `${soon.getFullYear()}-${pad(soon.getMonth() + 1)}-${pad(soon.getDate())}T10:00`;

  const title = h('input', { type: 'text', maxlength: 80, value: `${r.typeName} temizliği` });
  const starts = h('input', { type: 'datetime-local', value: localValue, required: true });
  const dur = h('input', { type: 'number', min: 0.5, max: 12, step: '0.5', value: '2' });
  const point = h('input', { type: 'text', maxlength: 120, placeholder: 'Örn: Fen Fakültesi önü', required: true });
  const cap = h('input', { type: 'number', min: 2, max: 500, value: '15' });
  const safety = h('select', null, Object.entries(SAFETY).filter(([k]) => staff || k !== 'yuksek').map(([k, v]) => h('option', { value: k, selected: k === 'dusuk' }, v)));
  const list = h('textarea', { placeholder: 'Her satıra bir öğe: eldiven, çöp torbası...' }, 'Eldiven\nÇöp torbası\nKapalı ayakkabı');
  const sorting = h('textarea', { maxlength: 300, placeholder: 'Cam, metal, plastik ayrı; kalanı genel atık...' });
  const risk = h('input', { type: 'checkbox' });
  const submit = h('button', { class: 'btn block', type: 'submit' }, 'Etkinliği oluştur');
  const form = h('form', { onsubmit: (ev) => {
    ev.preventDefault();
    run(submit, async () => {
      const res = await api.post('/api/events', {
        reportId: r.id, title: title.value, startsAt: new Date(starts.value).toISOString(), durationHours: Number(dur.value), meetingPoint: point.value,
        capacity: Number(cap.value), safety: safety.value, checklist: list.value.split('\n').map((s) => s.trim()).filter(Boolean), sortingPlan: sorting.value, riskChecklist: risk.checked,
      });
      toast('Etkinlik oluşturuldu.');
      location.hash = '#/etkinlik/' + res.event.id;
    });
  } },
  field('Başlık', title), field('Başlangıç', starts), field('Süre (saat)', dur), field('Buluşma noktası', point), field('Kontenjan', cap),
  field('Risk seviyesi', safety, 'Yüksek riskli etkinlikleri yalnızca doğrulanmış kurumlar açabilir. 18 yaş altı yalnızca düşük riskliye katılabilir.'),
  field('Getirilecekler', list), field('Ayrıştırma planı', sorting),
  r.category === 'su' ? h('label', { class: 'check' }, risk, h('span', null, 'Su kenarı risk kontrol listesini onaylıyorum: kıyıda zemin kaygan olabilir, kimse suya girmeyecek, eldiven ve kapalı ayakkabı zorunlu, çocuklar yetişkin gözetiminde.')) : null,
  submit);
  root.append(h('a', { href: '#/rapor/' + r.id }, '‹ Bildirime dön'), h('h1', { style: { marginTop: '8px' } }, 'Temizlik etkinliği'), h('p', { class: 'muted' }, `${r.typeName} (${r.level === 'uyari' ? 'Uyarı' : 'Bilgi'})`), form);
}
