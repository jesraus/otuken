# Ötüken

**Oyna:** https://otuken.onrender.com · **English:** see [CONTRIBUTING.md](CONTRIBUTING.md)

Tarayıcıda çalışan, Türk mitolojisi üstüne kurulu bir 3B gerçek zamanlı strateji oyunu. Kuruluş Çağı'ndan Titanlar Çağı'na beş çağ boyunca obanı kur, kaynak topla, ordu bas, titanları uyandır, rakibi yık.

## Çalıştırma

- `baslat.bat` dosyasına çift tıkla (Node.js gerekir). Tarayıcıda `http://localhost:5173` açılır.
- Elle: `node server.js`, sonra tarayıcıdan `http://localhost:5173`.
- **Arkadaş testi (Google girişi olmadan):** `baslat-arkadas.bat` çift tıkla. Çıkan adresin sonuna `/?test` ekleyip arkadaşlarına gönder (isim için `/?test&ad=İsim`). Herkes o adresten girer: Çok Oyunculu > Oda Kur, diğerleri oda koduyla katılır. Sunucu giriş kontrolü kapalı çalışır, adresi sadece arkadaşlarınla paylaş.
- Arkadaşınla internet üzerinden oynamak için `baslat-online.bat`: sunucuyu başlatır ve localhost.run üzerinden geçici bir adres açar (OpenSSH gerekir).
- Three.js CDN'den yüklenir, ilk açılışta internet gerekir. Kurulum / derleme adımı yok.
- Harita resimleri: harita üretici değişince `node tools/bake-map-previews.mjs`, ardından sunucu açıkken `node tools/bake-map-pictures.mjs`.
- Geçici, herkese açık yayın: sunucu `OTUKEN_MISAFIR=1` ile başlarsa Google girişi yerine yalnız ad sorulur (`src/testmode.js`, `GUEST`). Puan ve kayıtlar oyuncunun tarayıcısında kalır, genel sohbet kapalıdır, oda kurup birlikte oynanır.
- Eski tarayıcılar (Windows XP'nin son Chrome'u 49 dahil) aynı oyunu tek dosya olarak alır: `eski/oyun.js`. `src/`, `style.css` ya da `tools/eski/` değişince yeniden üret: `node tools/build-eski.mjs <node_modules> <three 0.160 klasörü>` (esbuild, postcss ve acorn gerekir), sonra `node test/eski-test.mjs`. Yerelde `?eski` ile her tarayıcıda denenir. İçinde Three.js (MIT) vardır.

## Kontroller

| Tuş / fare | İşlev |
|---|---|
| Sol tık / sürükle | Seç / kutu ile seç |
| Shift + sol tık | Seçime ekle / çıkar |
| Çift tık | Ekrandaki aynı türden tüm birimleri seç |
| Sağ tık | Yürü (düşmana aldırmadan), saldır, topla, inşa et / onar; bina seçiliyken toplanma noktası |
| Köylüyle oduncu kampına / maden ocağına sağ tık | Kampa en yakın ağaçta / madende çalış |
| Shift + sağ tık | Komutu sıraya ekle |
| K, sonra sol tık | Saldırarak yürü (asker seçiliyken): yolda gördüğü düşman birim ve binalarla dövüşür, sonra yoluna devam eder; Shift + sol tık sıraya ekler |
| V, sonra sol tık | Devriye (asker seçiliyken): bulunduğu yerle hedef nokta arasında gidip gelir, yolda dövüşür |
| WASD / ok tuşları / ekran kenarı | Kamerayı kaydır (WASD yalnızca kamerayı oynatır) |
| Fare tekerleği | İmlece doğru yakınlaş / uzaklaş |
| Orta tuş sürükle | Kamerayı döndür |
| Ctrl+1..9 / 1..9 | Grup ata / seç (çift bas: kamerayı götür) |
| Home / Backspace | Şehir merkezine git |
| M | Kumandana git ve onu seç |
| Boşluk | Son uyarının olduğu yere git |
| . (nokta) / Tab | Sıradaki boşta köylü |
| Delete | Seçili kendi birimini / binanı sil |
| Esc | Yerleştirmeyi iptal et / seçimi bırak |
| Q E R T Y / F G H J K / Z X C V B | Komut kartı düğmeleri (ızgara sırasıyla) |
| Enter | Sohbet (çok oyunculu) |
| P / F10 | Duraklat (tek oyunculu) |
| F5 | Hızlı kayıt (tek oyunculu) |

Bina yerleştirirken: sol tık yerleştirir, Shift basılıyken yerleştirmeye devam eder, duvarı sürükleyerek hat halinde çekebilirsin, sağ tık / Esc iptal.

## Özellikler

- 5 çağ, 36 birim (gemiler ve titanlar dahil), 25 yapı, teknolojiler, pazar ticareti, görevler
- Çağlar Türk destanlarından: Yaratılış, Bozkurt, Ergenekon, Oğuz Kağan ve Titanlar Çağı; barut ve ateşli silah yok (okçular, mancınıklar, kürekli gemiler)
- Türk tarihi ve mitolojisinden birlikler: Mızrakçı, Alp, Okçu, Akıncı, Baltacı, Zırhlı Atlı, Yeniçeri, Bozkurt Okçusu, Keskin Nişancı, Şifacı, Bozkurt, Atlı Okçu, Arrade, Ejder Mancınığı, Kalyon, Ejder Gemisi
- Üç titan (Titan Kapısı binası): Tepegöz (yakın dövüş), Tuğrul (çift başlı kartal, uzak dövüş), Evren (en güçlü, en pahalı). Bor ister, 15-40 nüfus tutar, aynı anda toplam en çok 3 titan
- Bor madeni: titanların yakıtı, haritada az ve tükenir ("Dünya rezervlerinin %73’ü bizde"); pazarda pahalıya alınıp satılır
- Titansavar: titanlara atış başına 250 hasar, diğer birliklere neredeyse hiç
- Yapay zekâ hepsini kullanır: bor toplar, titan basar, düşmanda titan görünce Titansavar diker
- 1-3 yapay zekâ rakip, üç zorluk, üç harita boyu, kum havuzu modu
- Harita türleri: Nehir Vadisi, Kıta, Yaylalar, Ovalar, İç Deniz, Adalar veya Rastgele (tohumdan seçilir)
- Çok oyunculu: oda kodlu lobi, en fazla 8 oyuncu (insan veya yapay zekâ), takımlar, sohbet, deterministik lockstep; kayıtlı çok oyunculu maça devam etme
- Savaş sisi, tarla döngüsü, kayıt / yükleme (tarayıcıda IndexedDB), 90 saniyede bir otomatik kayıt
- Ana menünün arkasında kendi kendine oynayan demo sahne

## Dürüst notlar

- Modüller paralel yazıldı; bu sürümde uçtan uca oyun testi yapılmadı, hata çıkabilir.
- Harita editörü ve senaryo/kampanya yok.
- Duvarı sürüklerken önizleme yalnızca uç karoyu gösterir.
- Kayıtlar tarayıcıya özeldir; tarayıcı verisi silinirse kayıtlar da gider.

## Geliştirmeye katıl

Ötüken açık kaynak; herkes geliştirebilir. Nasıl çalıştırılır, testler, PR kuralları: [CONTRIBUTING.md](CONTRIBUTING.md).

- Yerelde (`localhost`) yeni oyun ekranında **Geliştirici modu** çıkar: tüm harita açık, sınırsız kaynak, çağ değiştirme.
- Çok oyunculu ve hesap özellikleri için kendi Firebase projeni bağlayabilirsin (CONTRIBUTING.md).

## Lisans

- **Kod:** [GNU AGPL v3](LICENSE) (veya sonraki sürüm). Kullan, değiştir, paylaş; ama değiştirdiğin kodu, sunucuda çalıştırıp başkalarına açsan bile, aynı lisansla açık paylaşmak zorundasın.
- **3D modeller:** CC BY-NC-SA 4.0 (ticari kullanım yok). **İkonlar:** CC BY 3.0. **Sesler:** dosya dosya, bazıları açık değil. Ayrıntı: [assets/LICENSE.md](assets/LICENSE.md).
- **Ad ve logo** hiçbir lisansa dahil değil; fork'lar başka bir ad kullanmalı.
- **Kaynak:** Ötüken, açık kaynak bir oyunun Aralık 2026'dan beri değiştirilen sürümüdür. Kaynak ve lisans bildirimi: [assets/LICENSE.md](assets/LICENSE.md).
