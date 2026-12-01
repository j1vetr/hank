# HANK Trendyol Kurulumu

## Kapsam

Admin panelinde **Sistem > Trendyol** alanı bulunur. Ürünler, kategori ve özellik
eşleştirmeleri, kanala özel fiyat kuralları, işlem geçmişi ve bağlantı ayarları burada
yönetilir. Trendyol siparişleri HANK siparişi olarak oluşturulmaz. PayTR, BizimHesap,
Meta satışları veya influencer kazançlarına eklenmez. Sipariş akışı sadece ortak
fiziksel stoğu doğru tutmak için arka planda izlenir.

## Bağımsız Linux Sunucusu

Bu proje sahibinin kendi PostgreSQL ve Linux sunucusunda da çalışır. Paketlere
Replit'e özel bir adres eklenmedi. Node.js 20 veya daha yeni bir sürüm kullanın.

1. Değişiklikleri alın ve normal şekilde `npm install` çalıştırın.
2. `npm run build` çalıştırın.
3. Sunucu sürecini mevcut süreç yöneticiniz üzerinden yeniden başlatın.
   Üretim komutu `npm start` olarak kalır.
4. Yeni Trendyol tabloları ve tüm ürün, varyant ve kategori yazmalarını izleyen
   veritabanı tetikleyicileri başlangıçta idempotent olarak hazırlanır. Veritabanı
   kullanıcısının bu nesneleri oluşturma yetkisi bulunmalı.

Veritabanı başka bir servise taşınmaz. Mevcut tablolar silinmez. Ayrı bir Redis veya
kuyruk sunucusu gerekmez. Arka plan işleyicisi web sunucusuyla birlikte çalışır.
PostgreSQL kuyruğu kalıcıdır. Birden fazla süreç varsa ortak veritabanı kilidi aynı
işin eş zamanlı gönderilmesini önler. Süresi dolan işler önce uzaktan doğrulanır.
Sadece tarayıcıyı açık bırakmak yeterli değildir. Sunucu süreci sürekli çalışmalıdır.

## API Bilgileri

Trendyol Satıcı Merkezi içindeki entegrasyon bilgilerini sunucunuzun güvenli ortam
değişkeni yönetimine tanımlayın:

| Değişken | Amaç |
| --- | --- |
| `TRENDYOL_API_KEY` | Trendyol API anahtarı |
| `TRENDYOL_API_SECRET` | Trendyol API parolası |
| `TRENDYOL_WEBHOOK_KEY` | Bildirimler için oluşturacağınız en az 32 karakterli rastgele anahtar |

Bu bilgileri sohbete, Git'e, admin formuna veya ekran görüntüsüne koymayın.
Anahtarlar yalnızca sunucu tarafından kullanılır. Admin sadece tanımlı olup olmadığını görür.
Ortam değişkeni değiştiğinde sunucu sürecini yeniden başlatın.

## İlk Kurulum Sırası

1. Ayarlar'da doğru ortamı ve satıcı numarasını seçin. Gerçek mağaza için Canlı
   ortamı kullanın. Test ortamını ayrı bir test veritabanında kullanın. Bağlı kayıt
   veya aktarım işi oluştuktan sonra aynı veritabanında ortam veya mağaza değişmez.
   Bu kısıt test barkodlarının canlı ürünlerle karışmasını önler.
2. Mağazanızın herkese açık HTTPS alan adını yazın. Göreli görsel yolları bu adrese
   göre çözülür. Başka bir mağazanın veya geliştirme önizlemesinin adresini yazmayın.
3. Ayarları kaydedip **Bağlantıyı Doğrula** işlemini çalıştırın.
4. **Kataloğu Kontrol Et** ile mevcut ilanları okuyun. Bu işlem HANK'a ürün veya
   sipariş aktarmadığı gibi uzaktaki fiyat ve stoğu da değiştirmez.
5. Mevcut ilanları, **Uzak Katalog** bölümünden gerçek barkodlarını seçerek yerel
   bedenlere bağlayın. İsim veya değiştirilebilir stok koduyla otomatik eşleştirme yoktur.
6. HANK markasının gerçek kaydını, KDV ve gönderim adreslerini seçin.
7. Kategorileri Trendyol'un en alt kategorilerine eşleştirin. Zorunlu özellik,
   beden ve renk değerlerini Trendyol listesinden tamamlayın. Bilinmeyen kumaş,
   cinsiyet veya menşei tahmin edilmez.
8. Fiyat kurallarını önizleyip onaylayın. Öncelik ürün, kategori ve genel
   şeklindedir. Aynı kapsamda büyük öncelik değeri kazanır. Eşit öncelik çakışması
   bloke edilir. Kurallar üst üste uygulanmaz.
9. Fiziksel sayımı yapın. Mevcut açık siparişlere ayrılan adetleri satılabilir
   miktardan çıkarın. Eski siparişler başlangıçtan sonra tekrar düşülmez.
   Başka bir entegratör aynı stoğa yazıyorsa önce stok sahipliğini çözün.
10. Stok sahipliğini kaydedin ve **Fiziksel Stok Başlangıcı Yap** işlemini onaylayın.
11. Webhook'u kaydedin. Alıcı yol `/api/marketplace/events` olur ve `x-api-key`
    başlığıyla doğrulanır. Bildirim kalıcı olarak kaydedilmeden başarılı cevap verilmez.
12. Entegrasyonu açın. Stok ve fiyat otomasyonunu birbirinden bağımsız seçebilirsiniz.
13. Önce 1 ile 3 ürün arasında seçim yapın. **Oluştur**, **Fiyatı Güncelle** veya
    **Stoğu Güncelle** işlemini önizleyin ve kapsamı kontrol ederek onaylayın.
14. Toplu işlem kabulü yayına çıkma anlamına gelmez. Ürün satırındaki gerçek onay
    durumunu bekleyin. Mağazada fiyat, stok, görsel ve beden gruplarını kontrol edin.
15. Ayarlar'dan **Deneme Ürünlerini Doğrula** ile gerçek API değerlerini karşılaştırın.
    Bu kontrol geçmeden canlı otomasyon ve toplu aktarım deneme kapsamının dışına çıkmaz.

## Fiyat Kaynağı

Ürün katalog fiyatı kullanılır. Eski varyant fiyatları, sepet indirimi, kupon veya
sporcu kodu ek bir indirim olarak taşınmaz. Aynı ürünün tüm bedenleri aynı kanal
fiyatını kullanır. Hesap sırası yüzde değişimi, sabit TL düzeltmesi ve yuvarlamadır.
Örneğin 1.000 TL üzerine yüzde 25 ve 50 TL eklemek 1.300 TL verir. Bu oran net kâr
marjı değildir. Ürüne özel sabit fiyat da seçilebilir. Liste ve satış fiyatı eşit
gönderilir. Yapay bir üstü çizili fiyat oluşturulmaz.

## Stok ve İade

- Yeni ürün ve varyantlar kendiliğinden oluşturulmaz. Önce önizleme ve onay gerekir.
- Stok kodu sonradan değişince kalıcı barkod ve model değişmez. Bağlı onaylı bedenin
  yeni stok kodu, izin verilen varyant servisiyle aktarılır.
- Web satışlarındaki stok hareketleri atomiktir. Ham içe aktarma ve yönetici
  düzenlemeleri de veritabanı izleyicisi tarafından yakalanır.
- Tekrarlı bildirim, paket bölünmesi ve sırasız olaylar için siparişin kalıcı
  birim kimliği kullanılır. Bu kimlik yoksa miktar tahmin edilmez. Olay incelemeye
  alınır ve stok artışları bloke edilir.
- İptal yalnızca bu entegrasyonun gerçekten ayırdığı miktarı bırakır. Sevk edilmiş
  veya iade edilmiş ürün kendiliğinden satılabilir stoğa dönmez.
- Fiziksel iade kabulünden ve ürün kontrolünden sonra mevcut stok yönetiminden
  gerçek satılabilir miktarı düzeltin. İade talebi açılması stok eklemek için yeterli değildir.
- Bildirim eksiklerine karşı tarih aralığı ve kalıcı imleçle sipariş akışı sorgulanır.
  Takip güncel değilse stok artışı bekletilir. API gecikmeleri nedeniyle matematiksel
  olarak sıfır gecikme veya sıfır fazla satış garantisi verilmez.

## Durdurma ve Hatalar

Entegrasyonu kapatmak Trendyol'daki satışları kapatmaz. **Satıştan Kaldır** önce
stok sıfırlama, ardından arşivleme ve uzaktan doğrulama uygular. Bu işlem ürünün
otomatik stok artışını da kilitler. Bağlantı ancak uzaktan arşivlenmiş ürün için
kapatılabilir. Ürün HANK'tan silinmeden önce aktif uzak ilanları satıştan kaldırın.
Stok hareket geçmişine bağlı ürünlerde kayıt bütünlüğü silmeyi engelleyebilir.
Bu ürünleri silmek yerine devre dışı bırakın ve arşivli tutun.

İşlem Geçmişi barkod bazındaki başarısızlıkları ve toplu işlem numarasını gösterir.
Belirsiz oluşturma istekleri körlemesine tekrarlanmaz. Önce mağazada barkod kontrolü
yapılır. Aynı değişmemiş istek 15 dakika içinde tekrar gönderilmez. 429 yanıtlarında
servisin bekleme süresi dikkate alınır. Toplu işlem sonuçlarının dört saatlik
sorgulama süresi kaçırılırsa sonuç mağazadan uzlaştırılır.

## Doğrulama Komutları

- `npm test` fiyat, kuruş hassasiyeti, öncelik, stok ve veri sadeleştirme kontrollerini içerir.
- `npx tsx script/test-trendyol-integration.ts` ayrı geçici PostgreSQL şemasında
  kuyruk, stok, tekrar, kesinti ve kısmi hata senaryolarını çalıştırır. Gerçek
  pazaryerine istek göndermez. Sadece geliştirme veritabanında çalıştırın.
- `npx tsx script/test-trendyol-browser.ts` geçici yönetici ve ürünle gerçek giriş,
  beş bölüm, fiyat kuralı ve mobil akışlarını kontrol eder. Sadece geliştirme önizlemesinde çalıştırın.

API anahtarı ve ayrı yetkili mağaza onayı olmadan Stage veya canlı ürün gönderimi
doğrulanmış sayılmaz. Yerel testlerin geçmesi Trendyol'un kategori, marka veya
görselleri satışa onaylayacağını garanti etmez.

## Resmi Kaynaklar

- https://developers.trendyol.com/reference/createproducts
- https://developers.trendyol.com/docs/ürün-güncelleme-onaylı-ürün-v2
- https://developers.trendyol.com/docs/stok-ve-fiyat-güncelleme-updatepriceandinventory-1
- https://developers.trendyol.com/docs/toplu-i̇şlem-kontrolü-getbatchrequestresult-1
- https://developers.trendyol.com/docs/1-servis-limitleri
- https://developers.trendyol.com/docs/sipariş-paketlerini-akış-ile-çekme
- https://developers.trendyol.com/docs/webhook-model
