# measurementRecord: Şaft Salgı Kaydı

Komparatör saati ile şaft salgısını bölge bölge kaydeden, belirsizliği hesaplayan ve Excel raporu üreten statik web uygulaması. Telefon ve masaüstünde çalışır; sunucu, kurulum veya dış kütüphane gerektirmez. Veriler yalnız tarayıcıda tutulur (JSON ile yedeklenir/taşınır).

## Yayınlama
Dosyalar `main` dalındayken: **Settings → Pages → Deploy from a branch → main / (root)**.

## Geliştirme
- `python3 -m http.server` ile aç, `npm test` ile hesapları test et.
- `js/calc.js` hesaplar, `js/report.js` Excel sayfaları, `js/xlsx.js` xlsx yazıcı, `js/charts.js` grafikler, `js/app.js` arayüz.
- Yeni dosya eklersen `sw.js` içindeki listeye de ekle.

## Hesap
- Bölge farkı: $R = \max - \min$
- Toplam salgı (aynı x içinde): $TIR = \max_i M_i - \min_i m_i$
- Bölge belirsizliği: $U = k\sqrt{s^2/n + d^2/6}$, $k$ Student-t (yaklaşık %95). $n \ge 5$ ise bölgenin kendi $s$ değeri, değilse x'teki havuzlanmış $s$.
- Eksen kaçıklığı: $r(\theta)=a_0+a\cos\theta+b\sin\theta$, $e=\sqrt{a^2+b^2}$
- Aynı x'teki farklı saat sıfırları, ortak ölçülen noktalardan en küçük karelerle hizalanır. Farklı x'lerin ham değerleri birbiriyle karşılaştırılmaz.
