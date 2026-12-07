# Masaüstü (Tauri) Kurulumu

Çizer masaüstü uygulaması, paylaşılan `@cizer/ui` arayüzünü Tauri 2 içinde çalıştırır.

## Gereksinimler

- Rust (https://rustup.rs)
- Sistem bağımlılıkları: https://tauri.app/start/prerequisites/
- Node.js 20+

## Adımlar

```bash
# 1) monorepo kökünde bağımlılıkları kur
cd cizer && npm install

# 2) Tauri CLI'ı kur (masaüstü paketine)
cd packages/desktop
npm install -D @tauri-apps/cli@^2

# 3) uygulama ikonlarını üret (src-tauri/icons/)
npx tauri icon ../web/public/icon.svg

# 4) geliştirme modunda çalıştır
npm run tauri dev

# 5) kurulum paketi derle (Windows/macOS/Linux)
npm run tauri build
```

## Notlar

- `tauri.conf.json` içinde `build.frontendDist = "../dist"` Vite derlemesini kullanır.
- Dosya kaydetme/açma işlemleri tarayıcı File API'leri üzerinden çalışır (Tauri webview'de geçerlidir).
- Klavye kısayolları: Hakkında diyalogundaki listeye bakın (komut satırına `?` yerine üst menüden erişin).
