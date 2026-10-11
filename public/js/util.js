// Ortak yardimcilar: API istemcisi, guvenli DOM olusturucu (h), bicimlendirme, resim kucultme.
import { STATUS, LEVELS } from '/shared/rules.js';

export const state = { user: null, config: null };

export function getToken() {
  try { return localStorage.getItem('tc_token'); } catch { return null; }
}
export function setToken(t) {
  try { t ? localStorage.setItem('tc_token', t) : localStorage.removeItem('tc_token'); } catch { /* gizli sekme */ }
}

async function request(method, path, body, asBlob) {
  const headers = {};
  const t = getToken();
  if (t) headers.Authorization = 'Bearer ' + t;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error('Sunucuya ulaşılamıyor. Bağlantınızı kontrol edin.');
  }
  if (!res.ok) {
    let msg = 'Bir hata oluştu.';
    try { msg = (await res.json()).error || msg; } catch { /* json degil */ }
    if (res.status === 401 && getToken()) { setToken(null); state.user = null; location.hash = '#/giris'; }
    throw new Error(msg);
  }
  return asBlob ? res.blob() : res.json();
}
export const api = {
  get: (p) => request('GET', p),
  post: (p, b = {}) => request('POST', p, b),
  del: (p) => request('DELETE', p, {}),
  blob: (p) => request('GET', p, undefined, true),
};

// ---- Guvenli DOM olusturucu: metinler her zaman text node olur (XSS yok) ----
function addKids(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k === null || k === undefined || k === false) continue;
    Element.prototype.append.call(el, k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  const late = {};
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'selected') late[k] = v;
    else if (k === 'disabled') el.disabled = true;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  // append: null/false atlanir, diziler duzlestirilir (tarayici varsayilani "null" yazardi)
  el.append = (...more) => addKids(el, more);
  addKids(el, kids);
  for (const [k, v] of Object.entries(late)) el[k] = v;
  return el;
}
export const clear = (el) => { el.replaceChildren(); return el; };

// ---- bildirim, yukleniyor, modal ----
let toastTimer;
export function toast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show' + (isError ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, 3500);
}
export const fail = (err) => toast(err.message || String(err), true);

export function openModal(content) {
  const m = document.getElementById('modal');
  clear(m);
  m.append(h('div', { class: 'modal-box' }, content, h('button', { class: 'btn ghost', onclick: closeModal }, 'Kapat')));
  m.hidden = false;
}
export function closeModal() { document.getElementById('modal').hidden = true; }

// islem sirasinda dugmeyi kilitle ve hatalari goster
export async function run(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); } catch (e) { fail(e); } finally { if (btn) btn.disabled = false; }
}

// ---- bicimlendirme ----
const dtf = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
export const fmtDate = (iso) => (iso ? dtf.format(new Date(iso)) : '');
export function ago(iso) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 90) return 'az önce';
  if (s < 3600) return Math.round(s / 60) + ' dk önce';
  if (s < 86400) return Math.round(s / 3600) + ' sa önce';
  return Math.round(s / 86400) + ' gün önce';
}
export const levelBadge = (level) => h('span', { class: 'badge lv-' + level }, LEVELS[level] || level);
export const statusBadge = (status) => h('span', { class: 'badge st-' + status }, STATUS[status] || status);
export const photo = (src, alt = 'Fotoğraf') => (src ? h('img', { class: 'photo', src, alt, loading: 'lazy' }) : null);

// ---- fotografi kucult (telefon fotograflari cok buyuk olur) ----
export function resizeImage(file, maxDim = 1280, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('Yalnızca JPEG, PNG veya WebP yükleyin.'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxDim / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Fotoğraf okunamadı.')); };
    img.src = url;
  });
}

// ---- form yardimcilari ----
export function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', { class: 'lbl' }, label), input, hint ? h('small', null, hint) : null);
}
export function radioGroup(name, items, selected, onChange) {
  // items: [{v, ad, aciklama}]
  const box = h('div', { class: 'radios' });
  for (const it of items) {
    const input = h('input', { type: 'radio', name, value: it.v, checked: String(it.v) === String(selected), onchange: () => onChange(it.v) });
    box.append(h('label', { class: 'radio' }, input, h('span', null, h('b', null, it.ad), it.aciklama ? h('small', null, it.aciklama) : null)));
  }
  return box;
}
export function downloadBlob(blob, filename) {
  const a = h('a', { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
export function openHtmlBlob(blob) {
  const u = URL.createObjectURL(blob);
  window.open(u, '_blank');
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
