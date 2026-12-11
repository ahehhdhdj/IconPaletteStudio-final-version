import React, { useEffect, useRef } from 'react';
import type { GridBg, IconItem, IconShape } from '../types/icon';

interface IconThumbCardProps {
  item: IconItem;
  index: number;
  renderSeq: number;
  gridClass: GridBg;
  onOpenCompare: () => void;
  onDelete: () => void;
}

const IconThumbCard: React.FC<IconThumbCardProps> = ({
  item,
  index,
  renderSeq,
  gridClass,
  onOpenCompare,
  onDelete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const tw = item.width || 128;
    const th = item.height || 128;
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (item.dstImageData) {
      ctx.putImageData(item.dstImageData, 0, 0);
    } else {
      ctx.drawImage(item.canvas, 0, 0);
    }
  }, [item, renderSeq]);

  return (
    <div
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
}) => {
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
              onOpenCompare={() => onOpenCompare(item.id)}
              onDelete={() => onDeleteById(item.id)}
            />
          ))
        )}
      </div>
    </section>
  );
};
