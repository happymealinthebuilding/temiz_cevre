# Temiz Çevre (ders projesi prototipi)

Ege Üniversitesi ve Bornova çevresinde atık ve su kirliliğini bildirme, doğrulama, gönüllü temizlik, önleme kampanyaları ve aylık jeton/fidan ödül sistemi. Telefona uygulama indirmek gerekmez: tarayıcıdan açılır.

## Mac'te kurulum (M1 Air sorunsuz çalıştırır, Colab gerekmez)
1. Node.js 20 veya üstünü kur: https://nodejs.org (LTS). Kontrol: Terminal'de `node -v`
2. Zip'i aç, klasörü VS Code'da aç: `File > Open Folder > temiz-cevre`. Terminal: `Terminal > New Terminal`
3. Demo verisini ekle (bir kez): `npm run seed`  (ekranda moderatör şifresi yazar, not al)
4. Başlat: `npm start` ve tarayıcıda http://localhost:3000 aç. Durdurmak için Ctrl+C.

Paket kurulumu yoktur (`npm install` gerekmez). Demo hesabı: `ayse@demo.test` / `demo1234`.

## Demo hesapları (hepsinin şifresi `demo1234`)
| E-posta | Senaryo |
|---|---|
| ayse@demo.test | En aktif kullanıcı. 9 jetonu var; ayı kapatınca 10. jeton ve fidan hakkı doğar |
| mehmet@demo.test | Doğrulayıcı. Sıralamada 2 etkinlikte kaldığı için "en az 3 işlem" kuralı nedeniyle girmez |
| elif@demo.test | Tehlikeli atık bildirdi: gönüllü etkinlik açılamaz, e-posta taslağı hazır |
| can@demo.test | Tamamlanmış etkinlik düzenledi (önce/sonra paylaşımı, önleme kampanyası); düşük riskli etkinliği var |
| zeynep@demo.test | Orta riskli "Dere kenarı temizliği" etkinliğinin düzenleyicisi (giriş kodu 4821) |
| burak@demo.test | 18 yaş altı: orta riskli etkinliğe katılmayı dener (engellenir), "Bisiklet alanı" düşük riskli etkinliğe katılır |
| selin@demo.test | Düşük güven puanı: bildirimi 3 onay ister (2'si var); kaldırılmış yanlış bildirimi var |
| deniz@demo.test | Balık ölümü (tehlike, yetkili süreci "işlemde") ve su kenarı etkinliği (risk kontrol listesi, giriş kodu 2468) |
| emre@demo.test | Tekrarlayan nokta (18 gün önce temizlenip yeniden kirlenen yer) ve belediyeye kampanya |
| gizem@demo.test | "Güncel olmayabilir" köpük bildirimi; 2 "gitmiş" yanıtı olan bildirim (bir yanıt daha çözer) |
| oguz@demo.test | Adı gizli ("Anonim") ve sıralamada Ayşe ile Can ile berabere 1. |
| melis@demo.test | Hiç işlemi yok: boş ekranlar ve test görevleri; tamamlanmış okul kampanyası |
| yetkili@demo.test | Belediye yetkilisi rolü: bildirimlerde "yetkili iletim durumu" güncelleyebilir, yönetim paneli açılır |

Etkinlik giriş kodları: Dere kenarı 4821, Dere mazgalı 2468, Bisiklet alanı 1122 (düzenleyen hesapla etkinlik sayfasında görünür).

## Geçmiş etkinlikler (tamamlanmış 4 etkinlik)
`npm run seed` demo verisiyle birlikte bu etkinlikleri de ekler; tek başına: `node server/cli.js seed-history`.
Etkinlikler: Gaziemir Optimum çevresi (28 Ekim, 3 kişi), Buca plastik atık (15 Kasım, 7 kişi), Vytautas Magnus Üniversitesi kampüsü kağıt ve poster (26 Kasım, 5 kişi), Akyaka sahil çöp kutusu (6 Aralık, kişisel).
Bunlar demo değildir: `purge-demo` silmez. Katılımcılar giriş yapamayan hesaplardır ("Anonim" görünür) ve test istatistiğine sayılmaz. Kg ve süre değerleri tahmindir; `data/db.json` içinde düzenlenebilir.

## Sunum (demo) için
- Telefon görünümü: Chrome'da sayfayı aç, F12, cihaz simgesi (mobil görünüm).
- Ayşe'nin 9 jetonu vardır: moderatör olarak `Profil > Yönetim panelini > Ay kapat` ile bu ayı kapatınca 10. jetonu kazanır, fidan hakkı ve sertifika oluşur.
- Moderatör girişi (`mod@temizcevre.test`) ile Yönetim paneli, e-posta taslakları ve test sonuçları görünür. Şifreyi unutursan: `node server/cli.js set-password mod@temizcevre.test YeniSifre123`

## Gerçek kullanıcı testi
1. Önce demo verisini sil: `npm run purge-demo` (veya Yönetim panelinde "Demo verisini sil").
2. Aynı Wi-Fi'deki telefonlar: `npm start` çıktısındaki "Aynı Wi-Fi'deki telefonlardan" adresini açar.
3. Uzaktaki testçiler için HTTPS tünel: `brew install cloudflared` sonra `cloudflared tunnel --url http://localhost:3000`. Verilen https adresini paylaş. (Telefonun "Konumumu kullan" düğmesi yalnızca HTTPS'te çalışır; HTTP'de haritadan konum seçilir.) Bilgisayar açık ve uykuda değilken çalışır.
4. Testçiler kendileri kayıt olur; Profil sayfasında 3 test görevi ve geri bildirim formu vardır.

## Verileri VS Code'da görme / elle kullanıcı ekleme
- Tüm veri `data/db.json` dosyasındadır; VS Code'da açıp izleyebilirsin (fotoğraflar `data/uploads`).
- Kullanıcı ekle: `node server/cli.js add-user "Ad Soyad" eposta sifre123`
- Kullanıcıları listele: `node server/cli.js list-users`; sonuç özeti: `node server/cli.js stats`
- CSV çıktısı (tez/sunum için): `npm run export` -> `data/export/`
- Sunucu açıkken dosya değişirse sunucu otomatik yeniden okur. `db.json`'u elle düzenlerken geçerli JSON bıraktığından emin ol.
- Her şeyi sıfırla: `npm run reset`

## Önemli sınırlar (sunumda dürüstçe söyle)
- Kısa video yok; yalnızca fotoğraf, 24 saatlik hikaye ve önce/sonra paylaşımı var.
- Yüz/plaka bulanıklaştırma otomatik değil; formda uyarı verilir.
- Yetkililere e-posta otomatik gitmez: Yönetim panelinde taslak oluşur, moderatör gönderir.
- Anlık konuma göre bildirim (push) yok; "Hâlâ orada mı?" sorusu akışta ve haritada sorulur.
- Veri tabanı tek dosyadır: onlarca kullanıcılı pilot için uygundur, gerçek yayın için değil.

## Test
`npm test` (sunucuyu geçici klasörde başlatıp ana akışları dener).
