// Hem sunucu hem tarayici bu dosyayi kullanir: siniflandirma, siddet puani, durumlar.
// Ders 3 (kirliligin etkisi: kimyasal yapi, yogunluk, surreklilik; noktasal / noktasal olmayan kaynak)
// ve Ders 8 (tehlikeli atik: yanici, asindirici, tepkimeye giren, zehirli) kavramlarina dayanir.

export const CATEGORIES = {
  atik: { ad: 'Atık' },
  su: { ad: 'Su' },
};

export const SOURCE_LABEL = {
  noktasal: 'Noktasal kaynak (tek bir yer)',
  'noktasal-olmayan': 'Noktasal olmayan kaynak (geniş alana yayılmış)',
};

// typeScore: 1 zararsiz/bozunur, 2 orta, 3 toksik/tehlikeli
export const TYPES = [
  { id: 'cop', cat: 'atik', ad: 'Dağınık çöp', source: 'noktasal-olmayan', typeScore: 1, minLevel: 'bilgi', fastHours: null },
  { id: 'kacak_dokum', cat: 'atik', ad: 'Kaçak çöp / moloz dökümü', source: 'noktasal', typeScore: 2, minLevel: 'bilgi', fastHours: null },
  { id: 'tasan_kutu', cat: 'atik', ad: 'Taşan çöp kutusu', source: 'noktasal', typeScore: 1, minLevel: 'bilgi', fastHours: 72 },
  { id: 'terk_esya', cat: 'atik', ad: 'Terk edilmiş eşya', source: 'noktasal', typeScore: 1, minLevel: 'bilgi', fastHours: null },
  { id: 'tehlikeli_atik', cat: 'atik', ad: 'Tehlikeli atık (varil, pil, yağ, tıbbi / sanayi atığı)', source: 'noktasal', typeScore: 3, minLevel: 'tehlike', forceHazard: true, fastHours: null },
  { id: 'bulanik', cat: 'su', ad: 'Bulanık / çamurlu su (tortu)', source: 'noktasal-olmayan', typeScore: 1, minLevel: 'uyari', fastHours: 48 },
  { id: 'organik', cat: 'su', ad: 'Kanalizasyon / organik atık', source: 'noktasal', typeScore: 2, minLevel: 'uyari', fastHours: 48 },
  { id: 'kimyasal', cat: 'su', ad: 'Kimyasal tabaka veya renk değişimi', source: 'noktasal', typeScore: 3, minLevel: 'tehlike', forceHazard: true, fastHours: 48 },
  { id: 'kopuk', cat: 'su', ad: 'Köpük', source: 'noktasal', typeScore: 2, minLevel: 'uyari', fastHours: 24 },
  { id: 'alg', cat: 'su', ad: 'Alg patlaması', source: 'noktasal-olmayan', typeScore: 2, minLevel: 'uyari', fastHours: 72 },
  { id: 'balik_olumu', cat: 'su', ad: 'Balık ölümü', source: 'noktasal', typeScore: 3, minLevel: 'uyari', fastHours: 48 },
  { id: 'tikali_dere', cat: 'su', ad: 'Tıkanmış dere / mazgal', source: 'noktasal', typeScore: 1, minLevel: 'uyari', fastHours: null },
];

export const SIZES = [
  { v: 1, ad: 'Küçük', aciklama: 'Bir torba kadar' },
  { v: 2, ad: 'Orta', aciklama: 'Bir yığın / birkaç metrekare' },
  { v: 3, ad: 'Büyük', aciklama: 'Geniş bir alan veya tüm su kütlesi' },
];

export const PERSISTENCE = [
  { v: 1, ad: 'Çabuk bozunur', aciklama: 'Organik, kısa sürede kaybolur' },
  { v: 2, ad: 'Yavaş bozunur', aciklama: 'Aylar - yıllar sürer (ör. plastik, tekstil)' },
  { v: 3, ad: 'Bozunmaz / kalıcı', aciklama: 'Cam, metal, kimyasal, ağır metal' },
];

export const HAZARD_FLAGS = [
  { id: 'yanici', ad: 'Yanıcı (kolay tutuşur)' },
  { id: 'asindirici', ad: 'Aşındırıcı (asit veya baz)' },
  { id: 'tepkimeli', ad: 'Tepkimeye girer (patlama veya zehirli buhar)' },
  { id: 'zehirli', ad: 'Zehirli (kurşun, kadmiyum, kimyasal)' },
];

export const LEVELS = { bilgi: 'Bilgi', uyari: 'Uyarı', tehlike: 'Tehlike' };
const LEVEL_ORDER = { bilgi: 0, uyari: 1, tehlike: 2 };

export const STATUS = {
  bildirildi: 'Bildirildi',
  dogrulandi: 'Doğrulandı',
  etkinlik_planlandi: 'Etkinlik planlandı',
  devam_ediyor: 'Temizlik sürüyor',
  cozuldu: 'Çözüldü',
  kaldirildi: 'Kaldırıldı',
};

export const OPEN_STATUSES = ['bildirildi', 'dogrulandi', 'etkinlik_planlandi', 'devam_ediyor'];

export const FORWARD_STATUS = { taslak: 'E-posta taslağı hazır', gonderildi: 'Yetkiliye iletildi', alindi: 'Yetkili aldı', islemde: 'İşlemde', cozuldu: 'Yetkili çözdü' };

export const SAFETY = { dusuk: 'Düşük risk', orta: 'Orta risk', yuksek: 'Yüksek risk (yalnızca doğrulanmış kurum)' };
export const EVENT_ROLES = { katilimci: 'Katılımcı', guvenlik: 'Güvenlik sorumlusu', ayristirma: 'Ayrıştırma sorumlusu', fotograf: 'Fotoğrafçı' };
export const CAMPAIGN_TARGETS = { belediye: 'Belediye', isletme: 'İşletme', okul: 'Okul', kurum: 'Kurum / üniversite', diger: 'Diğer' };
export const LEADERBOARD_CATEGORIES = {
  bildirimci: 'Bildirimci',
  gonullu: 'Gönüllü',
  temizleyici: 'Temizleyici',
};
export const LEADERBOARD_UNITS = { bildirimci: 'doğrulanmış bildirim', gonullu: 'gönüllü saati', temizleyici: 'kg ayrıştırılan atık' };

export function getType(id) {
  return TYPES.find((t) => t.id === id) || null;
}

// Siddet = Tur x Boyut x Kalicilik (1..27). Tehlikeli atik secenegi veya isaretli tehlike kutusu her zaman "tehlike" yapar.
export function computeSeverity({ typeId, size, persistence, hazard = [] }) {
  const t = getType(typeId);
  if (!t) throw new Error('Bilinmeyen tür');
  const score = t.typeScore * size * persistence;
  let level = score <= 6 ? 'bilgi' : score <= 12 ? 'uyari' : 'tehlike';
  if (LEVEL_ORDER[level] < LEVEL_ORDER[t.minLevel]) level = t.minLevel;
  const forced = Boolean(t.forceHazard) || hazard.length > 0;
  if (forced) level = 'tehlike';
  return { score, level, forced };
}

export function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Istanbul saatiyle (UTC+3) ay anahtari: "2026-10"
export function monthKey(iso) {
  return new Date(Date.parse(iso) + 3 * 3600 * 1000).toISOString().slice(0, 7);
}
