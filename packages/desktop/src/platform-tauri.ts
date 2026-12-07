// Masaüstü (Tauri 2) native dosya G/Ç: kaydet/aç diyalogları + gerçek dosya yazma.
// Web ortamında (tarayıcı) hiçbir şey yapmaz; sadece native pencerede etkinleşir.
import { PlatformIO, setPlatformIO } from '@cizer/ui';

/** Tauri webview içinde miyiz? (npm @tauri-apps/api yoluyla güvenilir algı) */
function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** 'ad.cizer.json' -> ['cizer.json', 'json']; 'ad.dxf' -> ['dxf'] */
function extensionsOf(accept: string): string[] {
  return accept
    .split(',')
    .map((s) => s.trim().replace(/^\./, ''))
    .filter(Boolean);
}

/** Kaydedilen dosya adından tek uzantı (diyalog filtresi için) */
function extOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : 'txt';
}

/**
 * Tauri çalışma ortamındaysa native kaydet/aç diyaloglarını platformIO'ya kaydeder.
 * Başarı durumunda true döner. Eklenti JS modülleri dinamik import edilir; tarayıcıda
 * (vite dev ortamı gibi) yüklenmezler.
 */
export async function registerTauriIO(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const [dialog, fs] = await Promise.all([
      import('@tauri-apps/plugin-dialog'),
      import('@tauri-apps/plugin-fs'),
    ]);

    const io: PlatformIO = {
      async saveBlob(blob: Blob, name: string): Promise<boolean> {
        const path = await dialog.save({
          defaultPath: name,
          filters: [{ name: 'Çizer dosyası', extensions: [extOf(name)] }],
        });
        if (!path) return false;
        const data = new Uint8Array(await blob.arrayBuffer());
        await fs.writeFile(path, data);
        return true;
      },

      async openTextFile(accept: string) {
        const exts = extensionsOf(accept);
        const path = await dialog.open({
          multiple: false,
          directory: false,
          filters: [{ name: 'Desteklenen dosyalar', extensions: exts }],
        });
        if (!path) return null;
        const text = await fs.readTextFile(String(path));
        const name = String(path).split(/[\\/]/).pop() ?? 'dosya';
        return { name, text };
      },
    };

    setPlatformIO(io);
    return true;
  } catch (err) {
    console.warn('Tauri native G/Ç kaydedilemedi, web yedekleri kullanılacak:', err);
    return false;
  }
}
