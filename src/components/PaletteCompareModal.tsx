import React, { useEffect, useRef, useState } from 'react';
import type { IconItem, IconShape, PaletteSpec, PresetPalette } from '../types/icon';
import { hexToRgb, recolorItemPixels } from '../utils/recolorEngine';
import { generateHarmonyPalette } from '../utils/studioTools';

interface PaletteCompareModalProps {
  open: boolean;
  previewItem: IconItem | null;
  shape: IconShape;
  currentSpec: PaletteSpec;
  currentBgHex: string;
  currentFgHex: string;
  currentGlowHex: string;
  onApplyPalette: (preset: PresetPalette) => void;
  onClose: () => void;
}

const COMPARE_SEED_PRESETS: PresetPalette[] = [
  {
    label: 'Графит + сталь',
    bg: '#151820',
    fg: '#e8edf7',
    glow: {
      enabled: true,
      color: '#64748b',
      position: 'bottom',
      intensity: 62,
      radius: 86,
      symbolGlow: 14,
      rimGlow: 16,
      softness: 74,
      blend: 'screen',
    },
  },
  {
    label: 'Изумруд',
    bg: '#0a1816',
    fg: '#ebfbf7',
    glow: {
      enabled: true,
      color: '#10b981',
      useSecondColor: true,
      secondColor: '#06b6d4',
      position: 'sides',
      intensity: 74,
      radius: 90,
      symbolGlow: 16,
      rimGlow: 18,
      softness: 72,
      blend: 'screen',
    },
  },
  {
    label: 'Светлый опал',
    bg: '#eef1f6',
    fg: '#1b202b',
    glow: {
      enabled: true,
      color: '#60a5fa',
      useSecondColor: true,
      secondColor: '#f472b6',
      position: 'corners',
      intensity: 52,
      radius: 98,
      symbolGlow: 10,
      rimGlow: 16,
      softness: 80,
      blend: 'normal',
    },
  },
];

function buildVariantSpec(base: PaletteSpec, preset: PresetPalette): PaletteSpec {
  const g = preset.glow;
  return {
    ...base,
    dstBg: hexToRgb(preset.bg),
    dstFg: hexToRgb(preset.fg),
    glow: g
      ? {
          ...base.glow,
          enabled: g.enabled,
          color: hexToRgb(g.color),
          position: g.position ?? base.glow.position,
          intensity: g.intensity ?? base.glow.intensity,
          radius: g.radius ?? base.glow.radius,
          symbolGlow: g.symbolGlow ?? base.glow.symbolGlow,
          rimGlow: g.rimGlow ?? base.glow.rimGlow,
          useSecondColor: g.useSecondColor ?? false,
          secondColor: hexToRgb(g.secondColor ?? g.color),
          softness: g.softness ?? 72,
          blend: g.blend ?? 'screen',
        }
      : { ...base.glow, enabled: false },
  };
}

const CompareSlotCanvas: React.FC<{
  item: IconItem | null;
  spec: PaletteSpec;
}> = ({ item, spec }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !item) return;
    const w = item.width || 128;
    const h = item.height || 128;
    canvas.width = w;
    canvas.height = h;
    const scratch: IconItem = {
      ...item,
      dstImageData: null,
      dst32: null,
      recoloredCanvas: null,
      recoloredDataUrl: null,
      excluded: false,
      customColorApplied: false,
      canvasDirty: true,
      previewDirty: true,
    };
    recolorItemPixels(scratch, spec, true);
    const ctx = canvas.getContext('2d');
    if (ctx && scratch.dstImageData) {
      ctx.putImageData(scratch.dstImageData, 0, 0);
    }
  }, [item, spec]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
    />
  );
};

export const PaletteCompareModal: React.FC<PaletteCompareModalProps> = ({
  open,
  previewItem,
  shape,
  currentSpec,
  currentBgHex,
  currentFgHex,
  currentGlowHex,
  onApplyPalette,
  onClose,
}) => {
  const [variants, setVariants] = useState<PresetPalette[]>(COMPARE_SEED_PRESETS);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const shuffleSlot = (idx: number) => {
    setVariants((prev) => {
      const next = [...prev];
      const v = generateHarmonyPalette(currentGlowHex || currentBgHex, 'random');
      next[idx] = { ...v, label: `Вариант ${idx + 2}` };
      return next;
    });
  };

  const shuffleAll = () => {
    setVariants([
      { ...generateHarmonyPalette(currentGlowHex || currentBgHex, 'complementary'), label: 'Комплементарная' },
      { ...generateHarmonyPalette(currentGlowHex || currentBgHex, 'analogous'), label: 'Родственная' },
      { ...generateHarmonyPalette(currentGlowHex || currentBgHex, 'random'), label: 'Случайная' },
    ]);
  };

  return (
    <div
      className={`modal${open ? ' open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal={open ? 'true' : 'false'}
      aria-labelledby="comparePalTitle"
    >
      <div className="modal-box modal-box-wide">
        <div className="modal-header-row">
          <div style={{ minWidth: 0 }}>
            <strong id="comparePalTitle" className="modal-title-text">
              Сравнение 4 палитр (2×2)
            </strong>
            <div className="sub">
              {previewItem
                ? `Иконка: ${previewItem.name} · нажмите «Выбрать», чтобы применить палитру`
                : 'Загрузите иконки или демо-набор, чтобы сравнить стили'}
            </div>
          </div>
          <div className="btn-row">
            <button type="button" className="ui-pill" onClick={shuffleAll}>
              Новые варианты
            </button>
            <button type="button" onClick={onClose}>
              Закрыть
            </button>
          </div>
        </div>

        <div className="palette-compare-grid">
          <div className="palette-compare-card is-current">
            <div className="palette-compare-head">
              <strong>Текущая</strong>
              <span className="sub" style={{ marginTop: 0 }}>
                {currentBgHex} / {currentFgHex}
              </span>
            </div>
            <div className={`palette-compare-stage bg-checker ${shape}`}>
              {open && previewItem ? (
                <div className="icon-thumb-wrap" style={{ width: 92, height: 92, background: 'transparent' }}>
                  <CompareSlotCanvas item={previewItem} spec={currentSpec} />
                </div>
              ) : (
                <span className="sub">Нет иконки</span>
              )}
            </div>
            <div className="sub" style={{ marginTop: 6 }}>Активна сейчас</div>
          </div>

          {variants.map((variant, idx) => {
            const vSpec = buildVariantSpec(currentSpec, variant);
            return (
              <div key={`var-${idx}`} className="palette-compare-card">
                <div className="palette-compare-head">
                  <strong>{variant.label}</strong>
                  <span className="sub" style={{ marginTop: 0 }}>
                    {variant.bg} / {variant.fg}
                  </span>
                </div>
                <div className={`palette-compare-stage bg-checker ${shape}`}>
                  {open && previewItem ? (
                    <div className="icon-thumb-wrap" style={{ width: 92, height: 92, background: 'transparent' }}>
                      <CompareSlotCanvas item={previewItem} spec={vSpec} />
                    </div>
                  ) : (
                    <span className="sub">Нет иконки</span>
                  )}
                </div>
                <div className="btn-row" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="ui-pill primary"
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => {
                      onApplyPalette(variant);
                      onClose();
                    }}
                  >
                    Выбрать
                  </button>
                  <button
                    type="button"
                    className="ui-pill"
                    onClick={() => shuffleSlot(idx)}
                  >
                    Ещё
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
