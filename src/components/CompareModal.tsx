import React, { useEffect } from 'react';
import type { GridBg, IconItem } from '../types/icon';
import { getOriginalDataUrl, getRecoloredDataUrl } from '../utils/recolorEngine';

interface CompareModalProps {
  item: IconItem | null;
  gridClass: GridBg;
  renderSeq: number;
  onClose: () => void;
  onDelete: (id: string) => void;
  onDownload: (item: IconItem) => void;
}

export const CompareModal: React.FC<CompareModalProps> = ({
  item,
  gridClass,
  renderSeq: _renderSeq,
  onClose,
  onDelete,
  onDownload,
}) => {
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  const beforeSrc = item ? getOriginalDataUrl(item) : '';
  const afterSrc = item ? getRecoloredDataUrl(item) || beforeSrc : '';

  return (
    <div
      className={`modal${item ? ' open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal={item ? 'true' : 'false'}
      aria-labelledby="modalTitle"
    >
      <div className="modal-box">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <strong id="modalTitle">{item ? item.name : 'Иконка'}</strong>
          <button type="button" onClick={onClose}>
            Закрыть
          </button>
        </div>

        <div className="compare-row">
          <div className="compare-box">
            <div className="sub" style={{ marginBottom: 8 }}>
              До
            </div>
            {item && <img src={beforeSrc} alt="До" className={gridClass} />}
          </div>
          <div className="compare-box">
            <div className="sub" style={{ marginBottom: 8 }}>
              После
            </div>
            {item && <img src={afterSrc} alt="После" className={gridClass} />}
          </div>
        </div>

        <div className="btn-row" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="danger-btn"
            onClick={() => {
              if (item) onDelete(item.id);
            }}
          >
            Удалить иконку
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (item) onDownload(item);
            }}
          >
            Скачать иконку
          </button>
        </div>
      </div>
    </div>
  );
};
