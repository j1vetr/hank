---
name: Pazaryeri eşitleme kuyruğunun güvenliği
description: Zaman hassasiyeti, eş zamanlı düzenlemeler ve geçici kesintilerde değişiklik kaybetmeme kararı.
---

Eşitleme onayını JavaScript Date üzerinden geri yazılan zaman damgasına bağlama. Veritabanının kayıpsız satır sürümünü kullan ve yalnızca gözlenen sürüm hâlâ geçerliyse değişikliği onayla.

**Why:** PostgreSQL zaman damgaları mikrosaniye tutarken node-postgres Date değerleri milisaniyeye indirir. Eşitlik karşılaştırması temizliği engelleyebilir ve ilk sayfadaki ürünler sonraki kataloğu sürekli bekletebilir.

**How to apply:** Yeni kaynak düzenlemesiyle yarışan temizlik işlemini gerçek PostgreSQL üzerinde test et. Kaynak değişikliği hangi sırada gerçekleşirse gerçekleşsin yeni istek kalmalı.

Geçici doğrulama hatası değişikliğin tamamlandığı anlamına gelmez. Sipariş takibi eskidiğinde, olay kuyruğu biriktiğinde veya uzaktaki işlem beklediğinde istenen güncellemeyi kalıcı olarak sakla. Bekleyen ürünler sonraki ürünleri engellememeli.

**Why:** Başka bir yerel düzenleme olmadan kesinti sonrası kendiliğinden toparlanma gerekiyor. Sadece yeni düzenleme olduğunda yeniden denemek, yanlış stok bilgisini süresiz bırakabilir.

**How to apply:** Otomasyonda değişiklik olmamasını doğrulama hatasından ayrı değerlendir. Tamamlanmış, geçici olarak engellenmiş ve işlemi devam eden ürünleri birlikte test et. Test kataloğu tarama sayfasından büyük olmalı.
