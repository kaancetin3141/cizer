# Mobil (Capacitor) Kurulumu

Çizer mobil uygulaması, paylaşılan `@cizer/ui` arayüzünü Capacitor 7 içinde çalıştırır.

## Adımlar

```bash
cd cizer && npm install

cd packages/mobile
npm run build          # Vite derlemesi -> dist/

npx cap add android    # Android projesi (Android Studio gerekir)
npx cap add ios        # iOS projesi (macOS + Xcode gerekir)

npx cap sync           # web varlıklarını platforma kopyala
npx cap open android   # Android Studio'da aç
npx cap open ios       # Xcode'da aç
```

## Geliştirme (canlı yeniden yükleme)

1. Bilgisayarın IP'sini öğren (örn. 192.168.1.10)
2. `capacitor.config.ts` içinde `server.url = 'http://192.168.1.10:5174'`
3. `cd cizer && npm run dev -w @cizer/web` yerine: `npm run dev -w @cizer/mobile`
4. `npx cap sync && npx cap open android`

## Dokunmatik özellikler

- Tek parmak: araç etkileşimi (çizim, seçim); 3B'de yörüngeleme (sürükleme)
- İki parmak: yakınlaştırma + kaydırma (pinch/pan)
- Uzun basma (0.55 sn): sağ tık menüsü (Taşı / Kopyala / Sil ...)
- Apple Pencil / stylus: Pointer Events üzerinden doğal destek (basınç verisi okunur)
- Alt araç çubuğu ve 44 px dokunma hedefleri: `(pointer: coarse)` ve `(max-width: 900px)` CSS kurallarıyla otomatik
- Güvenli alan (çentik): `env(safe-area-inset-bottom)` desteği theme.css içinde

## Yerel kayıt (offline)

`src/platform-capacitor.ts` içindeki `registerCapacitorIO()`, native kabukta
**Kaydet / Dışa aktar** işlemlerini `@capacitor/filesystem` ile `Documents` dizinine yazar
(metinler UTF-8, PDF/PNG base64). Açma, WebView standart dosya seçicisiyle yapılır.
Tarayıcıda web yedeği kullanılır — kod ortaktır.
