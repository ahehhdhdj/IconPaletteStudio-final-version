import { Capacitor, registerPlugin } from '@capacitor/core';

export interface NativeFolderFileEntry {
  name: string;
  relativePath: string;
  mimeType: string;
  uri: string;
}

interface FolderPickerPluginInterface {
  pickFolder(): Promise<{ cancelled: boolean; files: NativeFolderFileEntry[] }>;
  readFileUri(options: { uri: string }): Promise<{ data: string }>;
}

const FolderPicker = registerPlugin<FolderPickerPluginInterface>('FolderPicker');

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function pickNativeAndroidFolder(
  onProgress?: (loaded: number, total: number) => void
): Promise<{ cancelled: boolean; files: File[] }> {
  const picked = await FolderPicker.pickFolder();
  if (picked.cancelled) {
    return { cancelled: true, files: [] };
  }

  const entries = picked.files || [];
  if (!entries.length) {
    return { cancelled: false, files: [] };
  }

  const out: File[] = [];
  const batchSize = 8;
  for (let i = 0; i < entries.length; i += batchSize) {
    const batch = entries.slice(i, i + batchSize);
    const loadedBatch = await Promise.all(
      batch.map(async (entry) => {
        try {
          const res = await FolderPicker.readFileUri({ uri: entry.uri });
          const bytes = base64ToUint8Array(res.data);
          const file = new File([bytes], entry.name, {
            type: entry.mimeType || 'image/png',
          });
          if (entry.relativePath) {
            Object.defineProperty(file, 'webkitRelativePath', {
              value: entry.relativePath,
              configurable: true,
            });
          }
          return file;
        } catch {
          return null;
        }
      })
    );
    for (const f of loadedBatch) {
      if (f) out.push(f);
    }
    onProgress?.(Math.min(i + batch.length, entries.length), entries.length);
  }

  return { cancelled: false, files: out };
}
