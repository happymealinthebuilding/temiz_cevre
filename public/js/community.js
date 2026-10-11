// Onleme kampanyalari ve aylik siralama.
import { api, h, field, run, toast, ago } from './util.js';
import { CAMPAIGN_TARGETS } from '/shared/rules.js';

const reload = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

export async function campaignsView(root) {
  const { campaigns } = await api.get('/api/campaigns');
  const title = h('input', { type: 'text', maxlength: 100, required: true, placeholder: 'Örn: Kampüste yeniden kullanılabilir bardak' });
  const desc = h('textarea', { maxlength: 600, required: true, placeholder: 'Neyi, kimden, nasıl istiyorsunuz?' });
  const target = h('select', null, Object.entries(CAMPAIGN_TARGETS).map(([k, v]) => h('option', { value: k }, v)));
  const submit = h('button', { class: 'btn block', type: 'submit' }, 'Kampanyayı başlat');
  const form = h('form', { onsubmit: (e) => {
    e.preventDefault();
    run(submit, async () => { await api.post('/api/campaigns', { title: title.value, description: desc.value, target: target.value }); toast('Kampanya başlatıldı.'); reload(); });
  } }, field('Başlık', title), field('Açıklama', desc), field('Kime çağrı?', target), submit);

  root.append(
    h('h1', null, 'Önleme kampanyaları'),
    h('p', { class: 'muted' }, 'Temizlik tek seferliktir; asıl çözüm tekrarını önlemektir. Etkinlik raporlarından otomatik kampanya açılır, kendiniz de başlatabilirsiniz.'),
    campaigns.length ? campaigns.map((c) => h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('span', { class: 'badge ' + (c.status === 'aktif' ? 'st-dogrulandi' : 'st-cozuldu') }, c.status === 'aktif' ? 'Aktif' : 'Tamamlandı'), h('small', null, ago(c.createdAt))),
      h('h3', { style: { marginTop: '6px' } }, c.title), h('p', null, c.description),
      h('small', null, `Çağrı: ${c.targetLabel} · ${c.authorName}${c.reportId ? ' · ' : ''}`, c.reportId ? h('a', { href: '#/rapor/' + c.reportId }, 'ilgili bildirim') : null),
      h('div', { class: 'row', style: { marginTop: '8px' } },
        h('button', { class: 'btn sm ' + (c.iSupport ? 'on' : 'ghost'), onclick: (e) => run(e.currentTarget, async () => { await api.post(`/api/campaigns/${c.id}/support`); reload(); }) }, `${c.iSupport ? 'Destekliyorsun' : 'Destekle'} (${c.supports})`),
        c.mine && c.status === 'aktif' ? h('button', { class: 'btn sm ghost', onclick: (e) => run(e.currentTarget, async () => { await api.post(`/api/campaigns/${c.id}/status`, { status: 'tamamlandi' }); reload(); }) }, 'Tamamlandı say') : null))) : h('p', { class: 'empty' }, 'Henüz kampanya yok.'),
    h('h2', null, 'Yeni kampanya'), form);
}

export async function leaderboardView(root) {
  const params = new URLSearchParams((location.hash.split('?')[1]) || '');
  const data = await api.get('/api/leaderboard' + (params.get('month') ? '?month=' + encodeURIComponent(params.get('month')) : ''));
  const select = h('select', { onchange: () => { location.hash = '#/siralama?month=' + select.value; } }, data.months.map((m) => h('option', { value: m, selected: m === data.month }, m)));

  root.append(
    h('h1', null, 'Aylık sıralama'),
    h('p', { class: 'muted' }, `Her kategoride ilk 3 kişi ay sonunda 1 jeton kazanır. 10 jeton = senin adına bir fidan ve e-posta ile sertifika. Sıralamaya girmek için kategoride en az ${data.minActions} işlem gerekir.`),
    field('Ay', select), data.closed ? h('div', { class: 'notice ok' }, 'Bu ay kapatıldı; jetonlar dağıtıldı.') : h('div', { class: 'notice' }, 'Bu ay devam ediyor. Jetonlar ay kapanınca verilir.'),
    Object.values(data.categories).map((c) => h('div', { class: 'card' },
      h('h3', null, c.ad), h('small', null, 'Ölçüt: ' + c.unit),
      c.top.length ? c.top.map((x) => h('div', { class: 'rank' + (x.mine ? ' mine' : '') }, h('span', { class: 'n' }, x.rank), h('span', { class: 'grow' }, x.name + (x.mine ? ' (sen)' : '')), h('span', null, String(x.value)))) : h('p', { class: 'muted' }, 'Henüz sıralamaya giren yok.'),
      c.me ? h('small', null, `Sen: ${c.me.value} (${c.me.actions} işlem)${c.me.eligible ? ` · sıra ${c.me.rank}` : ` · sıralama için ${Math.max(0, data.minActions - c.me.actions)} işlem daha`}`) : h('small', null, 'Bu ay henüz bu kategoride işlemin yok.'))),
    h('a', { class: 'btn ghost block', href: '#/profil' }, 'Jetonlarım ve fidanlarım'));
}
