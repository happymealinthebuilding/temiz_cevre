// Birden fazla ekranda kullanilan parcalar.
import { api, h, levelBadge, statusBadge, photo, ago, run, toast, fail } from './util.js';
import { FORWARD_STATUS } from '/shared/rules.js';

export const LEVEL_COLOR = { bilgi: '#2f7fc1', uyari: '#d98a00', tehlike: '#c62f2f' };

export function reportCard(r) {
  return h('a', { class: 'card link', href: '#/rapor/' + r.id, style: { display: 'block', textDecoration: 'none', color: 'inherit' } },
    h('div', { class: 'row between' }, h('div', { class: 'row' }, levelBadge(r.level), statusBadge(r.status)), h('small', null, ago(r.createdAt))),
    h('h3', { style: { marginTop: '6px' } }, r.typeName),
    r.description ? h('p', null, r.description.length > 120 ? r.description.slice(0, 120) + '...' : r.description) : null,
    photo(r.photo),
    h('small', null, `${r.authorName} · ${r.counts.seen + r.counts.still + r.counts.worse} onay`,
      r.forwarded ? ` · ${FORWARD_STATUS[r.forwarded.status]}` : '', r.repeatHotspot ? ' · tekrarlayan nokta' : '', r.demo ? ' · demo' : ''));
}

// Waze benzeri "Hala orada mi?" sorusu: kullanicinin henuz yanitlamadigi, baskasina ait acik bir bildirim.
export function stillThereQuestion(reports, onDone) {
  const open = ['bildirildi', 'dogrulandi', 'etkinlik_planlandi', 'devam_ediyor'];
  const r = reports.filter((x) => open.includes(x.status) && !x.mine && !x.myAnswer).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  if (!r) return null;
  const answer = (a) => async (e) => {
    await run(e.currentTarget, async () => {
      await api.post(`/api/reports/${r.id}/confirm`, { answer: a });
      toast('Teşekkürler, yanıtınız kaydedildi.');
      if (onDone) onDone();
    });
  };
  return h('div', { class: 'prompt' },
    h('b', null, 'Hâlâ orada mı?'),
    h('p', null, `${r.typeName} (${ago(r.createdAt)} bildirildi)`),
    h('div', { class: 'row' },
      h('button', { class: 'btn sm', onclick: answer('still') }, 'Evet, orada'),
      h('button', { class: 'btn sm ghost', onclick: answer('gone') }, 'Gitmiş'),
      h('a', { class: 'btn sm ghost', href: '#/rapor/' + r.id }, 'Detay')));
}

export async function safe(fn) {
  try { return await fn(); } catch (e) { fail(e); return undefined; }
}
