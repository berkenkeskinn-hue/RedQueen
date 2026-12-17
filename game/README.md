# Black Montana — Semt 1 (deneme sürümü)

Tarayıcıda, telefonda dokunmatik kontrolle oynanan izometrik 3D hayatta kalma / nişancı oyunu.
Hikâye ve tasarım kararları: [`../docs/hikaye-cevaplari.md`](../docs/hikaye-cevaplari.md)

## Bu sürümde olanlar
- Semt 1 — Yüzey ve Giriş: karlı dağ yolu, bekçi kulübesi, giriş binası, güvenli oda, jeneratör, asansör holü
- Ana yol: ceset → mektup → ofisteki not (kod 4471) → güvenlik odası (kırmızı kart, pompalı) → soyunma odası (sigorta) → jeneratör → asansör
- Tek tür enfekte (kıyafetleri semte göre değişir): hızlı, öfkeli, sadece ısırır (can + enfeksiyon), görerek fark eder, normal kapıları açar, mırıldanır, nadiren duraksar
- Takım tüfeği + pompalı, hafif nişan yardımı, sürüklenebilir ateş tuşu
- Can / enfeksiyon çubukları, 8 kutulu çanta, 2 hızlı yuva, pilli el feneri, Northline Kredisi
- Belgeler, ses kaydı, koleksiyonlar (arşiv menüsü), CIA terminali (seçmeli diyalog), depo, dinlenme yatağı
- Otomatik kayıt (binaya giriş, güvenli oda, kart, elektrik, asansör), ölüm ekranı, son ekranı
- Türkçe / İngilizce, ses, grafik kalitesi ve tuş boyutu ayarları

## Dosyalar
- `index.html` — arayüz ve stiller
- `js/data.js` — harita, eşyalar, belgeler, enfekte yerleşimleri
- `js/world.js` — 3D dünya, çarpışma, görüş hattı, yol bulma
- `js/entities.js` — Nathan ve enfekte modelleri
- `js/main.js` — oyun döngüsü, savaş, yapay zekâ, etkileşimler, kayıt
- `js/ui.js` — HUD, menüler, çanta, arşiv, tuş takımı, diyalog
- `js/input.js` — dokunmatik joystick ve ateş tuşu
- `js/audio.js` — kodla üretilen sesler
- `js/i18n.js` — Türkçe / İngilizce metinler ve iç ses replikleri

Three.js 0.170.0 jsDelivr üzerinden yüklenir; derleme adımı yoktur.
