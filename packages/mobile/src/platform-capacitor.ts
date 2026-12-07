// Mobil (Capacitor) dosya G/Ç: Kaydet -> Documents dizinine yazar,
// Aç -> WebView standart dosya seçicisini kullanır (Android/iOS'te çalışır).
// Native olmayan ortamda (tarayıcı dev) hiçbir şey yapmaz.
import { PlatformIO, OpenedFile, setPlatformIO, openTextFileWeb } from '@cizer/ui';

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
}

function isCapacitorNative(): boolean {
  const cap = (globalThis as { Capacitor?: CapacitorGlobal }).Capacitor;
  return !!cap?.isNativePlatform?.();
}

/** Blob'u metin türüne göre UTF-8 veya base64 ile yazmaya uygun veriye çevirir */
async function toFileData(blob: Blob): Promise<{ data: string; encoding?: 'utf8' }> {
  const type = blob.type || '';
  const isText =
    type.startsWith('text/') ||
    type.includes('json') ||
    type.includes('svg+xml') ||
    type.includes('gltf');
  if (isText) {
    return { data: await blob.text(), encoding: 'utf8' as const };
  }
  // base64 (PDF, PNG, ...)
  const buf = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) {
    binary += String.fromCharCode(...buf.subarray(i, i + chunk));
  }
  return { data: btoa(binary) };
}

/**
 * Capacitor native ortamındaysa Filesystem tabanlı G/Ç'yi platformIO'ya kaydeder.
 * Başarı durumunda true döner.
 */
export async function registerCapacitorIO(): Promise<boolean> {
  if (!isCapacitorNative()) return false;
  try {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');

    const io: PlatformIO = {
      async saveBlob(blob: Blob, name: string): Promise<boolean> {
        const { data, encoding } = await toFileData(blob);
        await Filesystem.writeFile({
          path: name,
          directory: Directory.Documents,
          data,
          encoding: encoding === 'utf8' ? Encoding.UTF8 : undefined,
        });
        return true;
      },

      openTextFile(accept: string): Promise<OpenedFile | null> {
        // WebView dosya seçici girdisi Android/iOS'te sistem seçiciyi açar
        return openTextFileWeb(accept);
      },
    };

    setPlatformIO(io);
    return true;
  } catch (err) {
    console.warn('Capacitor G/Ç kaydedilemedi, web yedekleri kullanılacak:', err);
    return false;
  }
}
