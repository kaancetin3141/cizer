# Çizer

Mimarlar, iç mimarlar ve mimarlık öğrencileri için **AutoCAD benzeri 2B/3B çizim ve modelleme uygulaması**. Arayüz Türkçe. Tek kod tabanıyla web (PWA), masaüstü (Tauri) ve mobil (Capacitor) platformlarında çalışır.

```
cizer/
├── package.json               # npm workspaces kökü
├── tsconfig.base.json         # paylaşılan TypeScript ayarları
├── scripts/
│   ├── sync-preview.sh        # web derlemesini Next.js public/ önizlemesine kopyalar
│   └── core-test.mjs          # çekirdek paket birim testleri (33 test)
└── packages/
    ├── core/                  # Saf TS: geometri, belge modeli, komutlar, araçlar, io
    │   └── src/
    │       ├── geometry/      # vec2, kesişimler, hit-test, bbox
    │       ├── document/      # CizDocument, Entity türleri, dönüşüm/ofset/kırpma
    │       ├── commands/      # komut deseni + undo/redo geçmişi
    │       ├── tools/         # araç durum makineleri (çizim/düzenleme/ölçü/katı)
    │       ├── solid/         # 3B mesh üretimi (duvar süpürme, poligon ekstrüzyon)
    │       └── io/            # JSON, SVG, PDF, DXF (içe/dışa), OBJ, glTF, örnek plan
    ├── ui/                    # Paylaşılan React arayüz
    │   └── src/
    │       ├── store/app.ts   # merkezî durum (belge, araçlar, görünüm, ayarlar)
    │       ├── canvas/        # 2B Canvas render motoru + viewport (culling, snap)
    │       ├── three/         # 3B Three.js viewport (push/pull, kesit düzlemi)
    │       ├── components/    # araç çubuğu, komut satırı, paneller, diyaloglar
    │       ├── platform/      # platforma bağımsız dosya G/Ç (web yedeği + native kayıt)
    │       └── theme.css      # koyu/açık tema, duyarlı düzen, dokunmatik
    ├── web/                   # Vite PWA (manifest + service worker)
    ├── desktop/               # Tauri 2 (Windows/macOS/Linux)
    └── mobile/                # Capacitor 7 (Android/iOS)
```

## Aşamalı Plan

| Aşama | Kapsam | Durum |
|---|---|---|
| 1 | Çekirdek + 2B Web: sonsuz tuval, çizgi/çoklu çizgi/dikdörtgen/daire/yay/metin, seç/taşı/döndür/ölçekle/kopyala/aynala/sil/ofset/kırp, gruplama, mobilya kitaplığı, plan şablonları, Projelerim, ızgara + snap (uç/orta/merkez/kesişim) + ortho, koordinat/uzunluk girişi, katmanlar, doğrusal/açısal ölçü, birim (mm/cm/m) + ölçek, undo/redo, koyu/açık tema, örnek plan yükleme (ÖRNEK komutu) | Tamamlandı |
| 2 | 3B: 2B plandan duvar/döşeme/çatı (extrude), kutu/silindir/prizma, push/pull, perspektif/ortografik, tel kafes/gölgeli/gerçekçi, plan/cephe/sol/sağ/izo + kesit düzlemi, 2B-3B ortak model; dışa aktarım PDF/SVG/DXF/PNG/OBJ/glTF, DXF içe aktarma | Tamamlandı |
| 3 | Masaüstü: Tauri 2 sarmalayıcı — native kaydet/aç diyalogları (dialog + fs eklentileri), ikonlar, tüm paket tip kontrolü ve derlemesi doğrulandı | Kod tamam; derleme Rust gerektirir |
| 4 | Mobil: Capacitor, dokunmatik jestler (iki parmak zoom/pan, uzun basma = menü), kalem desteği, alt araç çubuğu, Documents'a yerel kayıt (filesystem eklentisi) | Kod tamam; derleme Android Studio/Xcode gerektirir |

## Çalıştırma

```bash
cd cizer
npm install

# Web (PWA) geliştirme
npm run dev                # http://localhost:5173

# Üretim derlemesi
npm run build              # packages/web/dist

# Tip kontrolü (web + masaüstü + mobil)
npm run typecheck

# Çekirdek birim testleri (33 test)
npm run test

# Tüm paketlerin derlemesi (web + desktop + mobile)
npm run build:all

# Masaüstü (Rust + Tauri CLI gerekir) — ayrıntılar: packages/desktop/README.md
cd packages/desktop && npm install -D @tauri-apps/cli@^2 && npm run tauri dev

# Mobil (Android Studio / Xcode gerekir)
cd packages/mobile && npm run build && npx cap add android
```

## Mimari İlkeler

- **Veri modeli ile render ayrımı**: `@cizer/core` hiçbir UI bağımlılığı yoktur; belge (`CizDocument`, `Entity`, `Layer`) düz JSON verisidir. 2B Canvas render ve 3B Three.js sahnesi bu belgeden türetilir.
- **Komut deseni**: her değişiklik `Command` (exec/undo) üzerinden yapılır; `History` sınıfı 200 adıma kadar undo/redo yönetir.
- **Araçlar platformdan bağımsız durum makineleridir**: işaretçi/klavye/metin olaylarını `ToolFacade` arayüzü üzerinden alır; web, masaüstü ve mobil aynı araçları kullanır.
- **Performans**: görünür alan kırpma (bbox culling), katman bazlı atlama, rAF ile birleştirilmiş yeniden çizim; 3B sahne yalnızca belge sürümü değişince yeniden kurulur.
- **2B/3B ortak model**: her iki görünüm aynı `CizDocument`'u düzenler; bir tarafta yapılan değişiklik diğerinde anında güncellenir.
- **Platforma bağımsız dosya G/Ç**: `PlatformIO` arayüzü (ui/platform) web'de indirme, masaüstünde Tauri diyalog + fs, mobilde Capacitor Filesystem kullanır; tüm çağrı noktaları ortaktır (`saveJSON`, `openFile`, `exportFile`).

## Kısayollar (özet)

| Komut | İşlev |
|---|---|
| L, PL, REC, C, A, T | Çizgi, çoklu çizgi, dikdörtgen, daire, yay, metin |
| DL, DA | Doğrusal / açısal ölçü |
| M, CO, RO, S, O, TR, E | Taşı, kopyala, döndür, ölçekle, ofset, kırp, sil |
| DUVAR, DÖŞEME, ÇATI | 2B seçimden katı oluştur |
| KUTU, CYL, PRİZMA, PP | Temel 3B nesneler, push/pull |
| U, REDO, 2B, 3B | Geri al, yinele, görünüm değiştir |
| YENİ, AÇ, KAYDET, ÖRNEK | Yeni çizim, dosya aç, kaydet, örnek plan yükle |
| `x,y` / `@dx,dy` / `r<aksiyut` / sayı | Koordinat, göreli koordinat, kutupsal, uzunluk girişi |
| F7 / F8 / F9, Ctrl+Z/Y/S/O/N/A | Izgara, ortho, ızgara snap; standart kısayollar |

## Sonraki Aşama (yapılmadı, genişlemeye hazır)

Kapı/pencere/mobilya kütüphanesi, parametrik duvar aracı, gerçek zamanlı iş birliği, DWG desteği, AR görünümü, render motoru. Mimari buna uygun: yeni araçlar `tools/` altına yeni modül, yeni nesne türleri `Entity` birliğine yeni üye olarak eklenir.
