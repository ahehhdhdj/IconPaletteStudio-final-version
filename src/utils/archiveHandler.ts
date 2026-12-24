import JSZip from 'jszip';
import type {
  ExportShapeMask,
  IconItem,
  IconShape,
  MtzGlobalThemeMode,
  MtzWallpaperTarget,
  PaletteSpec,
  PendingImageTask,
} from '../types/icon';
import {
  baseFileName,
  detectImageMime,
  getExportData,
  isZipOrMtzSignature,
  recolorItemPixels,
  SRC_BG,
  uniqueExportName,
} from './recolorEngine';
import { generateMtzPreviewCoverBytes } from './contrastAndPresets';
import { buildDynamicMtzFancyEntries } from './studioTools';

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

const MAX_ICON_ENTRY_BYTES = 8 * 1024 * 1024;
const MAX_NESTED_MODULE_BYTES = 48 * 1024 * 1024;
const EXTRACT_BATCH_SIZE = 12;

const SKIP_NON_ICON_FOLDERS_RE =
  /(^|\/)(preview|wallpaper|lockscreen|fonts?|bootanimation|boots)\//i;

const SKIP_MTZ_MODULES_RE =
  /(^|\/)(wallpaper|lockscreen|fonts?|bootanimation|boots|com\.android\.systemui|framework-res|miui|com\.miui\.home|ringtones|alarms|notifications|icons_preview)(\/|$)/i;

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function getEntryUncompressedSize(entryObj: JSZip.JSZipObject): number {
  const meta = (entryObj as JSZip.JSZipObject & { _data?: { uncompressedSize?: number } })._data;
  return typeof meta?.uncompressedSize === 'number' && Number.isFinite(meta.uncompressedSize)
    ? meta.uncompressedSize
    : 0;
}

export async function collectImagesFromZip(
  zip: JSZip,
  fromArchive: boolean,
  mode: 'strict' | 'broad' | 'aggressive' = 'strict',
  onProgress?: (done: number, total: number) => void
): Promise<PendingImageTask[]> {
  const entriesList = Object.entries(zip.files)
    .filter(([, entryObj]) => !entryObj.dir)
    .sort((a, b) => scoreIconPathPriority(b[0]) - scoreIconPathPriority(a[0]));

  // Pre-filter and deduplicate by base filename BEFORE inflating anything
  // so multi-DPI archives (hdpi/xhdpi/xxhdpi/xxxhdpi) only decompress 1 copy per icon.
  const selectedByBase = new Map<
    string,
    { entryName: string; lower: string; entryObj: JSZip.JSZipObject; priority: number; hasImgExt: boolean; isDrawableXxhdpi: boolean; looksLikeIconPath: boolean }
  >();

  for (const [rawEntryName, entryObj] of entriesList) {
    const entryName = normalizeZipPath(rawEntryName);
    const lower = entryName.toLowerCase();

    if (mode !== 'aggressive' && SKIP_NON_ICON_FOLDERS_RE.test(lower)) {
      continue;
    }
    if (
      /\.(xml|json|txt|md|js|css|html|svg|ttf|otf|woff|woff2|apk|dex|so|arsc|prop|theme|mp3|ogg|wav|mp4|nomedia|bak|tmp)$/i.test(
        lower
      )
    ) {
      continue;
    }

    const uncompressedSize = getEntryUncompressedSize(entryObj);
    if (mode !== 'aggressive' && uncompressedSize > MAX_ICON_ENTRY_BYTES) {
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

    const priority = scoreIconPathPriority(entryName);
    const base = (baseFileName(entryName) || entryName).toLowerCase();
    const prev = selectedByBase.get(base);
    if (!prev || priority > prev.priority) {
      selectedByBase.set(base, {
        entryName,
        lower,
        entryObj,
        priority,
        hasImgExt,
        isDrawableXxhdpi,
        looksLikeIconPath,
      });
    }
  }

  const candidates = Array.from(selectedByBase.values());
  const total = candidates.length;
  const results: PendingImageTask[] = [];

  for (let i = 0; i < total; i += EXTRACT_BATCH_SIZE) {
    const slice = candidates.slice(i, i + EXTRACT_BATCH_SIZE);
    const batch = await Promise.all(
      slice.map((cand) =>
        cand.entryObj
          .async('arraybuffer')
          .then((ab): PendingImageTask | null => {
            if (!ab || ab.byteLength < 8 || ab.byteLength > MAX_ICON_ENTRY_BYTES) return null;
            const mime = detectImageMime(ab);
            if (mime) {
              return {
                name: cand.entryName,
                zipPath: cand.entryName,
                priority: cand.priority,
                blob: new Blob([ab], { type: mime }),
                fromArchive,
              };
            }
            const firstBytes = new Uint8Array(ab.slice(0, Math.min(32, ab.byteLength)));
            const startsWithText =
              firstBytes[0] === 0x3c || (firstBytes[0] === 0x7b && firstBytes[1] === 0x22);
            if (startsWithText) return null;

            if (cand.isDrawableXxhdpi || cand.hasImgExt || cand.looksLikeIconPath || mode !== 'strict') {
              const fallbackMime =
                cand.hasImgExt && /\.jpe?g$/i.test(cand.lower)
                  ? 'image/jpeg'
                  : cand.hasImgExt && /\.webp$/i.test(cand.lower)
                    ? 'image/webp'
                    : 'image/png';
              return {
                name: cand.entryName,
                zipPath: cand.entryName,
                priority: cand.priority,
                blob: new Blob([ab], { type: fallbackMime }),
                fromArchive,
              };
            }
            return null;
          })
          .catch(() => null)
      )
    );
    for (const item of batch) {
      if (item) results.push(item);
    }
    const done = Math.min(i + EXTRACT_BATCH_SIZE, total);
    onProgress?.(done, total);
    if (done < total) {
      await yieldToUi();
    }
  }

  return results;
}

export async function tryExtractNestedIconsZip(
  zip: JSZip,
  onProgress?: (done: number, total: number) => void
): Promise<{ innerZip: JSZip; innerKey: string; imgs: PendingImageTask[] } | null> {
  const candidateKeys = Object.keys(zip.files)
    .filter((k) => {
      if (zip.files[k].dir) return false;
      const norm = normalizeZipPath(k);
      return /(^|\/)icons(\.zip)?$/i.test(norm);
    })
    .sort((a, b) => {
      const aExact = /^(icons(\.zip)?)$/i.test(normalizeZipPath(a)) ? 1 : 0;
      const bExact = /^(icons(\.zip)?)$/i.test(normalizeZipPath(b)) ? 1 : 0;
      return bExact - aExact;
    });

  for (const key of candidateKeys) {
    try {
      const innerBytes = await zip.files[key].async('arraybuffer');
      if (!innerBytes || innerBytes.byteLength < 4) continue;
      const innerZip = await JSZip.loadAsync(innerBytes);
      let imgs = await collectImagesFromZip(innerZip, true, 'strict', onProgress);
      if (!imgs.length) imgs = await collectImagesFromZip(innerZip, true, 'broad', onProgress);
      if (!imgs.length) imgs = await collectImagesFromZip(innerZip, true, 'aggressive', onProgress);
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
    const norm = normalizeZipPath(key);
    if (/\.(png|jpg|jpeg|webp|xml|json|txt|ttf|otf|mp3|mp4|wav|ogg|apk|so|dex)$/i.test(norm)) {
      continue;
    }
    if (SKIP_MTZ_MODULES_RE.test(norm)) {
      continue;
    }
    if (getEntryUncompressedSize(entryObj) > MAX_NESTED_MODULE_BYTES) {
      continue;
    }
    try {
      const innerBytes = await entryObj.async('arraybuffer');
      if (!innerBytes || innerBytes.byteLength < 22) continue;
      const sig = new Uint8Array(innerBytes.slice(0, 4));
      if (sig[0] === 0x50 && sig[1] === 0x4b) {
        const innerZip = await JSZip.loadAsync(innerBytes);
        let imgs = await collectImagesFromZip(innerZip, true, 'strict', onProgress);
        if (!imgs.length) imgs = await collectImagesFromZip(innerZip, true, 'broad', onProgress);
        if (!imgs.length) imgs = await collectImagesFromZip(innerZip, true, 'aggressive', onProgress);
        if (imgs.length > 0) {
          return { innerZip, innerKey: key, imgs };
        }
      }
    } catch {
      // Ignore non-zip entry
    }
    await yieldToUi();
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
  galleryOnly = false,
  onProgress?: (message: string) => void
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
      if (!galleryOnly && (lower.endsWith('.zip') || lower.endsWith('.mtz'))) {
        onProgress?.(`Чтение архива ${name}...`);
        await yieldToUi();
      }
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
          const reportExtract = (done: number, total: number) => {
            onProgress?.(`Распаковка иконок: ${done} / ${total}...`);
          };
          let foundAny = false;
          onProgress?.('Поиск иконок в архиве...');
          const nested = await tryExtractNestedIconsZip(zip, reportExtract);
          if (nested && nested.imgs.length > 0) {
            mtzTemplateZip = zip;
            mtzInnerIconsZip = nested.innerZip;
            mtzIconsEntryPath = nested.innerKey;
            pngTasks.push(...nested.imgs);
            foundAny = true;
          }

          if (!foundAny) {
            let outerImgs = await collectImagesFromZip(zip, true, 'strict', reportExtract);
            if (!outerImgs.length) outerImgs = await collectImagesFromZip(zip, true, 'broad', reportExtract);
            if (!outerImgs.length) outerImgs = await collectImagesFromZip(zip, true, 'aggressive', reportExtract);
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

export async function buildZipArchive(
  items: IconItem[],
  onProgress?: (message: string) => void,
  targetSize = 0,
  shapeMask: ExportShapeMask = 'none'
): Promise<Blob> {
  const zip = new JSZip();
  const usedNames = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    const exp = await getExportData(items[i], targetSize, shapeMask);
    zip.file(uniqueExportName(exp.fileName, usedNames), exp.blob);
    if ((i + 1) % 8 === 0 || i === items.length - 1) {
      onProgress?.(`Упаковка ZIP: ${i + 1} / ${items.length}...`);
      await yieldToUi();
    }
  }
  return zip.generateAsync({
    type: 'blob',
    compression: 'STORE',
  });
}

export interface MtzBuildOptions {
  themeTitle?: string;
  themeAuthor?: string;
  themeDesigner?: string;
  wallpaperBlob?: Blob | null;
  wallpaperTarget?: MtzWallpaperTarget;
  globalAutoTheme?: MtzGlobalThemeMode;
  paletteSpec?: PaletteSpec;
  iconShape?: IconShape;
  exportSize?: number;
  exportShapeMask?: ExportShapeMask;
  dynamicClockCalendar?: boolean;
  bgHex?: string;
  fgHex?: string;
  glowColorHex?: string;
  onProgress?: (message: string) => void;
}

function rgbTupleToHex6(rgb: [number, number, number]): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return [clamp(rgb[0]), clamp(rgb[1]), clamp(rgb[2])]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
}

function traceShapePath(
  ctx: CanvasRenderingContext2D,
  size: number,
  shape: IconShape,
  inset = 0
): void {
  const s = Math.max(1, size - inset * 2);
  ctx.beginPath();
  if (shape === 'shape-circle') {
    ctx.arc(size / 2, size / 2, s / 2, 0, Math.PI * 2);
    ctx.closePath();
    return;
  }
  const r = shape === 'shape-square' ? s * 0.06 : s * 0.22;
  const x = inset;
  const y = inset;
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + s, y, x + s, y + s, r);
  ctx.arcTo(x + s, y + s, x, y + s, r);
  ctx.arcTo(x, y + s, x, y, r);
  ctx.arcTo(x, y, x + s, y, r);
  ctx.closePath();
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Не удалось сформировать PNG слоя MTZ'))),
      'image/png'
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

interface GlobalMtzLayers {
  maskBytes: Uint8Array;
  backgroundBytes: Uint8Array;
  borderBytes: Uint8Array;
  transformConfigXml: string | null;
}

async function buildGlobalMtzLayers(
  spec: PaletteSpec,
  shape: IconShape,
  mode: MtzGlobalThemeMode
): Promise<GlobalMtzLayers> {
  const size = 256;

  // 1. Mask stencil (opaque white shape, transparent exterior)
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = size;
  maskCanvas.height = size;
  const maskCtx = maskCanvas.getContext('2d');
  if (!maskCtx) {
    throw new Error('Canvas недоступен для генерации icon_mask.png');
  }
  traceShapePath(maskCtx, size, shape);
  maskCtx.fillStyle = '#ffffff';
  maskCtx.fill();
  const maskBytes = await canvasToPngBytes(maskCanvas);

  // 2. Background tile rendered through recolorItemPixels so glow / dual-gradient match studio
  const len = size * size;
  const src32 = new Uint32Array(len);
  const packedSrcBg =
    0xff000000 | (SRC_BG[2] << 16) | (SRC_BG[1] << 8) | SRC_BG[0];
  src32.fill(packedSrcBg);

  const scratchCanvas = document.createElement('canvas');
  scratchCanvas.width = size;
  scratchCanvas.height = size;

  const scratchItem: IconItem = {
    id: '__mtz_bg__',
    name: 'icon_background.png',
    origName: 'icon_background.png',
    origExt: 'png',
    zipPath: 'res/drawable-xxhdpi/icon_background.png',
    isMask: false,
    width: size,
    height: size,
    canvas: scratchCanvas,
    src32,
    dstImageData: null,
    dst32: null,
    originalDataUrl: null,
    recoloredCanvas: null,
    recoloredDataUrl: null,
    canvasDirty: true,
    previewDirty: true,
    hasTile: true,
    bgIsLight: false,
  };

  const bgSpec: PaletteSpec = {
    ...spec,
    mode: 'vector',
    invert: false,
    autoDetectPolarity: false,
    shadow: 'remove',
    glow: {
      ...spec.glow,
      symbolGlow: 0,
    },
  };
  recolorItemPixels(scratchItem, bgSpec, true);

  const rawBgCanvas = document.createElement('canvas');
  rawBgCanvas.width = size;
  rawBgCanvas.height = size;
  const rawBgCtx = rawBgCanvas.getContext('2d');
  if (!rawBgCtx || !scratchItem.dstImageData) {
    throw new Error('Canvas недоступен для генерации icon_background.png');
  }
  rawBgCtx.putImageData(scratchItem.dstImageData, 0, 0);

  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = size;
  bgCanvas.height = size;
  const bgCtx = bgCanvas.getContext('2d');
  if (!bgCtx) {
    throw new Error('Canvas недоступен для обрезки icon_background.png');
  }
  traceShapePath(bgCtx, size, shape);
  bgCtx.clip();
  bgCtx.drawImage(rawBgCanvas, 0, 0);
  const backgroundBytes = await canvasToPngBytes(bgCanvas);

  // 3. Border / rim glow overlay (transparent center)
  const borderCanvas = document.createElement('canvas');
  borderCanvas.width = size;
  borderCanvas.height = size;
  const borderCtx = borderCanvas.getContext('2d');
  if (!borderCtx) {
    throw new Error('Canvas недоступен для генерации icon_border.png');
  }
  if (spec.glow.enabled && spec.glow.rimGlow > 0) {
    const lineWidth = Math.max(
      3,
      Math.round(((spec.glow.rimThickness ?? 36) / 100) * 14)
    );
    const alpha = Math.max(0.15, Math.min(0.85, spec.glow.rimGlow / 100));
    const [r1, g1, b1] = spec.glow.color;
    const c1 = `rgba(${r1}, ${g1}, ${b1}, ${alpha.toFixed(3)})`;
    if (spec.glow.useSecondColor && spec.glow.secondColor) {
      const [r2, g2, b2] = spec.glow.secondColor;
      const c2 = `rgba(${r2}, ${g2}, ${b2}, ${alpha.toFixed(3)})`;
      const grad = borderCtx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, c1);
      grad.addColorStop(1, c2);
      borderCtx.strokeStyle = grad;
    } else {
      borderCtx.strokeStyle = c1;
    }
    borderCtx.lineWidth = lineWidth;
    traceShapePath(borderCtx, size, shape, lineWidth / 2);
    borderCtx.stroke();
  }
  const borderBytes = await canvasToPngBytes(borderCanvas);

  // 4. transform_config.xml for MIUI / HyperOS IconCustomizer global recolor
  let transformConfigXml: string | null = null;
  if (mode === 'full') {
    const bgHex6 = rgbTupleToHex6(spec.dstBg);
    const fgHex6 = rgbTupleToHex6(spec.dstFg);
    const glowActive =
      spec.glow.enabled &&
      (spec.glow.intensity > 0 || (spec.glow.centerFill ?? 0) > 0);
    // Transparent BlackColor lets glowing icon_background.png shine through behind fg symbol
    const bgAlpha = glowActive ? '00' : 'ff';
    transformConfigXml = [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<Theme>',
      '  <IconFilters>',
      '    <Filter name="GrayScale">',
      `      <Param name="BlackColor" value="#${bgAlpha}${bgHex6}" />`,
      `      <Param name="WhiteColor" value="#ff${fgHex6}" />`,
      '    </Filter>',
      '  </IconFilters>',
      '</Theme>',
    ].join('\n');
  }

  return {
    maskBytes,
    backgroundBytes,
    borderBytes,
    transformConfigXml,
  };
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function upsertXmlTag(xml: string, tag: string, value: string): string {
  const escaped = escapeXml(value);
  const tagRe = new RegExp(`<${tag}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${tag}>`, 'i');
  if (tagRe.test(xml)) {
    return xml.replace(tagRe, `<${tag}>${escaped}</${tag}>`);
  }
  const selfClosingRe = new RegExp(`<${tag}(?:\\s[^>]*)?\\/>`, 'i');
  if (selfClosingRe.test(xml)) {
    return xml.replace(selfClosingRe, `<${tag}>${escaped}</${tag}>`);
  }
  const closeRe = /(<\/(?:MIUI-Theme|theme)>)/i;
  if (closeRe.test(xml)) {
    return xml.replace(closeRe, `  <${tag}>${escaped}</${tag}>\n$1`);
  }
  return xml;
}

async function convertBlobToJpegBytes(
  blob: Blob,
  maxDim = 1920,
  quality = 0.84
): Promise<Uint8Array> {
  if (blob.type === 'image/jpeg' && blob.size > 0 && blob.size <= 750_000) {
    const ab = await blob.arrayBuffer();
    if (ab.byteLength > 0) return new Uint8Array(ab);
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось декодировать обои для MTZ'));
      el.src = url;
    });
    const natW = img.naturalWidth || img.width || 1080;
    const natH = img.naturalHeight || img.height || 2400;
    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas недоступен для конвертации обоев');
    }
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const jpegBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Не удалось сохранить JPEG обоев'))),
        'image/jpeg',
        quality
      );
    });
    return new Uint8Array(await jpegBlob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function buildMtzArchive(
  items: IconItem[],
  mtzTemplateZip: JSZip | null,
  mtzInnerIconsZip: JSZip | null,
  mtzIconsEntryPath: string | null,
  options?: MtzBuildOptions
): Promise<Blob> {
  const recoloredByPath = new Map<string, Uint8Array>();
  const recoloredByBase = new Map<string, Uint8Array>();
  const allRecolored: Array<{ targetPath: string; data: Uint8Array }> = [];

  const titleTrim = (options?.themeTitle || '').trim();
  const authorTrim = (options?.themeAuthor || '').trim();
  const designerTrim = (options?.themeDesigner || '').trim() || authorTrim;

  const wpTarget: MtzWallpaperTarget = options?.wallpaperTarget ?? 'none';
  const includeHomeWp =
    Boolean(options?.wallpaperBlob) && (wpTarget === 'both' || wpTarget === 'home');
  const includeLockWp =
    Boolean(options?.wallpaperBlob) && (wpTarget === 'both' || wpTarget === 'lock');

  const wallpaperJpegBytes =
    options?.wallpaperBlob && (includeHomeWp || includeLockWp)
      ? await convertBlobToJpegBytes(options.wallpaperBlob)
      : null;

  const onProgress = options?.onProgress;
  const exportSize = options?.exportSize ?? 0;
  const exportShapeMask: ExportShapeMask = options?.exportShapeMask ?? 'none';
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const exp = await getExportData(item, exportSize, exportShapeMask);
    const bytes = new Uint8Array(await exp.blob.arrayBuffer());
    const cleanPath = normalizeZipPath(item.zipPath || `res/drawable-xxhdpi/${item.name}`);
    recoloredByPath.set(cleanPath.toLowerCase(), bytes);
    recoloredByBase.set(item.name.toLowerCase(), bytes);
    allRecolored.push({ targetPath: cleanPath, data: bytes });
    if ((i + 1) % 8 === 0 || i === items.length - 1) {
      onProgress?.(`Сборка MTZ: ${i + 1} / ${items.length}...`);
      await yieldToUi();
    }
  }

  const globalAutoTheme: MtzGlobalThemeMode = options?.globalAutoTheme ?? 'off';
  const globalLayers =
    globalAutoTheme !== 'off' && options?.paletteSpec
      ? await buildGlobalMtzLayers(
          options.paletteSpec,
          options.iconShape ?? 'shape-rounded',
          globalAutoTheme
        )
      : null;

  const buildInnerIconsZip = async (existingInnerZip: JSZip | null): Promise<Uint8Array> => {
    const innerZip = new JSZip();
    const writtenPaths = new Set<string>();

    if (existingInnerZip) {
      const entries = Object.entries(existingInnerZip.files);
      for (let i = 0; i < entries.length; i++) {
        const [origName, entryObj] = entries[i];
        if (entryObj.dir) continue;
        const lower = normalizeZipPath(origName).toLowerCase();
        const base = lower.split('/').pop() || lower;

        if (
          globalLayers &&
          (base === 'icon_background.png' ||
            base === 'icon_mask.png' ||
            base === 'icon_border.png' ||
            (globalLayers.transformConfigXml && lower === 'transform_config.xml'))
        ) {
          continue;
        }

        const replacement =
          recoloredByPath.get(lower) ??
          (lower.includes('drawable') ? recoloredByBase.get(base) : undefined);
        if (replacement) {
          innerZip.file(origName, replacement);
        } else {
          innerZip.file(origName, await entryObj.async('uint8array'));
        }
        writtenPaths.add(lower);
        if ((i + 1) % 25 === 0) {
          await yieldToUi();
        }
      }
    }

    for (const { targetPath, data } of allRecolored) {
      const norm = normalizeZipPath(targetPath);
      const lowerNorm = norm.toLowerCase();
      const base = norm.split('/').pop() || norm;
      const lowerBase = base.toLowerCase();
      if (
        globalLayers &&
        (lowerBase === 'icon_background.png' ||
          lowerBase === 'icon_mask.png' ||
          lowerBase === 'icon_border.png')
      ) {
        continue;
      }
      if (!writtenPaths.has(lowerNorm)) {
        innerZip.file(norm, data);
        writtenPaths.add(lowerNorm);
      }
      const xxhdpiPath = `res/drawable-xxhdpi/${base}`;
      if (!/^res\/drawable/i.test(norm) && !writtenPaths.has(xxhdpiPath.toLowerCase())) {
        innerZip.file(xxhdpiPath, data);
        writtenPaths.add(xxhdpiPath.toLowerCase());
      }
    }

    if (globalLayers) {
      innerZip.file('res/drawable-xxhdpi/icon_mask.png', globalLayers.maskBytes);
      innerZip.file('res/drawable-xxhdpi/icon_background.png', globalLayers.backgroundBytes);
      innerZip.file('res/drawable-xxhdpi/icon_border.png', globalLayers.borderBytes);
      if (globalLayers.transformConfigXml) {
        innerZip.file('transform_config.xml', globalLayers.transformConfigXml);
      }
    }

    if (options?.dynamicClockCalendar) {
      try {
        onProgress?.('Генерация динамических часов и календаря...');
        await yieldToUi();
        const fancyEntries = await buildDynamicMtzFancyEntries({
          bgHex: options.bgHex || '#111521',
          fgHex: options.fgHex || '#f2f5fc',
          glowColorHex: options.glowColorHex,
          shape: options.iconShape ?? 'shape-rounded',
        });
        for (const entry of fancyEntries) {
          innerZip.file(entry.path, entry.data);
        }
      } catch {
        // Non-fatal: continue building MTZ archive
      }
    }

    onProgress?.('Упаковка архива иконок...');
    await yieldToUi();
    return innerZip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
      compressionOptions: { level: 1 },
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

      // Skip template wallpaper files being replaced
      if (includeHomeWp && /^wallpaper\/default_wallpaper\.(jpg|jpeg|png|webp)$/.test(lower)) {
        continue;
      }
      if (includeLockWp && /^wallpaper\/default_lock_wallpaper\.(jpg|jpeg|png|webp)$/.test(lower)) {
        continue;
      }

      if (lower === 'description.xml') {
        hasDescription = true;
        let descXml = await entryObj.async('string');
        if (titleTrim) {
          descXml = upsertXmlTag(descXml, 'title', titleTrim);
        }
        if (authorTrim) {
          descXml = upsertXmlTag(descXml, 'author', authorTrim);
        }
        if (designerTrim) {
          descXml = upsertXmlTag(descXml, 'designer', designerTrim);
        }
        outerZip.file(entryName, descXml);
        continue;
      }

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

  if (wallpaperJpegBytes) {
    if (includeHomeWp) {
      outerZip.file('wallpaper/default_wallpaper.jpg', wallpaperJpegBytes);
    }
    if (includeLockWp) {
      outerZip.file('wallpaper/default_lock_wallpaper.jpg', wallpaperJpegBytes);
    }
  }

  if (!hasDescription) {
    const finalTitle = escapeXml(titleTrim || 'Recolored Icons');
    const finalAuthor = escapeXml(authorTrim || 'Icon Palette Studio');
    const finalDesigner = escapeXml(designerTrim || authorTrim || 'Icon Palette Studio');
    const descXml = [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<MIUI-Theme>',
      `  <title>${finalTitle}</title>`,
      `  <designer>${finalDesigner}</designer>`,
      `  <author>${finalAuthor}</author>`,
      '  <version>1.0</version>',
      '  <uiVersion>15</uiVersion>',
      '</MIUI-Theme>',
    ].join('\n');
    outerZip.file('description.xml', descXml);
  }

  // Generate crisp preview/preview_icons.jpg cover collage for Xiaomi Themes app
  if (items.length > 0) {
    try {
      onProgress?.('Генерация обложки preview_icons.jpg...');
      await yieldToUi();
      const coverBytes = await generateMtzPreviewCoverBytes(items, {
        title: titleTrim || 'Recolored Icons',
        bgHex: options?.bgHex,
        fgHex: options?.fgHex,
        shape: options?.iconShape ?? 'shape-rounded',
        wallpaperBlob: options?.wallpaperBlob,
      });
      outerZip.file('preview/preview_icons.jpg', coverBytes);
      outerZip.file('preview/preview_icons_0.jpg', coverBytes);
    } catch {
      // Non-fatal: continue exporting MTZ even if cover collage fails
    }
  }

  onProgress?.('Сохранение файла MTZ...');
  await yieldToUi();
  return outerZip.generateAsync({
    type: 'blob',
    compression: 'STORE',
  });
}
