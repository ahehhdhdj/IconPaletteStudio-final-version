import JSZip from 'jszip';
import type { IconItem, PendingImageTask } from '../types/icon';
import {
  baseFileName,
  detectImageMime,
  getExportData,
  isZipOrMtzSignature,
  uniqueExportName,
} from './recolorEngine';

export function normalizeZipPath(p: string): string {
  return String(p || '').replace(/^\\+/, '').replace(/^\/+/, '');
}

export function scoreIconPathPriority(path: string): number {
  const lower = normalizeZipPath(path).toLowerCase();
  if (/(^|\/)res\/drawable-xxhdpi\//.test(lower)) return 100;
  if (/(^|\/)drawable-xxhdpi\//.test(lower)) return 95;
  if (/(^|\/)res\/drawable-xxxhdpi\//.test(lower)) return 90;
  if (/(^|\/)drawable-xxxhdpi\//.test(lower)) return 85;
  if (/(^|\/)res\/drawable-xhdpi\//.test(lower)) return 80;
  if (/(^|\/)drawable-xhdpi\//.test(lower)) return 75;
  if (/(^|\/)res\/drawable-hdpi\//.test(lower)) return 72;
  if (/(^|\/)res\/drawable\//.test(lower)) return 70;
  if (/(^|\/)drawable\//.test(lower)) return 65;
  if (/(^|\/)preview\//.test(lower)) return 10;
  return 50;
}

export function folderZipPath(path: string, name: string): string {
  const m = /(?:^|\/)((?:res\/)?drawable[^/]*\/[^/]+)$/i.exec(normalizeZipPath(path));
  if (m) return /^res\//i.test(m[1]) ? m[1] : `res/${m[1]}`;
  return `res/drawable-xxhdpi/${name}`;
}

export async function collectImagesFromZip(
  zip: JSZip,
  fromArchive: boolean,
  mode: 'strict' | 'broad' | 'aggressive' = 'strict'
): Promise<PendingImageTask[]> {
  const entriesList = Object.entries(zip.files)
    .filter(([, entryObj]) => !entryObj.dir)
    .sort((a, b) => scoreIconPathPriority(b[0]) - scoreIconPathPriority(a[0]));

  const tasks: Array<Promise<PendingImageTask | null>> = [];
  for (const [rawEntryName, entryObj] of entriesList) {
    const entryName = normalizeZipPath(rawEntryName);
    const lower = entryName.toLowerCase();

    if (mode !== 'aggressive' && /(^|\/)preview\//.test(lower)) {
      continue;
    }
    if (
      /\.(xml|json|txt|md|js|css|html|svg|ttf|otf|woff|woff2|apk|dex|so|arsc|prop|theme|mp3|ogg|wav|mp4|nomedia|bak|tmp)$/i.test(
        lower
      )
    ) {
      continue;
    }

    const hasImgExt = /\.(png|jpg|jpeg|webp)$/i.test(lower);
    const isDrawableXxhdpi =
      /(^|\/)res\/drawable-xxhdpi\//.test(lower) || /(^|\/)drawable-xxhdpi\//.test(lower);
    const looksLikeIconPath =
      isDrawableXxhdpi || /(^|\/)((res|drawable|icons|icon|fancy_drawables)s?)(\b|\/|_|-)/i.test(lower);

    if (mode === 'strict' && !hasImgExt && !looksLikeIconPath) {
      continue;
    }

    tasks.push(
      entryObj
        .async('arraybuffer')
        .then((ab): PendingImageTask | null => {
          if (!ab || ab.byteLength < 8) return null;
          const mime = detectImageMime(ab);
          if (mime) {
            return {
              name: entryName,
              zipPath: entryName,
              priority: scoreIconPathPriority(entryName),
              blob: new Blob([ab], { type: mime }),
              fromArchive,
            };
          }
          const firstBytes = new Uint8Array(ab.slice(0, Math.min(32, ab.byteLength)));
          const startsWithText =
            firstBytes[0] === 0x3c || (firstBytes[0] === 0x7b && firstBytes[1] === 0x22);
          if (startsWithText) return null;

          if (isDrawableXxhdpi || hasImgExt || looksLikeIconPath || mode !== 'strict') {
            const fallbackMime =
              hasImgExt && /\.jpe?g$/i.test(lower)
                ? 'image/jpeg'
                : hasImgExt && /\.webp$/i.test(lower)
                  ? 'image/webp'
                  : 'image/png';
            return {
              name: entryName,
              zipPath: entryName,
              priority: scoreIconPathPriority(entryName),
              blob: new Blob([ab], { type: fallbackMime }),
              fromArchive,
            };
          }
          return null;
        })
        .catch(() => null)
    );
  }

  return (await Promise.all(tasks)).filter((x): x is PendingImageTask => x !== null);
}

export async function tryExtractNestedIconsZip(
  zip: JSZip
): Promise<{ innerZip: JSZip; innerKey: string; imgs: PendingImageTask[] } | null> {
  const candidateKeys = Object.keys(zip.files).filter((k) => {
    if (zip.files[k].dir) return false;
    const norm = normalizeZipPath(k);
    return /(^|\/)icons(\.zip)?$/i.test(norm);
  });

  for (const key of candidateKeys) {
    try {
      const innerBytes = await zip.files[key].async('arraybuffer');
      if (!innerBytes || innerBytes.byteLength < 4) continue;
      const innerZip = await JSZip.loadAsync(innerBytes);
      let imgs = await collectImagesFromZip(innerZip, true, 'strict');
      if (!imgs.length) imgs = await collectImagesFromZip(innerZip, true, 'broad');
      if (!imgs.length) imgs = await collectImagesFromZip(innerZip, true, 'aggressive');
      if (imgs.length > 0) {
        return { innerZip, innerKey: key, imgs };
      }
    } catch {
      // Ignore malformed nested entry
    }
  }

  for (const [key, entryObj] of Object.entries(zip.files)) {
    if (entryObj.dir) continue;
    if (candidateKeys.includes(key)) continue;
    if (/\.(png|jpg|jpeg|webp|xml|json|txt|ttf|otf|mp3|mp4|apk|so)$/i.test(key)) continue;
    try {
      const innerBytes = await entryObj.async('arraybuffer');
      if (!innerBytes || innerBytes.byteLength < 22) continue;
      const sig = new Uint8Array(innerBytes.slice(0, 4));
      if (sig[0] === 0x50 && sig[1] === 0x4b) {
        const innerZip = await JSZip.loadAsync(innerBytes);
        let imgs = await collectImagesFromZip(innerZip, true, 'strict');
        if (!imgs.length) imgs = await collectImagesFromZip(innerZip, true, 'broad');
        if (!imgs.length) imgs = await collectImagesFromZip(innerZip, true, 'aggressive');
        if (imgs.length > 0) {
          return { innerZip, innerKey: key, imgs };
        }
      }
    } catch {
      // Ignore non-zip entry
    }
  }

  return null;
}

export interface ExtractedFilesResult {
  dedupedTasks: PendingImageTask[];
  mtzTemplateZip: JSZip | null;
  mtzInnerIconsZip: JSZip | null;
  mtzIconsEntryPath: string | null;
  unreadableCount: number;
}

export async function extractImagesFromFileList(
  files: File[],
  galleryOnly = false
): Promise<ExtractedFilesResult> {
  const pngTasks: PendingImageTask[] = [];
  let mtzTemplateZip: JSZip | null = null;
  let mtzInnerIconsZip: JSZip | null = null;
  let mtzIconsEntryPath: string | null = null;
  let unreadableCount = 0;

  for (const file of files) {
    try {
      const name = file.name || 'icon.png';
      const lower = name.toLowerCase();
      const buf = await file.arrayBuffer();
      if (!buf || buf.byteLength === 0) {
        unreadableCount++;
        continue;
      }

      const header = new Uint8Array(buf.slice(0, 8));
      const looksLikeArchive =
        !galleryOnly &&
        (lower.endsWith('.zip') || lower.endsWith('.mtz') || isZipOrMtzSignature(header));

      if (looksLikeArchive) {
        let zip: JSZip | null = null;
        try {
          zip = await JSZip.loadAsync(buf);
        } catch {
          zip = null;
        }

        if (zip) {
          let foundAny = false;
          const nested = await tryExtractNestedIconsZip(zip);
          if (nested && nested.imgs.length > 0) {
            mtzTemplateZip = zip;
            mtzInnerIconsZip = nested.innerZip;
            mtzIconsEntryPath = nested.innerKey;
            pngTasks.push(...nested.imgs);
            foundAny = true;
          }

          if (!foundAny) {
            let outerImgs = await collectImagesFromZip(zip, true, 'strict');
            if (!outerImgs.length) outerImgs = await collectImagesFromZip(zip, true, 'broad');
            if (!outerImgs.length) outerImgs = await collectImagesFromZip(zip, true, 'aggressive');
            if (outerImgs.length > 0) {
              if (lower.endsWith('.mtz')) {
                mtzTemplateZip = zip;
                mtzInnerIconsZip = null;
                mtzIconsEntryPath = 'icons';
              }
              pngTasks.push(...outerImgs);
              foundAny = true;
            }
          }

          if (!foundAny) {
            unreadableCount++;
          }
        } else {
          const mime = detectImageMime(buf);
          if (mime) {
            pngTasks.push({
              name,
              zipPath: folderZipPath((file as File & { webkitRelativePath?: string }).webkitRelativePath || name, baseFileName(name)),
              priority: scoreIconPathPriority((file as File & { webkitRelativePath?: string }).webkitRelativePath || name),
              blob: new Blob([buf], { type: mime }),
              fromArchive: false,
            });
          } else {
            unreadableCount++;
          }
        }
      } else {
        const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || name;
        const mime =
          detectImageMime(buf) ||
          ((file.type || '').startsWith('image/') ? file.type : 'image/png');
        pngTasks.push({
          name,
          zipPath: relPath ? folderZipPath(relPath, baseFileName(name)) : undefined,
          priority: scoreIconPathPriority(relPath),
          blob: new Blob([buf], { type: mime }),
          fromArchive: false,
        });
      }
    } catch {
      unreadableCount++;
    }
  }

  const bestByBaseName = new Map<string, PendingImageTask>();
  for (const t of pngTasks) {
    const raw = baseFileName(t.name) || 'icon.png';
    const base = raw.toLowerCase();
    const prev = bestByBaseName.get(base);
    if (!prev || (t.priority || 0) > (prev.priority || 0)) {
      bestByBaseName.set(base, t);
    }
  }

  return {
    dedupedTasks: Array.from(bestByBaseName.values()),
    mtzTemplateZip,
    mtzInnerIconsZip,
    mtzIconsEntryPath,
    unreadableCount,
  };
}

export async function buildZipArchive(items: IconItem[]): Promise<Blob> {
  const zip = new JSZip();
  const usedNames = new Set<string>();
  for (const item of items) {
    const exp = await getExportData(item);
    zip.file(uniqueExportName(exp.fileName, usedNames), exp.blob);
  }
  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function buildMtzArchive(
  items: IconItem[],
  mtzTemplateZip: JSZip | null,
  mtzInnerIconsZip: JSZip | null,
  mtzIconsEntryPath: string | null
): Promise<Blob> {
  const recoloredByPath = new Map<string, Uint8Array>();
  const recoloredByBase = new Map<string, Uint8Array>();
  const allRecolored: Array<{ targetPath: string; data: Uint8Array }> = [];

  for (const item of items) {
    const exp = await getExportData(item);
    const bytes = new Uint8Array(await exp.blob.arrayBuffer());
    const cleanPath = normalizeZipPath(item.zipPath || `res/drawable-xxhdpi/${item.name}`);
    recoloredByPath.set(cleanPath.toLowerCase(), bytes);
    recoloredByBase.set(item.name.toLowerCase(), bytes);
    allRecolored.push({ targetPath: cleanPath, data: bytes });
  }

  const buildInnerIconsZip = async (existingInnerZip: JSZip | null): Promise<Uint8Array> => {
    const innerZip = new JSZip();
    const writtenPaths = new Set<string>();

    if (existingInnerZip) {
      for (const [origName, entryObj] of Object.entries(existingInnerZip.files)) {
        if (entryObj.dir) continue;
        const lower = normalizeZipPath(origName).toLowerCase();
        const base = lower.split('/').pop() || lower;
        const replacement =
          recoloredByPath.get(lower) ??
          (lower.includes('drawable') ? recoloredByBase.get(base) : undefined);
        if (replacement) {
          innerZip.file(origName, replacement);
        } else {
          innerZip.file(origName, await entryObj.async('uint8array'));
        }
        writtenPaths.add(lower);
      }
    }

    for (const { targetPath, data } of allRecolored) {
      const norm = normalizeZipPath(targetPath);
      if (!writtenPaths.has(norm.toLowerCase())) {
        innerZip.file(norm, data);
        writtenPaths.add(norm.toLowerCase());
      }
      const base = norm.split('/').pop() || norm;
      const xxhdpiPath = `res/drawable-xxhdpi/${base}`;
      if (!/^res\/drawable/i.test(norm) && !writtenPaths.has(xxhdpiPath.toLowerCase())) {
        innerZip.file(xxhdpiPath, data);
        writtenPaths.add(xxhdpiPath.toLowerCase());
      }
    }

    return innerZip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
  };

  const outerZip = new JSZip();
  let wroteIconsEntry = false;
  let hasDescription = false;
  const targetIconsEntry = mtzIconsEntryPath || 'icons';

  if (mtzTemplateZip && mtzTemplateZip.files) {
    for (const [entryName, entryObj] of Object.entries(mtzTemplateZip.files)) {
      if (entryObj.dir) continue;
      const lower = normalizeZipPath(entryName).toLowerCase();
      if (lower === 'description.xml') hasDescription = true;

      if (entryName === targetIconsEntry || /(^|\/)icons(\.zip)?$/.test(lower)) {
        let existingInner = mtzInnerIconsZip;
        if (!existingInner) {
          try {
            const raw = await entryObj.async('arraybuffer');
            existingInner = await JSZip.loadAsync(raw);
          } catch {
            existingInner = null;
          }
        }
        const innerBytes = await buildInnerIconsZip(existingInner);
        outerZip.file(entryName, innerBytes);
        wroteIconsEntry = true;
      } else {
        outerZip.file(entryName, await entryObj.async('uint8array'));
      }
    }
  }

  if (!wroteIconsEntry) {
    const innerBytes = await buildInnerIconsZip(null);
    outerZip.file('icons', innerBytes);
  }

  if (!hasDescription) {
    const descXml = [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<MIUI-Theme>',
      '  <title>Recolored Icons</title>',
      '  <designer>Icon Palette Studio</designer>',
      '  <author>Icon Palette Studio</author>',
      '  <version>1.0</version>',
      '  <uiVersion>15</uiVersion>',
      '</MIUI-Theme>',
    ].join('\n');
    outerZip.file('description.xml', descXml);
  }

  return outerZip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
