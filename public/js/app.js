// Yonlendirici (hash tabanli) ve oturum yonetimi.
import { state, api, getToken, h, clear, fail } from './util.js';
import { authView } from './auth.js';
import { feedView, listView } from './feed.js';
import { mapView } from './map.js';
import { reportFormView, reportDetailView } from './report.js';
import { eventsView, eventDetailView, eventFormView } from './events.js';
import { campaignsView, leaderboardView } from './community.js';
import { profileView } from './me.js';
import { adminView } from './admin.js';

const root = document.getElementById('view');
let cleanup = null;

const ROUTES = [
  [/^#\/giris$/, authView, { public: true, tab: '' }],
  [/^#\/akis$/, feedView, { tab: 'akis' }],
  [/^#\/liste$/, listView, { tab: 'harita' }],
  [/^#\/harita$/, mapView, { tab: 'harita', full: true }],
  [/^#\/olustur$/, reportFormView, { tab: 'olustur' }],
  [/^#\/rapor\/([\w-]+)$/, reportDetailView, { tab: 'akis' }],
  [/^#\/etkinlikler$/, eventsView, { tab: 'etkinlikler' }],
  [/^#\/etkinlik\/([\w-]+)$/, eventDetailView, { tab: 'etkinlikler' }],
  [/^#\/etkinlik-yeni\/([\w-]+)$/, eventFormView, { tab: 'etkinlikler' }],
  [/^#\/kampanyalar$/, campaignsView, { tab: 'profil' }],
  [/^#\/siralama$/, leaderboardView, { tab: 'profil' }],
  [/^#\/profil$/, profileView, { tab: 'profil' }],
  [/^#\/yonetim$/, adminView, { tab: 'profil' }],
];

export async function refreshUser() {
  if (!getToken()) { state.user = null; return; }
  try { state.user = (await api.get('/api/me')).user; } catch { state.user = null; }
}

async function render() {
  if (cleanup) { try { cleanup(); } catch { /* yoksay */ } cleanup = null; }
  const hash = (location.hash || '#/akis').split('?')[0];
  if (!state.config) {
    try { state.config = await api.get('/api/config'); document.title = state.config.appName; } catch (e) { fail(e); }
  }
  if (state.user === null && getToken()) await refreshUser();
  const match = ROUTES.map(([re, fn, opts]) => [re.exec(hash), fn, opts]).find(([m]) => m);
  if (!match) { location.hash = '#/akis'; return; }
  const [m, fn, opts] = match;
  if (!opts.public && !state.user) { location.hash = '#/giris'; return; }
  if (opts.public && state.user) { location.hash = '#/akis'; return; }

  document.body.classList.toggle('noauth', !state.user);
  document.getElementById('who').textContent = state.user ? state.user.ad.trim()[0].toUpperCase() : '';
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('active', a.dataset.tab === opts.tab));
  root.className = opts.full ? 'full' : '';
  clear(root);
  root.append(h('p', { class: 'empty' }, 'Yükleniyor...'));
  try {
    const box = h('div');
    const c = await fn(box, m[1]);
    if (typeof c === 'function') cleanup = c;
    clear(root).append(box);
    if (!opts.full) window.scrollTo(0, 0);
  } catch (e) {
    clear(root).append(h('div', { class: 'notice danger' }, e.message || 'Bir hata oluştu.'), h('a', { class: 'btn', href: '#/akis' }, 'Akışa dön'));
  }
}

window.addEventListener('hashchange', render);
render();
