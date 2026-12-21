import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GridBg, IconItem, IconShape } from '../types/icon';
import { getItemSpecKey, isIconCustomLocked } from '../utils/recolorEngine';

interface IconThumbCardProps {
  item: IconItem;
  index: number;
  renderSeq: number;
  gridClass: GridBg;
  observer: IntersectionObserver | null;
  onVisibilityChange: (id: string, visible: boolean) => void;
  onEnsureItemRecolored: (item: IconItem) => void;
  onOpenCompare: () => void;
  onDelete: () => void;
}

const IconThumbCard: React.FC<IconThumbCardProps> = ({
  item,
  index,
  renderSeq,
  gridClass,
  observer,
  onVisibilityChange,
  onEnsureItemRecolored,
  onOpenCompare,
  onDelete,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const drawnSpecKeyRef = useRef<string | undefined>(undefined);
  const [isVisible, setIsVisible] = useState(
    () => typeof IntersectionObserver === 'undefined' || index < 24
  );

  useEffect(() => {
    const el = cardRef.current;
    if (!el || !observer) {
      onVisibilityChange(item.id, true);
      return () => {
        onVisibilityChange(item.id, false);
      };
    }

    const handleIntersect = (visible: boolean) => {
      onVisibilityChange(item.id, visible);
      setIsVisible(visible);
    };

    const target = el as HTMLDivElement & {
      __onVisChange?: (visible: boolean) => void;
    };
    target.__onVisChange = handleIntersect;
    observer.observe(el);

    return () => {
      delete target.__onVisChange;
      observer.unobserve(el);
      onVisibilityChange(item.id, false);
    };
  }, [item.id, observer, onVisibilityChange]);

  useEffect(() => {
    if (!isVisible) return;
    onEnsureItemRecolored(item);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const tw = item.width || 128;
    const th = item.height || 128;
    let sizeChanged = false;
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
      sizeChanged = true;
    }
    const specKey = getItemSpecKey(item);
    if (!sizeChanged && !item.previewDirty && specKey && drawnSpecKeyRef.current === specKey) {
      return;
    }

    let ctx = ctxRef.current;
    if (!ctx) {
      ctx = canvas.getContext('2d');
      ctxRef.current = ctx;
    }
    if (!ctx) return;

    if (item.dstImageData) {
      ctx.putImageData(item.dstImageData, 0, 0);
      item.previewDirty = false;
      drawnSpecKeyRef.current = specKey;
    } else {
      ctx.drawImage(item.canvas, 0, 0);
      drawnSpecKeyRef.current = undefined;
    }
  }, [item, renderSeq, isVisible, onEnsureItemRecolored]);

  return (
    <div
      ref={cardRef}
      className="icon-card"
      style={{
        animationDelay: `${Math.min(index * 10, 140)}ms`,
      }}
      onClick={onOpenCompare}
    >
      <button
        type="button"
        className="icon-del-btn"
        title="Удалить иконку"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
      >
        ×
      </button>
      <div className={`icon-thumb-wrap ${gridClass}`}>
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
        />
      </div>
      <div className="icon-name" title={item.name}>
        {item.name}
        {isIconCustomLocked(item) ? ' · фото' : ''}
      </div>
    </div>
  );
};

interface IconGridPanelProps {
  items: IconItem[];
  renderSeq: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  shape: IconShape;
  onShapeChange: (shape: IconShape) => void;
  gridClass: GridBg;
  onGridClassChange: (bg: GridBg) => void;
  onClearAll: () => void;
  onDeleteById: (id: string) => void;
  onOpenCompare: (id: string) => void;
  onOpenBatchPhoto: () => void;
  onVisibleIdsRef: React.MutableRefObject<Set<string>>;
  onEnsureItemRecolored: (item: IconItem) => void;
}

export const IconGridPanel: React.FC<IconGridPanelProps> = ({
  items,
  renderSeq,
  searchQuery,
  onSearchChange,
  shape,
  onShapeChange,
  gridClass,
  onGridClassChange,
  onClearAll,
  onDeleteById,
  onOpenCompare,
  onOpenBatchPhoto,
  onVisibleIdsRef,
  onEnsureItemRecolored,
}) => {
  const [observer, setObserver] = useState<IntersectionObserver | null>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          const el = entry.target as HTMLDivElement & {
            __onVisChange?: (visible: boolean) => void;
          };
          el.__onVisChange?.(entry.isIntersecting);
        }
      },
      { rootMargin: '250px 0px' }
    );
    setObserver(io);
    return () => {
      io.disconnect();
    };
  }, []);

  const handleVisibilityChange = useCallback(
    (id: string, visible: boolean) => {
      if (visible) {
        onVisibleIdsRef.current.add(id);
      } else {
        onVisibleIdsRef.current.delete(id);
      }
    },
    [onVisibleIdsRef]
  );

  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? items.filter((item) => item.name.toLowerCase().includes(q))
    : items;

  return (
    <section className="card">
      <div className="toolbar">
        <div
          style={{
            display: 'flex',
            gap: 8,
            alignItems: 'center',
            flexWrap: 'wrap',
            flex: 1,
          }}
        >
          <input
            type="text"
            placeholder="Поиск по имени иконки..."
            style={{ maxWidth: 240 }}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          <span className="sub">Иконок: {items.length}</span>
          <button
            type="button"
            style={{ padding: '5px 10px', fontSize: 12 }}
            disabled={items.length === 0}
            onClick={onOpenBatchPhoto}
          >
            Фото на все
          </button>
          <button
            type="button"
            className="danger-btn"
            style={{ padding: '5px 10px', fontSize: 12 }}
            onClick={onClearAll}
          >
            Очистить всё
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 6,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <span className="sub">Форма:</span>
          <button
            type="button"
            className={`ui-pill${shape === 'shape-rounded' ? ' active' : ''}`}
            onClick={() => onShapeChange('shape-rounded')}
          >
            Скругл.
          </button>
          <button
            type="button"
            className={`ui-pill${shape === 'shape-circle' ? ' active' : ''}`}
            onClick={() => onShapeChange('shape-circle')}
          >
            Круг
          </button>
          <button
            type="button"
            className={`ui-pill${shape === 'shape-square' ? ' active' : ''}`}
            onClick={() => onShapeChange('shape-square')}
          >
            Квадрат
          </button>

          <span className="sub" style={{ marginLeft: 4 }}>
            Фон:
          </span>
          <button
            type="button"
            className={`ui-pill${gridClass === 'bg-checker' ? ' active' : ''}`}
            onClick={() => onGridClassChange('bg-checker')}
          >
            Сетка
          </button>
          <button
            type="button"
            className={`ui-pill${gridClass === 'bg-dark' ? ' active' : ''}`}
            onClick={() => onGridClassChange('bg-dark')}
          >
            Тёмный
          </button>
          <button
            type="button"
            className={`ui-pill${gridClass === 'bg-light' ? ' active' : ''}`}
            onClick={() => onGridClassChange('bg-light')}
          >
            Светлый
          </button>
        </div>
      </div>

      <div className={`grid ${shape}`}>
        {filtered.length === 0 ? (
          <div className="empty-grid-msg">
            {items.length === 0
              ? 'Загрузите PNG, ZIP или MTZ-архив, или нажмите «Загрузить демо-иконки» слева.'
              : 'По вашему запросу иконки не найдены.'}
          </div>
        ) : (
          filtered.map((item, idx) => (
            <IconThumbCard
              key={item.id}
              item={item}
              index={idx}
              renderSeq={renderSeq}
              gridClass={gridClass}
              observer={observer}
              onVisibilityChange={handleVisibilityChange}
              onEnsureItemRecolored={onEnsureItemRecolored}
              onOpenCompare={() => onOpenCompare(item.id)}
              onDelete={() => onDeleteById(item.id)}
            />
          ))
        )}
      </div>
    </section>
  );
};
