// Giris ve kayit ekrani.
import { state, api, setToken, h, field, run, fail } from './util.js';

export async function authView(root) {
  let mode = 'giris';
  const box = h('div');

  function draw() {
    box.replaceChildren();
    const seg = h('div', { class: 'seg' },
      h('button', { class: mode === 'giris' ? 'on' : '', type: 'button', onclick: () => { mode = 'giris'; draw(); } }, 'Giriş yap'),
      h('button', { class: mode === 'kayit' ? 'on' : '', type: 'button', onclick: () => { mode = 'kayit'; draw(); } }, 'Kayıt ol'));
    box.append(seg);

    const email = h('input', { type: 'email', autocomplete: 'email', required: true });
    const pass = h('input', { type: 'password', autocomplete: mode === 'giris' ? 'current-password' : 'new-password', required: true, minlength: 8 });

    if (mode === 'giris') {
      const form = h('form', { onsubmit: async (e) => {
        e.preventDefault();
        await run(form.querySelector('button'), async () => {
          const r = await api.post('/api/login', { email: email.value, password: pass.value });
          setToken(r.token); state.user = r.user; location.hash = '#/akis';
        });
      } }, field('E-posta', email), field('Şifre', pass), h('button', { class: 'btn block', type: 'submit' }, 'Giriş yap'));
      box.append(form,
        h('div', { class: 'notice ok' }, h('b', null, 'Deneme hesabı: '), 'ayse@demo.test  /  demo1234', h('small', null, 'Demo verisi yüklüyse çalışır (npm run seed).')));
    } else {
      const ad = h('input', { type: 'text', autocomplete: 'name', required: true, maxlength: 60 });
      const adult = h('input', { type: 'checkbox' });
      const guardian = h('input', { type: 'checkbox' });
      const kvkk = h('input', { type: 'checkbox' });
      const cert = h('input', { type: 'checkbox', checked: true });
      const form = h('form', { onsubmit: async (e) => {
        e.preventDefault();
        await run(form.querySelector('button[type=submit]'), async () => {
          const r = await api.post('/api/register', {
            ad: ad.value, email: email.value, password: pass.value, adult: adult.checked, guardian: guardian.checked, kvkk: kvkk.checked, certConsent: cert.checked,
          });
          setToken(r.token); state.user = r.user; location.hash = '#/akis';
        });
      } },
      field('Ad Soyad', ad, 'Başkalarına yalnızca adınız ve soyadınızın ilk harfi görünür.'),
      field('E-posta', email, 'Fidan sertifikanız bu adrese gönderilir.'),
      field('Şifre', pass, 'En az 8 karakter.'),
      h('label', { class: 'check' }, adult, h('span', null, '18 yaşından büyüğüm.')),
      h('label', { class: 'check' }, guardian, h('span', null, '18 yaşından küçüğüm ve velim kullanımına izin veriyor (yalnızca düşük riskli etkinliklere katılabilirim).')),
      h('label', { class: 'check' }, kvkk, h('span', null, 'Bu bir üniversite ders projesi pilotudur. Ad, e-posta, konum ve fotoğraf bilgilerimin yalnızca proje kapsamında işlenmesini kabul ediyorum. Hesabımı ve verilerimi istediğim zaman Profil sayfasından silebilirim.')),
      h('label', { class: 'check' }, cert, h('span', null, 'Fidan sertifikamın kayıtlı e-postama gönderilmesini kabul ediyorum.')),
      h('button', { class: 'btn block', type: 'submit' }, 'Kayıt ol'));
      box.append(form);
    }
  }
  draw();
  root.append(
    h('div', { style: { textAlign: 'center', margin: '16px 0 12px' } },
      h('h1', null, 'Temiz Çevre'),
      h('p', { class: 'muted' }, 'Ege Üniversitesi ve Bornova çevresindeki atık ve su kirliliğini birlikte bildir, doğrula, temizle.')),
    box);
  return undefined;
}
