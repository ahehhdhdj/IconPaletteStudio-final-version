const DB_NAME = 'icon_palette_studio_db';
const STORE_NAME = 'dir_handles';
const MTZ_HANDLE_KEY = 'mtz_export_dir';

interface WebDirHandleLike {
  name: string;
  queryPermission?: (opts: { mode: 'read' | 'readwrite' }) => Promise<string>;
  requestPermission?: (opts: { mode: 'read' | 'readwrite' }) => Promise<string>;
  getFileHandle: (
    name: string,
    opts?: { create?: boolean }
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveWebMtzDirHandle(handle: WebDirHandleLike | null): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      if (handle) {
        store.put(handle, MTZ_HANDLE_KEY);
      } else {
        store.delete(MTZ_HANDLE_KEY);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB storage errors
  }
}

export async function loadWebMtzDirHandle(): Promise<WebDirHandleLike | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openDb();
    const res = await new Promise<WebDirHandleLike | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(MTZ_HANDLE_KEY);
      req.onsuccess = () => resolve((req.result as WebDirHandleLike) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export async function pickWebDirectoryHandle(): Promise<{
  cancelled: boolean;
  handle: WebDirHandleLike | null;
}> {
  const picker = (
    window as Window & {
      showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<WebDirHandleLike>;
    }
  ).showDirectoryPicker;
  if (!picker) {
    return { cancelled: true, handle: null };
  }
  try {
    const handle = await picker({ mode: 'readwrite' });
    await saveWebMtzDirHandle(handle);
    return { cancelled: false, handle };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { cancelled: true, handle: null };
    }
    throw err;
  }
}

async function resolveUniqueWebFileName(
  dirHandle: WebDirHandleLike,
  fileName: string
): Promise<string> {
  const dot = fileName.lastIndexOf('.');
  const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot > 0 ? fileName.slice(dot) : '';

  for (let i = 0; i < 100; i++) {
    const candidate = i === 0 ? fileName : `${stem} (${i})${ext}`;
    try {
      await dirHandle.getFileHandle(candidate, { create: false });
      // File exists, try next index
    } catch {
      return candidate;
    }
  }
  return `${stem}_${Date.now()}${ext}`;
}

export async function writeBlobToWebDirectory(
  dirHandle: WebDirHandleLike,
  fileName: string,
  blob: Blob,
  overwrite: boolean
): Promise<string> {
  if (dirHandle.queryPermission) {
    const status = await dirHandle.queryPermission({ mode: 'readwrite' });
    if (status !== 'granted' && dirHandle.requestPermission) {
      const reqStatus = await dirHandle.requestPermission({ mode: 'readwrite' });
      if (reqStatus !== 'granted') {
        throw new Error('Нет разрешения на запись в выбранную папку');
      }
    }
  }

  const targetName = overwrite ? fileName : await resolveUniqueWebFileName(dirHandle, fileName);
  const fileHandle = await dirHandle.getFileHandle(targetName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
  return targetName;
}
