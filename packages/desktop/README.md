# Masaüstü (Tauri 2) Kurulumu

Çizer masaüstü uygulaması, paylaşılan `@cizer/ui` arayüzünü Tauri 2 kabuğunda çalıştırır
(Windows / macOS / Linux). Derleme için Rust araç zinciri gerekir: https://rustup.rs

## Adımlar

```bash
cd cizer && npm install

cd packages/desktop
npm install -D @tauri-apps/cli@^2   # Tauri CLI (bir kez)

npm run tauri dev    # geliştirme (vite + native pencere)
npm run tauri build  # kurulum paketleri (msi/nsis, dmg, deb/appimage)
```

## Native dosya G/Ç

- `src/platform-tauri.ts` içinde `registerTauriIO()`, `@tauri-apps/plugin-dialog` +
  `@tauri-apps/plugin-fs` ile **Kaydet / Aç / Dışa aktar** komutlarını gerçek sistem
  dosya diyaloglarına bağlar (JSON, SVG, PDF, DXF, PNG, OBJ, glTF).
- Tarayıcıda (vite dev) otomatik web yedeği kullanılır — kod ortaktır.
- Eklentiler: `src-tauri/Cargo.toml` (`tauri-plugin-dialog`, `tauri-plugin-fs`),
  `src-tauri/capabilities/default.json` (izler: `dialog:*`, `fs:allow-*-file`).
- `__TAURI_INTERNALS__` algısı ile otomatik etkinleşir; ayrı derleme dalı yoktur.

## İkonlar

`src-tauri/icons/` içinde `icon.png` (1024) ve `icon.ico` hazır. Yeni set üretmek için:

```bash
python3 ../../scripts/gen-icons.py          # kaynak PNG/ICO üretimi
npm run tauri icon icons/icon.png           # tüm platform ikon seti (tauri CLI)
```
