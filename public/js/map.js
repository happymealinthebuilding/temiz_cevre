// Harita ekrani (Leaflet + OpenStreetMap) ve rapor formu icin konum secici.
import { api, state, h, ago } from './util.js';
import { stillThereQuestion } from './components.js';

const L = window.L;
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = '&copy; OpenStreetMap katkıda bulunanlar';

export async function mapView(root) {
  const { reports } = await api.get('/api/reports');
  let cat = '';
  let showResolved = false;
  const mapEl = h('div', { id: 'map' });
  const bar = h('div', { class: 'mapbar' });
  const promptBox = h('div', { class: 'mapprompt' });
  root.style.position = 'relative';
  root.append(bar, mapEl, promptBox);

  const [lat, lng] = state.config.mapCenter;
  const map = L.map(mapEl, { zoomControl: false }).setView([lat, lng], 14);
  L.control.zoom({ position: 'topright' }).addTo(map);
  L.tileLayer(TILES, { maxZoom: 19, attribution: ATTR }).addTo(map);
  const layer = L.layerGroup().addTo(map);

  const legend = L.control({ position: 'bottomleft' });
  legend.onAdd = () => {
    const d = L.DomUtil.create('div', 'legend');
    d.innerHTML = '<i style="background:#2f7fc1"></i>Bilgi &nbsp;<i style="background:#d98a00"></i>Uyarı &nbsp;<i style="background:#c62f2f"></i>Tehlike &nbsp;<i style="background:#7d8a84"></i>Çözüldü';
    return d;
  };
  legend.addTo(map);

  function drawMarkers() {
    layer.clearLayers();
    for (const r of reports) {
      if (cat && r.category !== cat) continue;
      const resolved = r.status === 'cozuldu';
      if (resolved && !showResolved) continue;
            const m = L.marker([r.lat, r.lng], {
        icon: L.divIcon({ className: 'pin-wrap', html: `<span class="pin ${resolved ? 'lv-cozuldu' : 'lv-' + r.level}${r.level === 'tehlike' && !resolved ? ' pulse' : ''}"></span>`, iconSize: [26, 26], iconAnchor: [13, 13] }),
      }).addTo(layer);
      const pop = h('div', null,
        h('b', null, r.typeName), h('br'),
        h('small', null, `${ago(r.createdAt)} · ${r.verifiedAt ? 'doğrulandı' : 'doğrulama bekliyor'}${r.stale ? ' · güncel olmayabilir' : ''}`),
        h('a', { href: '#/rapor/' + r.id, style: { display: 'inline-block', marginTop: '6px' } }, 'Ayrıntılar'));
      m.bindPopup(pop);
    }
  }

  function drawBar() {
    const chip = (label, active, fn) => h('button', { class: 'chip' + (active ? ' on' : ''), type: 'button', onclick: fn }, label);
    bar.replaceChildren(
      chip('Tümü', !cat, () => { cat = ''; drawBar(); drawMarkers(); }),
      chip('Atık', cat === 'atik', () => { cat = 'atik'; drawBar(); drawMarkers(); }),
      chip('Su', cat === 'su', () => { cat = 'su'; drawBar(); drawMarkers(); }),
      chip('Çözülenler', showResolved, () => { showResolved = !showResolved; drawBar(); drawMarkers(); }),
      h('a', { class: 'chip', href: '#/liste' }, 'Liste'));
  }
  drawBar();
  drawMarkers();
  const q = stillThereQuestion(reports, () => window.dispatchEvent(new HashChangeEvent('hashchange')));
  if (q) promptBox.append(q);
  setTimeout(() => map.invalidateSize(), 50);
  return () => map.remove();
}

// Rapor formunda konum secimi: haritaya dokun veya isareti surukle. Telefon konumu yalnizca HTTPS'te calisir.
export function locationPicker(onChange) {
  const el = h('div', { class: 'map small' });
  const info = h('small', null, 'Haritaya dokunarak veya işareti sürükleyerek konumu seçin.');
  const wrap = h('div', null, el, info);
  let map = null;
  let marker = null;
  const set = (lat, lng, pan) => {
    if (!marker) {
      marker = L.marker([lat, lng], { draggable: true }).addTo(map);
      marker.on('dragend', () => { const p = marker.getLatLng(); set(p.lat, p.lng, false); });
    } else marker.setLatLng([lat, lng]);
    if (pan) map.setView([lat, lng], Math.max(map.getZoom(), 17));
    info.textContent = `Seçilen konum: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    onChange({ lat, lng });
  };
  // harita elemani DOM'a eklendikten sonra baslatilmali
  setTimeout(() => {
    const [clat, clng] = state.config.mapCenter;
    map = L.map(el).setView([clat, clng], 15);
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTR }).addTo(map);
    map.on('click', (e) => set(e.latlng.lat, e.latlng.lng, false));
  }, 0);
  const locate = () => {
    if (!navigator.geolocation) { info.textContent = 'Bu tarayıcı konum vermiyor; haritadan seçin.'; return; }
    info.textContent = 'Konum alınıyor...';
    navigator.geolocation.getCurrentPosition(
      (p) => set(p.coords.latitude, p.coords.longitude, true),
      () => { info.textContent = 'Konum alınamadı (HTTPS gerekebilir veya izin verilmedi). Haritadan seçin.'; },
      { enableHighAccuracy: true, timeout: 10000 });
  };
  return { el: wrap, locate, destroy: () => map && map.remove() };
}
