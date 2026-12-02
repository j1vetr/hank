---
name: Trendyol bağlantı bilgilerinin korunması
description: Panelden kurulabilen bağlantı ve dış sunucuda kalıcı şifreleme anahtarı kararı.
---

Trendyol kurulumu panelden API bilgilerini girme, kaydetme, bağlantıyı doğrulama ve ardından adres seçme sırasını açıkça göstermelidir. Kullanıcıyı yeniden ortam değişkeni tarifine yönlendiren bir kuruluma geri dönmeyin.

**Why:** Kullanıcı mevcut teknik ayarlar nedeniyle kafasının karıştığını söyledi ve adım adım panel kurulumu istedi.

**How to apply:** Yeni gereksinimleri temel bağlantı adımlarına karıştırmayın. Gelişmiş aktarım ve stok seçenekleri ayrı kalsın.

Panelde kaydedilen API bilgilerinin şifreleme kökü sunucunun kalıcı SESSION_SECRET değeridir. Veritabanı yedeği bu anahtar olmadan bağlantı bilgilerini geri getirmez. Anahtar değişince sessizce ortam değişkenindeki başka bilgilere düşülmez.

**Why:** Uygulama kullanıcının kendi Linux sunucusuna taşınıyor. Taşınabilir şifreli kayıt sağlanırken sunucu dışında ikinci bir gizli anahtar hizmeti gerektirmemek tercih edildi.

**How to apply:** Sunucu veya yedek taşıma sırasında bu anahtarın güvenli ortam yönetiminde korunması gerektiğini belirtin. API sırlarını sohbet, Git veya olağan ayar yanıtlarına koymayın.
