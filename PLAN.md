# Colonist - Basit Catan (MVP) Planı

## Kapsam
Tek oda, 4 oyuncu, tarayıcıda 2 sekme ile test edilebilir. Oda kodu/lobi yok.
Hedef: kurulumdan 10 VP'ye kadar oynanabilen tek oyun.

## MVP kuralları (faz 1)
- 19 hex sabit dizilim (3-4-5-4-3), sabit sayı taşları, çöl 1.
- 4 oyuncu; kurulumda sırayla 2 yerleşim + 2 yol (her yerleşimde komşu hex kaynağı dağıtılır).
- Sıra: zar at -> kaynak al -> inşa et / banka takası -> bitir.
- 7: kaynak at (7+ kaynağı olan, yarısı yuvarlanır) + haydut taşı + komşudan 1 kaynak çal.
- İnşaat: yol 1Tahta+1Tuğla, yerleşim 1Tahta+1Tuğla+1Koyun+1Buğday, şehir 2Buğday+3Cevher (banka 4:1).
- Yerleşim 1 VP, şehir 2 VP, ilk 10 VP kazanır.
- YOK (faz 2): en büyük ordu, oda sistemi.

## Teknoloji / yapı
npm workspaces (tek `npm install`, tek `npm run dev`):
```
colonist/
  package.json          # workspaces + dev script
  shared/               # tipler, sabitler, tahta geometrisi (saf TS)
  server/               # Express yok; sadece Socket.IO + Node http, tsx ile çalışır
    src/game.ts         # saf motor: state + aksiyonlar (socket'ten bağımsız)
    src/index.ts        # socket olayları -> game.ts
    test/game.test.ts   # node:test, motorun kritik kuralları
  client/               # Vite + React + TS
    src/App.tsx, src/components/{Board,Lobby,MapBuilder,Sidebar}.tsx, src/style.css
```
Sunucu yetkilidir: her aksiyon doğrulanır, istemci sadece gösterir.

## Sunucu state (özet, gerçeği shared/src/types.ts)
```ts
type Game = { phase: 'lobby'|'setup'|'play'|'over'; players: Player[4]; turnOrder: string[];
  turn: number; setupOrder: string[]; setupStep: number; setupAwaiting: 'settlement'|'road';
  hexes: Hex[]; dice: [number,number]|null; mustMoveRobber: boolean; discards: {pid,count}[]; robber: string;
  vertices: Record<id,{owner,city}>; edges: Record<id,pid>; log: string[]; winner?: string }
```
Tüm state yayınlanır (gizli bilgi yok). Kaynak kartları sunucuda tutulur.

## Socket protokolü
istemci -> sunucu: `join(name)`, `start`, `placeSettlement(id)`, `placeRoad(id)`,
`build({kind,id})`, `roll`, `resolveRobber({hexId,victimId?})`, `discard(res)`,
`trade({from,to})`, `endTurn`
sunucu -> istemci: `state` (her değişimde tam state), `error` (metin)

## Tahta geometrisi (en riskli kısım)
Axial koordinat + pointy-top. 19 hex sabit listede; köşe/kenar hex köşelerinden
yuvarlatılmış koordinat anahtarıyla türetilip tekilleştirilir -> 54 köşe / 72 kenar.
Birim testi: köşe=54, kenar=72, her kenar 2 köşeye bağlı, her köşe 3 hex'e komşu.

## Yapım sırası
1. İskelet: workspaces, Vite, Socket.IO "merhaba" bağlantısı, tek `npm run dev`.
2. `shared/board.ts` + test (54/72 doğru mu).
3. `server/src/game.ts`: kurulum, zar, kaynak, inşaat kuralları, 7, VP, bitiş + test.
4. Socket katmanı: join/start/aksiyonlar/state yayını.
5. Client: tahta SVG (hex+köşe+kenar tıklama), oyuncu paneli, zar/sıra kontrolü.
6. Kurulum ve oyun akışını uçtan uca oyna, kenar durumları düzelt.

## Bilinçli kısayollar
- Tam state yayını (diff yok), tek oda (oda kodu yok).
- Varsayılan tahta sabit; lobide serbest harita yapıcı (hex ekle/boya/sil) var.
- Stil: düz CSS, harici UI kütüphanesi yok, resim yok.
- Test: tek dosya, motorun çekirdek kuralları.

## Kabul kriteri
2 sekmede 2 oyuncu: kurulumu tamamla, zar at, kaynak al, yol/yerleşim/şehir kur,
7'de haydut oynat, 10 VP'ye ulaşan kazansın.

## Faz 1.5 - Görsel/UX iyileştirmeleri (colonist.io analizinden)
Amaç: ekran görüntüsündeki güçlü fikirlerin en ucuz sürümü. Sıra: görünür + küçük önce.
1. **Sayı taşlarına olasılık noktaları** + 6/8 kırmızı. Sadece client/Board.tsx.
   (Şu an nokta yok; 2/12 -> 1, 3/11 -> 2, 4/10 -> 3, 5/9 -> 4, 6/8 -> 5 nokta.)
   Kabul: 2/12 -> 1 nokta, 3/11 -> 2, 4/10 -> 3, 5/9 -> 4, 6/8 -> 5; 6 ve 8 kırmızı.
2. **Kalan parça sayaçları** (15 yol / 5 yerleşim / 4 şehir) Sidebar oyuncu kartında;
   state'ten sayılır. Kabul: her inşada sayaç düşer.
3. **Banka kalan kaynak satırı.** Game'e `bank: Record<Res,number>` (her kaynaktan 19),
   üretimde banka 0 ise kart verilmez, takasta banka +4, steal'de değişmez; state'e eklenir;
   Sidebar'da banka satırı. Test: banka bitince üretim vermez. (shared/types.ts + game.ts + test + Sidebar)
4. **Tur sayacı** (yalnız istemci, sunucu otoritesi yok): tur değişiminde 00:00'dan başlar.
   Kabul: tur değişince sıfırlanır; süre dolunca bir şey olmaz (gerçek zamanlayıcı faz 2).
5. **Günlük renklendirme.** `Game.log: {text, pid?}[]`; log çağrıları pid geçer;
   Sidebar satır başında oyuncu renginde nokta. Kabul: "Ali yerleşim kurdu" Ali'nin rengiyle.
6. **Tahta pan/zoom.** Sürükleyerek kaydırma, tekerlekle imlece zoom, sağ üstte + / − / ⟲.
   Kabul: tahta sürüklenir ve yakınlaşır; tıklayarak inşa etmek bozulmaz (sürükleme eşiği 4px).
7. **Yerleşim/yol/şehir yer indikatörü.** Kurulumda ve inşa modu seçilince sunucunun kabul
   edeceği köşeler/kenarlar mavi nabızla işaretlenir; kaynak/parça yetersizse gösterilmez.
   Kural tek yerde: `shared/src/placement.ts`; test yalnız geçerli yerleri döndürdüğünü doğrular.
Yapılmayacak: doku/skeuomorfizm, avatar/ikon seti, zar animasyonu.
Her adım sonunda typecheck + testler yeşil kalmalı.

## Faz 2 - Oyuncular arası takas (basit)
- Game'e tek aktif teklif: `offer: { from, give, giveAmt, want, wantAmt, accepts[] } | null`.
- Kurallar: aynı anda tek teklif; veren ve istenen farklı; miktar >= 1; veren kaynağı elinde olmalı;
  kabul eden de istenen kaynağı elinde tutmalı; kabul edenler listelenir, teklif sahibi birini seçince
  kaynaklar yer değiştirir (banka devre dışı); iptal yalnız teklif sahibine açık.
- Socket: createOffer {give,giveAmt,want,wantAmt}, cancelOffer, acceptOffer, pickOffer(takerId).
- UI: Takas sekmesi banka sekmesiyle aynı düzende; miktar kutuları; buton "Teklif".
  Teklif varken sağ panelin yanında (grid 2. kolon) teklif paneli: sahip için kabul edenleri
  seçme + iptal, diğer oyuncular için "Kabul et" butonu.
- Kapsam dışı: karşı teklif, takas geçmişi, zaman aşımı, takas limiti.

## Faz 3 - Serbest harita yapıcı
- Ada geometrisi sabit değil: hex'ler axial (q,r) koordinatlı; ızgara yarıçapı 7 (169 hücre,
  eski 37'lik alanın ~4.5 katı), en az 3 / en fazla 169 hex. Köşe/kenar ağı her zaman haritadan
  türetilir (buildBoard(hexes)). Görünüm, oyunda mevcut haritaya; yapıcıda tüm ızgaraya sığar.
- Game'e hexes: Hex[] eklendi; varsayılan tahta aynı (3-4-5-4-3, 19 hex). Oyun kuralları
  (üretim, haydut, en uzun yol, VP) artık sabit tahta yerine game.hexes üzerinden çalışır.
- Lobi: addPlayer sonrası "🗺️ Harita Düzenle" -> tam ekran MapBuilder. Boş hücreye tıkla = hex ekle,
  mevcut hex'e tıkla = seçili tür/sayı ile boya, 🧹 = sil; 🎲 Rastgele (standart kaynak/sayı
  havuzundan yeni renkler üretir; harita boyutuna göre döngüyle), ↺ Varsayılan, Bitti.
- Sunucu doğrulaması: yalnız lobide ve kayıtlı oyuncu; hücre sınırı/çakışma, geçerli kaynak,
  çöl sayı almaz, diğer hex sayısı 2-12 (7 yok), en az 3 hex olmalı; aksi halde oyun başlamaz.
  Harita tek parça olmak zorunda değil (kopuk adalar serbest). Haydut her zaman bir çölde durur.
- Socket: addHex({q,r,res,num?}), paintHex({hexId,res|num}), removeHex(hexId),
  randomizeMap, resetMap.
- Kapsam dışı: harita kaydetme/yükleme, oda başına ayrı harita (tek oda), hex döndürme,
  sınırsız/örgüsüz harita.

## Faz 4 - Limanlar (otomatik + elle)
- Varsayılan harita ve "Varsayılan"/"Rastgele" üretimi: 9 liman (5 özel 2:1 + 4 genel 3:1),
  kıyı kenarında, köşe paylaşmadan; küçük haritada 9'dan az.
- Harita yapıcıda elle liman: kıyı kenarı başına bir liman, toplam sınır yok; köşe paylaşımı serbest.
- Takas oranı: oyuncunun limanına bağlı kenarın köşesinde binası varsa 2:1/3:1, yoksa 4:1; en iyi oran geçerli.
- Harita yapıcıda liman fırçası: 3:1 veya 2:1 kaynak seç, kıyı kenarına tıkla = liman ekle;
  liman rozetine tıkla = kaldır. Rozet, kenar orta noktasına bir çizgiyle bağlanır.
- "Rastgele" haritayı ve limanları yeniden üretir; "Varsayılan" limanları yeniden üretir.
- Harita değişince yalnız geçersiz limanlar (iç kenar) düşer; köşe paylaşan limanlar korunur.
- Socket: addPort({edgeId,ratio,res?}), removePort(edgeId). Oyun başlarken limanlar doğrulanır ve korunur.

## Faz 6 - Sosyal/UX paketi (m01431)
Sekiz iş ayrı ajanlarla, dosya çakışmasını önlemek için dalgalar halinde yapılır.
1. **Kaynak kartı animasyonu:** zar üretiminde hex'ten oyuncu kartına emoji kart uçar;
   kaynak farkından hesaplanır, prefers-reduced-motion desteklenir. Sadece client.
2. **Kickleme:** lobide ve oyunda, odadaki herhangi bir oyuncu başka oyuncuyu atabilir.
   Atılanın taşları/kaynakları/teklifi silinir; sıra düzeltilir; 2'den az oyuncu kalırsa oyun biter.
   Atılan istemciye kicked olayı ve "odadan atıldın" katmanı; lobide yeniden katılabilir.
3. **Banka iadesi:** tüm harcamalar (yol, yerleşim, şehir, güç kartı) bankaya birebir döner.
4. **Canlı renkler:** CSS paleti daha doygun; kontrast ve yerleşim korunur.
5. **Kurulum kaynağı:** ilk ve ikinci yerleşimde de komşu çöl-dışı hex başına 1 kaynak verilir
   (bankada varsa). Bu, standart Catan'ın yalnız ikinci tur kuralından bilinçli sapmadır.
6. **Ev/şehir hakkı:** yerleşim şehre dönüşünce yerleşim parçası geri gelir; toplam bina hakkı
   artmaz. Mevcut davranış doğru; yalnız cevaplanır.
7. **Menüye çıkınca oda boşalır:** toLobby haritayı korur, oyuncuları temizler; herkes elle
   yeniden katılır.
8. **Ses:** zar sesi yumuşak sinüs; kaynak/güç kartı kazanınca ayrı "kart" çınlaması.
Kabul: typecheck + tüm motor testleri + client build; 2 sekmede temel akış bozulmaz.

## Faz 5 - Güç kartları (basit)
- 25 kartlık deste: 14 şövalye, 2 yol inşası, 2 bol kazanç, 2 tekel, 5 zafer puanı.
  Oyun başında karılır; satın alınan kart oyuncunun eline gelir.
- Maliyet: 1 koyun + 1 buğday + 1 cevher. İnşa paneli 2'li ızgarada "Güç Kartı" butonu;
  buton kaynak/deste yetersizse kapalı. Elde kart sayısı butonda rozet olarak görünür.
- Oynama: şövalye = haydut taşı; yol inşası = 2 ücretsiz yol; bol kazanç = seçilen kaynaktan 2;
  tekel = seçilen kaynağın tümünü diğerlerinden al; zafer puanı = otomatik +1 VP.
  Kaynak seçimi kartın altında açılan 5 kaynak butonuyla yapılır.
- Basitlik: kart satın alındığı tur oynanabilir; aynı tur birden fazla kart oynanabilir;
  deste sırası state'te taşınır (gizli bilgi yok). Kapsam dışı: kart satın alma/oynama tur sınırı,
  en büyük ordu.
- Socket: buyDev, playDev({card,res?}). 31 motor testi (deste dağılımı, satın alma, tekel,
  bol kazanç, yol inşası, şövalye, VP dahil).

## Faz 7 - Animasyon, log ve alt kaynak barı (m01675)
1. **Çalınan kaynak animasyonu:** 7/haydut veya şövalye ile kaynak çalınınca kart, kaybeden
   oyuncunun kartından çalan oyuncunun kartına uçar. Kaynak farkından tespit edilir; gizlilik
   için kart sırtı (🎴) kullanılır. Üretim animasyonu korunur.
2. **Kart animasyonu 3x yavaş:** süre 760 -> 2280 ms, kademe 60 -> 180 ms, üst sınır 3000 ms.
3. **Log ayrımı:** sunucu olayları koyu ayrı arka plan + "server" gönderen etiketi; oyuncu
   mesajları oyuncu rengine hafif boyalı arka plan. Mevcut nokta ve metin korunur.
4. **Sıra yazımı:** sunucu logu ve sıra hataları `Sıra` (noktalı ı) olur.
5. **Liman çubuğu:** liman rozetini kenara bağlayan çizgi ve nokta koyu renk olur.
6. **Alt kaynak barı:** oyuncunun 5 kaynağı sağ panel ile log arasında, ekranın alt ortasında
   kart olarak gösterilir; sağ paneldeki kendi kaynak kopyası kaldırılır. Mobilde bar akışa girer.
7. Kabul: typecheck + motor testleri + client build; mevcut oyun akışı bozulmaz.

## Faz 8 - Oyun ayarları (lobide)
Ana menüye "⚙️ Oyun Ayarları" sekmesi. Ayarlar `Game.settings` içinde; yalnız lobide ve yalnız
kayıtlı oyuncu tarafından `updateSettings` socket olayıyla değiştirilir; sunucu aralıkları kırpar.
`startGame`, `restart` ve `toLobby` ayarları korur.
- **Kazanma puanı** (10): bu VP'ye ulaşan kazanır (`checkWin`).
- **Ceza eşiği** (7): 7 atıldığında elinde bu sayıdan fazla kaynak olan yarısını bankaya atar.
- **En uzun yol puanı** (2): 5+ kenarlık zincirin en uzunu bu puanı alır; 0 = bonus kapalı.
- **En fazla bina bonusu** (kapalı, 2 puan): şehir 1 bina sayılır; en çok binası olan tek oyuncu
  alır, eşitlikte kimse almaz.
- **Şövalye bonusu** (kapalı): haydut taşıma kartını 2 kez oynayan her oyuncu +2 VP alır.
Bonuslar kurulumda sayılmaz; oyun sırasında ve bittiğinde hesaplanır. Puan tek yerde:
`shared/src/score.ts` (`vpOf`); istemci de aynı fonksiyonu kullanır.
Kabul: typecheck + 49 motor testi + client build + tarayıcıda 2 oyunculu akış.
