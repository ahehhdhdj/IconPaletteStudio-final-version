import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GridBg, IconItem, IconShape } from '../types/icon';
import { getItemSpecKey, hasOriginalIconBackup, isIconCustomLocked } from '../utils/recolorEngine';

type GridFilterMode = 'all' | 'modified' | 'photo' | 'excluded';
type GridSortMode = 'default' | 'name' | 'modified';

interface IconThumbCardProps {
  item: IconItem;
  index: number;
  renderSeq: number;
  gridClass: GridBg;
  selectMode: boolean;
  isSelected: boolean;
  observer: IntersectionObserver | null;
  onVisibilityChange: (id: string, visible: boolean) => void;
  onEnsureItemRecolored: (item: IconItem) => void;
  onCardClick: () => void;
  onDelete: () => void;
}

const IconThumbCard: React.FC<IconThumbCardProps> = ({
  item,
  index,
  renderSeq,
  gridClass,
  selectMode,
  isSelected,
  observer,
  onVisibilityChange,
  onEnsureItemRecolored,
  onCardClick,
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
    const specKey = `${getItemSpecKey(item) || ''}|ex:${item.excluded ? 1 : 0}`;
    if (!sizeChanged && !item.previewDirty && drawnSpecKeyRef.current === specKey) {
      return;
    }

    let ctx = ctxRef.current;
    if (!ctx) {
      ctx = canvas.getContext('2d');
      ctxRef.current = ctx;
    }
    if (!ctx) return;

    if (item.excluded) {
      ctx.clearRect(0, 0, tw, th);
      ctx.drawImage(item.canvas, 0, 0);
      item.previewDirty = false;
      drawnSpecKeyRef.current = specKey;
    } else if (item.dstImageData) {
      ctx.putImageData(item.dstImageData, 0, 0);
      item.previewDirty = false;
      drawnSpecKeyRef.current = specKey;
    } else {
      ctx.clearRect(0, 0, tw, th);
      ctx.drawImage(item.canvas, 0, 0);
      drawnSpecKeyRef.current = undefined;
    }
  }, [item, item.excluded, renderSeq, isVisible, onEnsureItemRecolored]);

  const badge = item.excluded
    ? 'MTZ orig'
    : isIconCustomLocked(item)
      ? 'фото'
      : item.customColorApplied
        ? 'свой'
        : null;

  return (
    <div
      ref={cardRef}
      className={`icon-card${isSelected ? ' is-selected' : ''}${item.excluded ? ' is-excluded' : ''}`}
      style={{
        animationDelay: `${Math.min(index * 8, 120)}ms`,
      }}
      onClick={onCardClick}
    >
      {selectMode ? (
        <span
          className={`icon-select-check${isSelected ? ' checked' : ''}`}
          aria-hidden="true"
        >
          {isSelected ? '✓' : ''}
        </span>
      ) : (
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
      )}
      {badge && <span className="icon-card-badge">{badge}</span>}
      <div className={`icon-thumb-wrap ${gridClass}`}>
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
        />
      </div>
      <div className="icon-name" title={item.name}>
        {item.name}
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
  onOpenDesktopPreview: () => void;
  onOpenIconGenerator: () => void;
  onBulkRecolor: (ids: string[]) => void;
  onBulkSetExcluded: (ids: string[], excluded: boolean) => void;
  onBulkReset: (ids: string[]) => void;
  onBulkDelete: (ids: string[]) => void;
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
  onOpenDesktopPreview,
  onOpenIconGenerator,
  onBulkRecolor,
  onBulkSetExcluded,
  onBulkReset,
  onBulkDelete,
  onVisibleIdsRef,
  onEnsureItemRecolored,
}) => {
  const [observer, setObserver] = useState<IntersectionObserver | null>(null);
  const [filterMode, setFilterMode] = useState<GridFilterMode>('all');
  const [sortMode, setSortMode] = useState<GridSortMode>('default');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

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

  // Prune stale selected IDs when items change
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(items.map((x) => x.id));
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (valid.has(id)) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
  }, [items]);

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

  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const counts = useMemo(() => {
    let photo = 0;
    let excluded = 0;
    let modified = 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const isPhoto = isIconCustomLocked(it) || hasOriginalIconBackup(it);
      if (isPhoto) photo++;
      if (it.excluded) excluded++;
      if (isPhoto || it.customColorApplied || it.excluded) modified++;
    }
    return { photo, excluded, modified };
  }, [items, renderSeq]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (q && !item.name.toLowerCase().includes(q)) return false;
      if (filterMode === 'photo') {
        return isIconCustomLocked(item) || hasOriginalIconBackup(item);
      }
      if (filterMode === 'excluded') {
        return Boolean(item.excluded);
      }
      if (filterMode === 'modified') {
        return (
          isIconCustomLocked(item) ||
          hasOriginalIconBackup(item) ||
          Boolean(item.customColorApplied) ||
          Boolean(item.excluded)
        );
      }
      return true;
    });
    if (sortMode === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortMode === 'modified') {
      return [...list].sort((a, b) => {
        const am =
          isIconCustomLocked(a) || a.customColorApplied || a.excluded ? 1 : 0;
        const bm =
          isIconCustomLocked(b) || b.customColorApplied || b.excluded ? 1 : 0;
        return bm - am || a.name.localeCompare(b.name);
      });
    }
    return list;
  }, [items, searchQuery, filterMode, sortMode, renderSeq]);

  const selectedArray = useMemo(() => Array.from(selectedIds), [selectedIds]);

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
            placeholder="Поиск по имени пакета..."
            style={{ maxWidth: 220 }}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as GridSortMode)}
            style={{ width: 'auto', minWidth: 132 }}
            aria-label="Сортировка иконок"
          >
            <option value="default">По порядку</option>
            <option value="name">По имени (A–Z)</option>
            <option value="modified">Изменённые сверху</option>
          </select>
          <span className="sub">
            {filtered.length !== items.length
              ? `Показано: ${filtered.length} / ${items.length}`
              : `Иконок: ${items.length}`}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 6,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="ui-pill"
            onClick={onOpenIconGenerator}
          >
            + Создать
          </button>
          <button
            type="button"
            className="ui-pill"
            disabled={items.length === 0}
            onClick={onOpenDesktopPreview}
          >
            Рабочий стол
          </button>
          <button
            type="button"
            className={`ui-pill${selectMode ? ' active' : ''}`}
            disabled={items.length === 0}
            onClick={() => {
              setSelectMode((v) => {
                if (v) setSelectedIds(new Set());
                return !v;
              });
            }}
          >
            {selectMode ? 'Готово' : 'Выбрать'}
          </button>
          <button
            type="button"
            className="ui-pill"
            disabled={items.length === 0}
            onClick={onOpenBatchPhoto}
          >
            Фото на все
          </button>
          <button
            type="button"
            className="ui-pill danger-btn"
            onClick={onClearAll}
          >
            Очистить всё
          </button>
        </div>
      </div>

      <div className="grid-meta-bar">
        <div className="grid-filter-chips" role="group" aria-label="Фильтр иконок">
          <button
            type="button"
            className={`ui-pill${filterMode === 'all' ? ' active' : ''}`}
            onClick={() => setFilterMode('all')}
          >
            Все ({items.length})
          </button>
          <button
            type="button"
            className={`ui-pill${filterMode === 'modified' ? ' active' : ''}`}
            onClick={() => setFilterMode('modified')}
          >
            Изм. ({counts.modified})
          </button>
          <button
            type="button"
            className={`ui-pill${filterMode === 'photo' ? ' active' : ''}`}
            onClick={() => setFilterMode('photo')}
          >
            Фото ({counts.photo})
          </button>
          <button
            type="button"
            className={`ui-pill${filterMode === 'excluded' ? ' active' : ''}`}
            onClick={() => setFilterMode('excluded')}
          >
            Искл. MTZ ({counts.excluded})
          </button>
        </div>

        <div className="grid-view-pills">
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
            Тёмн.
          </button>
          <button
            type="button"
            className={`ui-pill${gridClass === 'bg-light' ? ' active' : ''}`}
            onClick={() => onGridClassChange('bg-light')}
          >
            Светл.
          </button>
        </div>
      </div>

      {selectMode && (
        <div className="bulk-select-bar">
          <span className="bulk-select-count">
            Выбрано: {selectedIds.size}
          </span>
          <div className="btn-row">
            <button
              type="button"
              className="ui-pill"
              onClick={() => setSelectedIds(new Set(filtered.map((x) => x.id)))}
            >
              Все видимые
            </button>
            <button
              type="button"
              className="ui-pill"
              disabled={selectedIds.size === 0}
              onClick={() => setSelectedIds(new Set())}
            >
              Снять
            </button>
            <button
              type="button"
              className="ui-pill primary"
              disabled={selectedIds.size === 0}
              onClick={() => onBulkRecolor(selectedArray)}
            >
              Покрасить в палитру
            </button>
            <button
              type="button"
              className="ui-pill"
              disabled={selectedIds.size === 0}
              onClick={() => onBulkSetExcluded(selectedArray, true)}
            >
              В искл. MTZ
            </button>
            <button
              type="button"
              className="ui-pill"
              disabled={selectedIds.size === 0}
              onClick={() => onBulkSetExcluded(selectedArray, false)}
            >
              Вернуть в MTZ
            </button>
            <button
              type="button"
              className="ui-pill"
              disabled={selectedIds.size === 0}
              onClick={() => onBulkReset(selectedArray)}
            >
              Сброс
            </button>
            <button
              type="button"
              className="ui-pill danger-btn"
              disabled={selectedIds.size === 0}
              onClick={() => {
                onBulkDelete(selectedArray);
                setSelectedIds(new Set());
              }}
            >
              Удалить
            </button>
          </div>
        </div>
      )}

      <div className={`grid ${shape}`}>
        {filtered.length === 0 ? (
          <div className="empty-grid-msg">
            {items.length === 0
              ? 'Загрузите PNG, ZIP или MTZ-архив, или нажмите «Загрузить демо-иконки» слева.'
              : 'По вашему запросу или фильтру иконки не найдены.'}
          </div>
        ) : (
          filtered.map((item, idx) => (
            <IconThumbCard
              key={item.id}
              item={item}
              index={idx}
              renderSeq={renderSeq}
              gridClass={gridClass}
              selectMode={selectMode}
              isSelected={selectedIds.has(item.id)}
              observer={observer}
              onVisibilityChange={handleVisibilityChange}
              onEnsureItemRecolored={onEnsureItemRecolored}
              onCardClick={() =>
                selectMode ? toggleSelected(item.id) : onOpenCompare(item.id)
              }
              onDelete={() => onDeleteById(item.id)}
            />
          ))
        )}
      </div>
    </section>
  );
};
