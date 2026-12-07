import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.cizer.mobile',
  appName: 'Çizer',
  webDir: 'dist',
  server: {
    // geliştirme sırasında canlı yeniden yükleme için:
    // url: 'http://BILGISAYARIN-IP:5174',
    cleartext: false,
  },
};

export default config;
