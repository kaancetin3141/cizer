// Platforma bağımsız dosya G/Ç soyutlaması.
// Varsayılan uygulama web (indirme + dosya seçici girdisi); masaüstü (Tauri) ve
// mobil (Capacitor) paketleri setPlatformIO ile kendi native uygulamalarını kaydeder.

export interface OpenedFile {
  name: string;
  text: string;
}

export interface PlatformIO {
  /** Bir blob'u kullanıcıya kaydettirir (web: indirme; masaüstü: kaydet diyaloğu; mobil: Documents) */
  saveBlob(blob: Blob, name: string): Promise<boolean>;
  /** Kullanıcıdan bir metin dosyası seçtirir; iptal edilirse null döner */
  openTextFile(accept: string): Promise<OpenedFile | null>;
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

/** Web varsayılanı: dosya seçici girdisi (Android/iOS WebView'de de çalışır) */
export function openTextFileWeb(accept: string): Promise<OpenedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, text: String(reader.result ?? '') });
      reader.onerror = () => resolve(null);
      reader.readAsText(file);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

const webIO: PlatformIO = {
  async saveBlob(blob: Blob, name: string): Promise<boolean> {
    downloadBlob(blob, name);
    return true;
  },
  openTextFile: openTextFileWeb,
};

let current: PlatformIO = webIO;

/** Platform paketleri (desktop/mobile) native G/Ç uygulamasını kaydeder */
export function setPlatformIO(io: PlatformIO): void {
  current = io;
}

export function getPlatformIO(): PlatformIO {
  return current;
}
