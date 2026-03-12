# 📖 Gizli Günlük

> Şifreli, güvenli, offline çalışan kişisel dijital günlük uygulaması.

## ✨ Özellikler

- 🔐 **PIN Koruması** — 4 haneli PIN ile şifreli erişim
- 🔒 **Şifreli Depolama** — Tüm günlük kayıtları XOR şifreleme ile saklanır
- 📴 **Offline Çalışma** — Service Worker ile internet bağlantısı olmadan çalışır
- 📱 **PWA** — Ana ekrana eklenebilir, uygulama gibi çalışır
- 🎵 **Sesli Geri Bildirim** — Web Audio API ile zengin ses efektleri
- 😊 **Ruh Hali Takibi** — 5 farklı ruh hali ile kayıtları filtrele
- 🏷️ **Etiket Sistemi** — Kayıtlara etiket ekle ve filtrele
- 📤 **Paylaşma** — Metin olarak kopyala, yerel paylaşım veya görsel oluştur
- 📅 **Takvim Şeridi** — Son 7 gün arasında gezin
- 🔍 **Arama** — Tüm kayıtlarda içerik ara
- 📊 **İstatistikler** — Toplam kayıt, aylık ve günlük seri takibi
- 🌈 **Premium Tasarım** — Renk dolu, animasyonlu, Türkçe font desteği

## 🚀 GitHub Pages'e Yükleme

1. Bu dosyaları bir GitHub repository'sine yükle
2. `Settings > Pages > Source: main branch / root` seç
3. Birkaç dakika bekle, uygulamanı `https://kullaniciad.github.io/repo-adi` adresinde aç

## 📁 Dosya Yapısı

```
├── index.html        # Ana HTML
├── app.js            # Uygulama mantığı
├── sw.js             # Service Worker (offline)
├── manifest.json     # PWA manifest
├── icons/
│   ├── icon-192.png  # PWA ikonu
│   └── icon-512.png  # PWA ikonu (büyük)
└── generate-icons.js # İkon üretme scripti (isteğe bağlı)
```

## 🛠️ Lokal Geliştirme

```bash
# Basit HTTP sunucu başlat
npx serve .

# veya Python ile
python3 -m http.server 8080
```

## 🔐 Güvenlik

- PIN, SHA-benzeri hash fonksiyonu ile saklanır
- İçerik, PIN anahtarı ile XOR şifreleme uygulanarak `localStorage`'a yazılır
- PIN olmadan şifrelenmiş içerik okunamaz

## 📱 Mobil Kurulum

**iPhone/iPad:** Safari > Paylaş > Ana Ekrana Ekle  
**Android:** Chrome > Menü > Uygulamayı Yükle

---

*✦ Düşüncelerini güvende tut ✦*
