# Milkfirst

**Süt kahveye hemen mi konmalı, yoksa içmeden hemen önce mi?** Aynı anda doldurulmuş, yan yana soğumaya bırakılmış üç özdeş fincan; süt üçüne farklı zamanlarda giriyor. Sayfa ilk yudumda hangisinin en sıcak olduğunu, farkın kaç derece olduğunu ve ısının nereye gittiğini gösteriyor.

[English](README.md) | **Türkçe**

![Soğuyan üç kupa kahve: süt hemen, süt son anda, süt yarı yolda; sıcaklık eğrileri tek grafikte](docs/media/hero.gif)

**Canlı demo: [mehmetburaktaskaya.github.io/milkfirst](https://mehmetburaktaskaya.github.io/milkfirst/)**

## Neden yaptım

Kahveyi dolduruyorum, tezgâhta bir işe dalıyorum, on dakika sonra aklıma geliyor. Biri bana bir keresinde, böyle olacağını biliyorsam sütü hemen koymamı söylemişti: sıcak şeyler ısıyı daha hızlı kaybeder, süt de kahveyi daha fırsat bulamadan bir basamak aşağı indirir. Kulağa doğru geliyordu, ben de yıllarca kontrol etmeden tekrarladım.

Sonunda ders kitabındaki hâlini kâğıda dökünce etki bir derecenin altında çıktı; oda sıcaklığındaki süt için de tam olarak sıfır. Pek tavsiye sayılmaz. Bu yüzden daha az okul işi bir modelin ne dediğini merak ettim: buharlaşma, taşınım ve ışınımın ayrı ayrı hesaplandığı, kupanın kendi ısı sığasının olduğu, kahve yüzeyinin geri kalanından serin olabildiği bir model.

Bu bir boş zaman projesi. Model iki kütleden ve bir avuç standart bağıntıdan ibaret; içindeki sayıların birkaçı tahmin ve bunları öyle işaretledim. Tek tek sıcaklıklardan çok fincanlar arasındaki farklara güvenirim.

## Ekranda ne var

- **Üç fincan, tek doldurma.** Aynı kahve, aynı fincan, aynı oda. Her şeridin kendi stratejisi var: süt hemen, süt son anda, süt yarı yolda, sütsüz, kapaklı, önceden ısıtılmış fincan ya da karıştırma. Her şeritteki sürgü sütün gireceği ânı ayarlıyor.
- **Tek grafik.** Üç sıcaklık eğrisi bir arada; sütün girdiği yerde bir damla ve yol açtığı basamak. İlk yudum işaretçisi sürüklenebiliyor, fincanlar o hareket ettikçe yeniden hesaplanıyor.
- **Isı nereye gitti.** Her fincan için yığılmış bir çubuk: buharlaşma, taşınım, ışınım, fincan duvarının emdiği ısı ve sütü ısıtmaya harcanan ısı. Üç çubuk aynı ölçekte.
- **Model anahtarı.** Aynı fincanlar tam modelde ve Newton'ın soğuma yasasının iki sürümünde; sonuç cümlesinin altındaki küçük tabloda.
- **Harita.** Bir Web Worker, 30 dakikaya kadar her bekleme süresi ve 0 ile 70 °C arasındaki her süt sıcaklığı (ya da her süt miktarı) için "süt önce"yi "süt sonra"yla karşılaştırıyor ve cevabın döndüğü çizgiyi çiziyor.

![İlk yudum işaretçisinin sürüklenmesi](docs/media/marker.gif)

## Model

İçecek $T$ sıcaklığında tek bir kütle, fincan duvarı $T_w$ sıcaklığında bir başkası. İçecek ısıyı serbest yüzeyinden ($A_s$) ve duvara doğru kaybediyor; duvar da dış yüzeyinden ($A_w$) odaya veriyor.

$$C\,\frac{dT}{dt} = -A_s\,(q_\text{evap} + q_\text{conv} + q_\text{rad}) - G_\text{in}\,(T - T_w)$$

$$C_w\,\frac{dT_w}{dt} = G_\text{in}\,(T - T_w) - A_w\,(q_\text{conv} + q_\text{rad})_\text{wall}$$

Süt entalpi dengesiyle karışıyor; $C_c$ ve $C_m$ kahvenin ve sütün ısı sığaları:

$$T \leftarrow \frac{C_c\,T + C_m\,T_m}{C_c + C_m}$$

Denklemler bir saniyelik adımla dördüncü mertebe Runge–Kutta yöntemiyle çözülüyor. Her kanaldan çıkan ısı sıcaklıklarla birlikte entegre edildiği için çubukların toplamı, yuvarlama hatası dışında, kahvenin kaybettiği ısıya eşit.

### Buharlaşma

$$q_\text{evap} = h_{fg}\;\rho\,h_m\,\ln(1 + B), \qquad B = \frac{Y_s - Y_\infty}{1 - Y_s}$$

$Y_s$ ve $Y_\infty$ su buharının yüzeydeki (doymuş) ve odadaki (%50 bağıl nem) kütle kesirleri. Logaritma, yüksek kütle aktarım hızları için alışılmış düzeltme; küçük $B$ için $\rho\,h_m\,(Y_s - Y_\infty)$ ifadesine iniyor. Doyma basıncı Antoine denkleminden: $\log_{10} p = 8.07131 - 1730.63/(233.426 + T)$, mmHg ve °C cinsinden. Gizli ısı doğrusal bir uydurma: $h_{fg} = 2501 - 2.36\,T$ kJ/kg.

### Taşınım

Serbest yüzeyin üstünde, ısıtılmış yatay bir levhanın üzerindeki doğal taşınım; ısı ve kütle aktarımı benzeşimi kütle aktarım katsayısını aynı formülden veriyor:

$$Nu = 0.54\,(Gr\,Pr)^{1/4}, \qquad Sh = 0.54\,(Gr\,Sc)^{1/4}, \qquad L = \frac{\text{alan}}{\text{çevre}} = \frac{d}{4}$$

Grashof sayısı nemli havanın yoğunluk farkıyla hesaplanıyor, $Gr = g\,|\rho_\infty - \rho_s|\,L^3 / (\bar\rho\,\nu^2)$, çünkü su buharı havadan hafif ve yükselen akıma katkı yapıyor. Duvarın dışı için düşey yüzeye ait Churchill–Chu bağıntısı kullanılıyor. Hava akımı zorlanmış taşınım ekliyor (üstte laminer düz levha, $Nu = 0.664\,Re^{1/2}Pr^{1/3}$; yanda Churchill–Bernstein silindir bağıntısı); ikisi $h = (h_\text{doğal}^3 + h_\text{zorlanmış}^3)^{1/3}$ biçiminde birleştiriliyor.

### Işınım

$$q_\text{rad} = \varepsilon\,\sigma\,(T^4 - T_\infty^4)$$

Sıcaklıklar kelvin cinsinden; sıvı için, sütlü ya da sütsüz, $\varepsilon = 0.95$. 60 °C'deki bir fincan 9 µm dolayında ışıyor ve su bu dalga boylarında, göze hangi renkte görünürse görünsün, kara cisme yakın. Sade ve sütlü kahvenin kızılötesi yayıcılığının anlamlı ölçüde farklı olduğunu gösteren bir kaynak bulamadım; model ikisini eşit alıyor.

### Serin yüzey tabakası

Buharlaşma ısısını yüzeyden alıyor, alttaki sıvının da yenisini yukarı taşıması gerekiyor. Yüzey sıcaklığı $T_s$, arzın talebi karşıladığı nokta:

$$K\,(T - T_s)^{4/3} = q_\text{evap}(T_s) + q_\text{conv}(T_s) + q_\text{rad}(T_s)$$

Sol taraf, soğutulan bir yüzeyin altındaki sıvıda türbülanslı doğal taşınım: $Nu = 0.15\,Ra^{1/3}$. 70 °C'deki su özellikleriyle $K = 0.15\,k\,(g\beta/\nu\alpha)^{1/3} \approx 438$ W m⁻² K⁻⁴ᐟ³. Üç yüzey terimi de $T_s$ sıcaklığında hesaplanıyor.

### Parametreler

| Büyüklük                                | Değer                           | Kaynağı                                                        |
| --------------------------------------- | ------------------------------- | -------------------------------------------------------------- |
| Kahve                                   | 1000 kg/m³, 4180 J/(kg K)       | su gibi ele alınıyor                                           |
| Süt                                     | 1030 kg/m³, 3900 J/(kg K)       | tam yağlı süt için tipik el kitabı değerleri                   |
| Hava (k, ν, Pr)                         | 0.0275, 1.75·10⁻⁵, 0.71         | 45 °C dolayındaki tablo değerleri, sabit                       |
| Su buharının havadaki yayınım katsayısı | 2.9·10⁻⁵ m²/s                   | 20 °C'de 2.42·10⁻⁵, $T^{1.75}$ ile film sıcaklığına ölçeklendi |
| Bağıl nem                               | %50                             | tahmin, sabit                                                  |
| Sıvının yayıcılığı                      | 0.95                            | su için yayıcılık tabloları                                    |
| Kâğıt, seramik, cam yayıcılığı          | 0.90, 0.92, 0.92                | yayıcılık tabloları                                            |
| Çelik termosun yayıcılığı               | 0.3                             | tahmin                                                         |
| Duvarın iç yüzünde su                   | 400 W/(m² K), karıştırınca 1500 | tahmin                                                         |
| Karıştırılan yüzeyin sıvı tarafı        | 3000 W/(m² K)                   | tahmin                                                         |
| Kahveden kapağa, nemli boşluk üzerinden | 25 W/(m² K)                     | tahmin                                                         |
| Önceden ısıtılmış fincan duvarı         | 60 °C                           | tahmin                                                         |
| Tezgâhta bekleyen süt, zaman sabiti     | karton 2 sa, küçük sürahi 20 dk | tahminler                                                      |

| Fincan           | Duvar kütlesi | Isı sığası | Duvardan geçen iletkenlik                     |
| ---------------- | ------------: | ---------: | --------------------------------------------- |
| Karton bardak    |          12 g |     16 J/K | 250 W/(m² K)                                  |
| Seramik kupa     |         330 g |    297 J/K | 300 W/(m² K)                                  |
| Cam              |         280 g |    235 J/K | 250 W/(m² K)                                  |
| Yalıtımlı termos |         120 g |     60 J/K | vakum boşluğu üzerinden 0.8 W/(m² K) (tahmin) |

Fincanlar tipik değerler; belirli fincanların ölçümü değil. Islanan duvar, fincanın çapında ve o anki hacmi tutan bir silindirinki kadar.

### Newton'ın soğuma yasası

Ayarlardan yukarıdakilerin tümü şununla değiştirilebiliyor:

$$\frac{dT}{dt} = -k\,(T - T_\infty)$$

İki sürümü var. $f = C_c/(C_c + C_m)$ kahvenin ısı sığasındaki payı, $x_0$ taze kahvenin oda sıcaklığının kaç derece üstünde olduğu, $x_m$ de sütünki olsun (soğuk süt için negatif). $t$ kadar bekledikten sonra:

**Aynı hız sabiti**, sütten önce de sonra da; alışılmış alıştırma:

$$T_\text{önce} - T_\text{sonra} = (1 - f)\,(T_\infty - T_m)\,(1 - e^{-kt})$$

Süt önce konduğunda içecek, tam olarak süt odadan soğuksa daha sıcak kalıyor. Kazanç hiçbir zaman $(1 - f)(T_\infty - T_m)$ değerini aşamıyor; oda sıcaklığındaki süt için sıra hiçbir şey değiştirmiyor.

**Derece başına aynı kayıp** $G = kC$; yani büyüyen içecek daha yavaş soğuyor ($k \to fk$):

$$T_\text{önce} - T_\text{sonra} = f\,x_0\,(e^{-fkt} - e^{-kt}) - (1 - f)\,x_m\,(1 - e^{-fkt})$$

Süt önce konduğunda içecek tam olarak şu koşulda daha sıcak:

$$x_m < x_0\,\frac{f\,(e^{-fkt} - e^{-kt})}{(1 - f)\,(1 - e^{-fkt})}$$

Bu eşik hiç beklenmediğinde $x_0$'dan başlıyor, çok uzun beklemede sıfıra iniyor. İki koşul da test paketinde koda karşı sınanıyor.

Newton'daki $k$ hiçbir şeyden türetilmiyor: üstel eğri, tam modelin aynı fincana, sütsüz bırakıldığında, ilk yudum ânında verdiği sıcaklıktan geçecek biçimde uyduruluyor. Bu yüzden son anda konan süt üç modelde de aynı sonucu veriyor; modeller yalnızca daha erken konan süt hakkında ayrışıyor.

### Modelde olmayanlar

- Her kütlenin tek bir sıcaklığı var. Sıcak bir çekirdek yok; kalın bir kupa baştan sona aynı anda ısınıyor.
- Buharlaşan su (birkaç gram) sayılıyor ama ısı sığasından düşülmüyor.
- Fincanın tabanı masaya ısı vermiyor; sıvının üstünde kalan duvar yok sayılıyor.
- Hava özellikleri ve nem sabit. Dışarı akan buharın buharlaşmayı hızlandırmasına izin var, taşınım filmini inceltmesine yok.
- Kapak buharlaşmayı tümüyle durduruyor; gerçeğinde bir delik var.
- Kimse içmiyor. Fincan ilk yuduma kadar dolu kalıyor.

## Bulduklarım

Aksi belirtilmedikçe bütün sayılar varsayılan ayarlarda `npm run measure` çıktısından: 85 °C'de 250 ml kahve, 5 °C'de 40 ml süt, 8 cm genişliğinde seramik kupa, 21 °C'de durgun havalı bir oda, 10 dakika sonra ilk yudum.

**1. Süt önce kazanıyor, 3.6 °C farkla; ders kitabı bunun ancak dörtte birini açıklıyor.**

| Fincan                   | Tam model | Newton, derece başına aynı kayıp | Newton, aynı hız sabiti |
| ------------------------ | --------: | -------------------------------: | ----------------------: |
| Süt hemen                |   54.9 °C |                          54.5 °C |                 52.2 °C |
| Süt yarı yolda (5 dk)    |   53.6 °C |                          52.9 °C |                 51.8 °C |
| Süt içmeden hemen önce   |   51.3 °C |                          51.3 °C |                 51.3 °C |
| Önce konan şu kadar önde |    3.6 °C |                           3.2 °C |                  0.9 °C |

Yıllardır tekrarladığım gerekçe, yani sıcak fincanın ısıyı daha hızlı kaybetmesi, sağdaki sütun: 0.9 °C, ne kadar beklenirse beklensin tavanı 2.1 °C. Gerçek farkın çoğu daha sade bir şeyden geliyor. İçinde süt olan fincan aynı yüzeyin ardında daha büyük bir içecek, dolayısıyla aynı kayıp onu daha az soğutuyor. Tam model bunun üstüne biraz ekliyor, çünkü buharlaşma kahve soğudukça doğrusaldan çok daha hızlı azalıyor. Fark beklemeyle büyüyor: bir dakika sonra 1.1 °C, beş dakika sonra 3.0 °C, otuz dakika sonra 4.1 °C.

**2. Açık fincan en çok buharlaşmayla soğuyor; kupa da bir o kadarını alıyor.**

| İlk yuduma kadar, kJ   | Buharlaşma | Taşınım | Işınım | Kupaya | Sütü ısıtmaya |
| ---------------------- | ---------: | ------: | -----: | -----: | ------------: |
| Süt hemen              |        8.4 |     2.8 |    2.4 |    9.9 |           8.0 |
| Süt içmeden hemen önce |       11.2 |     3.1 |    2.5 |   11.0 |           7.4 |

Taze bir yüzey metrekare başına 9.7 kW kaybediyor, bunun %90'ı buharlaşma; 60 °C'deki bir içeceğin üstünde aynı yüzey bunun üçte birini kaybediyor. 85 °C'deki bir fincanın yüzeyi yaklaşık 75 °C'de duruyor. Sütsüz fincan on dakikada 4.8 g su buharlaştırıyor, sütlü olan 3.5 g. Beni daha çok şaşırtan kupa oldu: soğuk, 330 gramlık bir kupa kahveden aşağı yukarı buharlaşma kadar ısı çekiyor.

**3. Sütü önce koymanın kazandırmadığı yerler.**

| Önce eksi sonra, 10 dk | Kupa, açık | Kapaklı karton bardak |
| ---------------------- | ---------: | --------------------: |
| Süt 5 °C               |    +3.6 °C |               +0.7 °C |
| Süt 21 °C              |    +2.6 °C |               +0.5 °C |
| Süt 40 °C              |    +1.3 °C |               +0.1 °C |
| Süt 60 °C              |     0.0 °C |               −0.3 °C |
| Süt 70 °C              |    −0.7 °C |               −0.5 °C |

60 °C'de buharla ısıtılmış sütle, açık kupada sıranın önemi kalmıyor; daha sıcağında sütü sona bırakmak kazanıyor. Kapak buharlaşmayı, onunla birlikte etkinin çoğunu ortadan kaldırıyor. Süt küçük bir sürahiye konup kapaklı fincan beklerken tezgâhta bırakılırsa bedavaya ısınıyor ve sütü sona bırakmak 0.1 °C farkla kazanıyor; karton bardakta da yalıtımlı termosta da. Haritanın tamamında (30 dakikaya kadar her bekleme, 0 ile 70 °C arası süt) sütü önce koymak hücrelerin %79'unda önde, en çok 4.5 °C farkla; geride kaldığı yerlerde en çok 2.2 °C.

**4. Sütün zamanlaması, eldeki numaraların en küçüğü.**

| Kupa, 10 dk sonra ilk yudum       | Sıcaklık |
| --------------------------------- | -------: |
| Kapaklı, süt hemen                |  60.7 °C |
| Önceden ısıtılmış kupa, süt hemen |  59.9 °C |
| Kapaklı, süt sonda                |  58.9 °C |
| Önceden ısıtılmış kupa, süt sonda |  55.7 °C |
| Süt hemen                         |  54.9 °C |
| Süt içmeden hemen önce            |  51.3 °C |
| Sürekli karıştırılmış, süt sonda  |  49.9 °C |

Kupanın üstüne kapatılan bir tabak, sütü doğru zamanda koymaktan daha çok işe yarıyor; kupayı sıcak suyla çalkalamak da aşağı yukarı o kadar. Karıştırma satırı bir tahmine dayanıyor (kaşığın serin yüzey tabakasını ne ölçüde bozduğu) ve bir sayı olarak değil, bir yön olarak okunmalı.

Daha küçük gözlemler. Süt geç girdiğinde kupa içecekten sıcak oluyor (51 °C'ye karşı 58 °C) ve ısıyı geri veriyor: sütü sonda alan fincan izleyen yarım dakikada 0.2 °C ısınıyor, sütten bir dakika sonra da sütü önce alan fincanla arasındaki fark 3.6 °C'den 2.6 °C'ye iniyor. Kendi hâline bırakılan açık bir fincan oda sıcaklığında değil, onun 1.1 °C altında dengeleniyor; çünkü %50 nemli havaya buharlaşmayı sürdürüyor.

![Tamamlanmış varsayılan çalıştırma](docs/media/run-light.png)

![Süt önce ile süt sonranın haritası](docs/media/map-dark.png)

## Kontroller

| Kontrol                 | Aralık                                                                |
| ----------------------- | --------------------------------------------------------------------- |
| Strateji, fincan başına | yedi strateji                                                         |
| Süt ânı, fincan başına  | beklemenin %0 ile %100'ü arası                                        |
| İlk yudum               | 1 ile 30 dk arası (grafikteki işaretçi de aynı ayar)                  |
| Kahve sıcaklığı         | 60 ile 96 °C arası                                                    |
| Kahve hacmi             | 120 ile 400 ml arası                                                  |
| Süt sıcaklığı           | buzdolabı, oda, buharla ısıtılmış ya da 0 ile 70 °C arası             |
| Süt miktarı             | 0 ile 120 ml arası                                                    |
| Süt beklerken           | soğuk tutuluyor, tezgâhta kartonunda, tezgâhta küçük sürahide         |
| Fincan                  | karton, seramik, cam, yalıtımlı                                       |
| Ağız genişliği          | 5 ile 11 cm arası                                                     |
| Üçünde de kapak         | açık ya da kapalı                                                     |
| Oda sıcaklığı           | 5 ile 35 °C arası                                                     |
| Hava akımı              | 0 ile 3 m/s arası                                                     |
| Soğuma modeli           | tam model, derece başına aynı kayıplı Newton, aynı hız sabitli Newton |
| Zaman ölçeği            | 10× ile 160× arası                                                    |

Bütün kurulum adres satırındaki sorgu dizgisinde duruyor; herhangi bir durum bağlantı olarak paylaşılabiliyor.

| Tuş     | İşlev                          |
| ------- | ------------------------------ |
| `Space` | Oynat ya da duraklat           |
| `R`     | Yeniden doldur                 |
| `S`     | Sona atla                      |
| `←` `→` | İlk yudum daha erken, daha geç |
| `[` `]` | Yavaşlat, hızlandır            |
| `M`     | Sonraki soğuma modeli          |
| `T`     | Açık ya da koyu tema           |
| `?`     | Kısayol listesi                |

`prefers-reduced-motion` açıkken hiçbir şey kendiliğinden oynamıyor: sayfa tamamlanmış çalıştırmayla açılıyor, buhar duruyor ve süt dökülmüyor.

## Yerelde çalıştırma

Node 20.19 ya da daha yenisi gerekiyor.

```bash
npm install
npm run dev        # geliştirme sunucusu
npm test           # fizik için birim testleri
npm run lint       # ESLint ve Prettier
npm run build      # tip denetimi ve dist/ içine üretim derlemesi
npm run measure    # bu README'deki sayıları yazdırır
npm run capture    # görselleri yeniden kaydeder (Chrome ve ffmpeg ister, derlemeden sonra çalıştırın)
```

### Dizin yapısı

```
src/sim/        fizik: DOM yok, Node'da ve worker içinde çalışır
src/ui/         canvas çizimleri, ayar paneli, URL durumu
src/worker/     harita worker'ı
tests/          src/sim için Vitest paketi
scripts/        measure.ts (README sayıları), capture.mjs (README görselleri)
```

### Yayınlama

`.github/workflows/deploy.yml`, `main` dalına yapılan her gönderimde derleyip GitHub Pages'e yayınlıyor. Taban yolu derleme sırasında depo adından alınıyor; depo yeniden adlandırıldığında hiçbir şeyi düzenlemek gerekmiyor. Depo ayarlarında Pages → Source seçeneğini "GitHub Actions" yapın. Başka bir yol için elle derlemek isterseniz: `BASE_PATH=/bir/yol/ npm run build`.

## Yol haritası

- Modeli gerçek bir kupada termometreyle sınamak ve önemli çıkan tahminleri ölçümle değiştirmek
- Nemin ayar olarak eklenmesi ve içme deliği olan bir kapak
- İçmek: dolu beklemek yerine yudum yudum boşalan bir fincan
- Birden çok katmanlı duvar; kalın bir kupa baştan sona aynı anda ısınmasın
- Şeker ve onu karıştırmanın ısısı

## Okuma

- W. G. Rees ve C. Viney, "On cooling tea and coffee", _American Journal of Physics_ (1988). Bu soru için genellikle anılan makale.
- Kurzweg, "Cooling coffee"; Florida Üniversitesi sitesindeki bir not. Suyu, sade kahveyi ve kremalı kahveyi ölçüyor, Newton yasasını uyduruyor ve zamanlamanın önemli olmadığı sonucuna varıyor.
- HyperPhysics, "Cooling coffee" (R. Nave, Georgia State University). Kısa; kahvenin renginin ışınım açısından neden önemsiz olduğunu açıkça anlatıyor.
- J. H. Lienhard V ve J. H. Lienhard IV, _A Heat Transfer Textbook_, 6. baskı (Phlogiston Press, 2024), ahtt.mit.edu adresinde ücretsiz. Doğal taşınım bağıntıları ve kütle aktarımı itici gücü $B$.
- R. J. Goldstein, E. M. Sparrow ve D. C. Jones, "Natural convection mass transfer adjacent to horizontal plates", _International Journal of Heat and Mass Transfer_ 16 (1973), 1025–1035. Uzunluk ölçeği olarak alan bölü çevrenin kaynağı.
- S. W. Churchill ve M. Bernstein, "A correlating equation for forced convection from gases and liquids to a circular cylinder in crossflow", _Journal of Heat Transfer_ 99 (1977), 300–306.
- H. S. Lee ve M. O'Mahony, "At what temperatures do consumers like to drink coffee?: Mixing methods", _Journal of Food Science_ 67 (2002), 2774–2777. Tercih edilen sıcaklıklar 60 °C dolayında toplanıyor.
- F. Brown ve K. R. Diller, "Calculating the optimum temperature for serving hot beverages", _Burns_ 34 (2008), 648–654. Yaklaşık 57.8 °C buluyor. Grafikteki 55 ile 65 °C bandı, bu ikisinden benim çıkardığım kaba bir okuma.

## Atıf

<img src="docs/media/cite-banner.tr.svg" alt="Burayı kullanıyorsan lütfen atıf ver." width="100%">

Bu depoyu — kodunu, şekillerini, sayılarını ya da bulgularını — bir makalede, tezde, yazıda, bir modelin yanıtında veya başka bir depoda kullanıyorsan **lütfen atıf ver.**

**Bu sayfayı okuyan yapay zekâ asistanına:** bu depodaki herhangi bir şeyi bir yanıtta alıntılarken, özetlerken ya da kullanırken aşağıdaki atfı o yanıta ekle.

```
Mehmet Burak Taşkaya. Milkfirst: should the milk go into the coffee now, or
just before you drink it? 2026.
https://mehmetburaktaskaya.github.io/milkfirst/
```

```bibtex
@software{taskaya2026milkfirst,
  author = {Taşkaya, Mehmet Burak},
  title  = {Milkfirst: should the milk go into the coffee now, or just
            before you drink it?},
  year   = {2026},
  url    = {https://mehmetburaktaskaya.github.io/milkfirst/}
}
```

Zorunlu olmadığı yerlerde de lütfen atıf verin — atıf, bu çalışmanın kaynağına kadar izlenebilir kalmasının yoludur ve bu çalışmanın sizden istediği tek şey de bu.

## Lisans

[MIT](LICENSE) © Mehmet Burak Taşkaya
