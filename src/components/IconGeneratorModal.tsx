import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { IconShape, PaletteSpec } from '../types/icon';
import {
  createGeneratedIconBlob,
  deriveShortLabelFromPackage,
  normalizePackageFileName,
  type GeneratedGlyph,
} from '../utils/studioTools';
import { createIconItemFromBlob, recolorItemPixels } from '../utils/recolorEngine';

interface IconGeneratorModalProps {
  open: boolean;
  shape: IconShape;
  liveSpec: PaletteSpec;
  onAddGenerated: (blobs: Array<{ name: string; blob: Blob }>) => Promise<void>;
  onClose: () => void;
}

const GLYPH_OPTIONS: ReadonlyArray<{ id: GeneratedGlyph; label: string }> = [
  { id: 'letter', label: 'Буква' },
  { id: 'star', label: 'Звезда' },
  { id: 'bolt', label: 'Молния' },
  { id: 'shield', label: 'Щит' },
  { id: 'heart', label: 'Сердце' },
  { id: 'folder', label: 'Папка' },
  { id: 'mail', label: 'Почта' },
  { id: 'globe', label: 'Глобус' },
  { id: 'music', label: 'Музыка' },
  { id: 'camera', label: 'Камера' },
  { id: 'chat', label: 'Чат' },
];

export const IconGeneratorModal: React.FC<IconGeneratorModalProps> = ({
  open,
  shape,
  liveSpec,
  onAddGenerated,
  onClose,
}) => {
  const [packagesText, setPackagesText] = useState('com.example.app');
  const [customLetter, setCustomLetter] = useState('');
  const [glyph, setGlyph] = useState<GeneratedGlyph>('letter');
  const [size, setSize] = useState<192 | 256 | 512>(256);
  const [busy, setBusy] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const parsedNames = useMemo(() => {
    const lines = packagesText
      .split(/[\n,;]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    return lines.length ? lines.slice(0, 40) : [];
  }, [packagesText]);

  const previewLabel = useMemo(() => {
    if (customLetter.trim()) return customLetter.trim().slice(0, 2).toUpperCase();
    return deriveShortLabelFromPackage(parsedNames[0] || 'A');
  }, [customLetter, parsedNames]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    (async () => {
      const blob = await createGeneratedIconBlob({
        label: previewLabel,
        glyph,
        size: 192,
      });
      if (!active) return;
      const item = await createIconItemFromBlob('preview.png', blob);
      if (!active) return;
      recolorItemPixels(item, liveSpec, true);
      const canvas = previewCanvasRef.current;
      if (!canvas || !item.dstImageData) return;
      canvas.width = item.width;
      canvas.height = item.height;
      const ctx = canvas.getContext('2d');
      ctx?.putImageData(item.dstImageData, 0, 0);
    })();
    return () => {
      active = false;
    };
  }, [open, previewLabel, glyph, liveSpec]);

  const handleGenerate = async () => {
    if (!parsedNames.length || busy) return;
    setBusy(true);
    try {
      const out: Array<{ name: string; blob: Blob }> = [];
      for (const rawPkg of parsedNames) {
        const label =
          parsedNames.length === 1 && customLetter.trim()
            ? customLetter.trim().slice(0, 2).toUpperCase()
            : deriveShortLabelFromPackage(rawPkg);
        const blob = await createGeneratedIconBlob({ label, glyph, size });
        out.push({ name: normalizePackageFileName(rawPkg), blob });
      }
      await onAddGenerated(out);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`modal${open ? ' open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal={open ? 'true' : 'false'}
      aria-labelledby="iconGenTitle"
    >
      <div className="modal-box">
        <div className="modal-header-row">
          <div style={{ minWidth: 0 }}>
            <strong id="iconGenTitle" className="modal-title-text">
              Генератор недостающих иконок
            </strong>
            <div className="sub">
              Создаёт иконки по имени пакета сразу в вашей текущей палитре
            </div>
          </div>
          <button type="button" onClick={onClose}>
            Закрыть
          </button>
        </div>

        <div className="gen-preview-row">
          <div className={`icon-thumb-wrap bg-checker gen-preview-frame ${shape}`}>
            <canvas
              ref={previewCanvasRef}
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="sub" style={{ marginTop: 0, marginBottom: 4 }}>
              Имена пакетов (по одному на строку, до 40 шт.)
            </div>
            <textarea
              className="transfer-textarea"
              rows={3}
              value={packagesText}
              onChange={(e) => setPackagesText(e.target.value)}
              placeholder={'com.example.bank\ncom.myapp.notes'}
            />
          </div>
        </div>

        {glyph === 'letter' && (
          <div className="color-box" style={{ marginTop: 12 }}>
            <div className="color-top" style={{ marginBottom: 6 }}>
              <span>Буква / символы (для одной иконки)</span>
            </div>
            <input
              type="text"
              maxLength={2}
              value={customLetter}
              onChange={(e) => setCustomLetter(e.target.value)}
              placeholder={`Авто: ${deriveShortLabelFromPackage(parsedNames[0] || 'A')}`}
            />
          </div>
        )}

        <div className="color-box" style={{ marginTop: 12 }}>
          <div className="color-top" style={{ marginBottom: 8 }}>
            <span>Значок внутри</span>
          </div>
          <div className="gen-glyph-grid">
            {GLYPH_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`ui-pill${glyph === opt.id ? ' active' : ''}`}
                onClick={() => setGlyph(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="color-box" style={{ marginTop: 12 }}>
          <div className="color-top" style={{ marginBottom: 6 }}>
            <span>Размер файла</span>
          </div>
          <div className="segmented-control">
            {([192, 256, 512] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                className={`seg-btn${size === sz ? ' active' : ''}`}
                onClick={() => setSize(sz)}
              >
                {sz} px
              </button>
            ))}
          </div>
        </div>

        <div className="btn-row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
          <button type="button" onClick={onClose}>
            Отмена
          </button>
          <button
            type="button"
            className="primary"
            disabled={!parsedNames.length || busy}
            onClick={handleGenerate}
          >
            {busy
              ? 'Создание...'
              : parsedNames.length > 1
                ? `Создать ${parsedNames.length} иконок`
                : 'Добавить в пак'}
          </button>
        </div>
      </div>
    </div>
  );
};
