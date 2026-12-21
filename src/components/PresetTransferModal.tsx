import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  copyTextSafely,
  encodePresetCode,
  parsePresetTransferInput,
  serializePresetJson,
  type PresetTransferPayload,
} from '../utils/presetTransfer';
import { deliverFile } from '../utils/recolorEngine';

interface PresetTransferModalProps {
  open: boolean;
  currentPayload: PresetTransferPayload;
  totalIcons: number;
  onImportToPreview: (payload: PresetTransferPayload) => void;
  onImportToAll: (payload: PresetTransferPayload) => void;
  onClose: () => void;
}

type TransferTab = 'export' | 'import';

export const PresetTransferModal: React.FC<PresetTransferModalProps> = ({
  open,
  currentPayload,
  totalIcons,
  onImportToPreview,
  onImportToAll,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<TransferTab>('export');
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState('');
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    if (!open) return;
    setFeedback('');
    setErrorText('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const jsonString = useMemo(() => serializePresetJson(currentPayload), [currentPayload]);
  const shareCode = useMemo(() => encodePresetCode(currentPayload), [currentPayload]);

  const parsedImport = useMemo(() => {
    if (!importText.trim()) return null;
    return parsePresetTransferInput(importText);
  }, [importText]);

  const handleCopyCode = async () => {
    const ok = await copyTextSafely(shareCode);
    setErrorText('');
    setFeedback(ok ? 'Код IPS1 скопирован — можно вставить в mtztohwt' : 'Не удалось скопировать');
  };

  const handleCopyJson = async () => {
    const ok = await copyTextSafely(jsonString);
    setErrorText('');
    setFeedback(ok ? 'JSON настроек скопирован в буфер обмена' : 'Не удалось скопировать');
  };

  const handleDownloadJson = async () => {
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    await deliverFile('ips_preset.json', 'application/json', blob);
    setErrorText('');
    setFeedback('Файл ips_preset.json сохранён');
  };

  const handleLoadFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setImportText(content);
      setErrorText('');
      setFeedback(`Загружен файл: ${file.name}`);
    };
    reader.onerror = () => {
      setErrorText('Не удалось прочитать файл настроек');
    };
    reader.readAsText(file, 'utf-8');
  };

  const g = currentPayload.glow;

  return (
    <div
      className={`modal${open ? ' open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal={open ? 'true' : 'false'}
      aria-labelledby="presetTransferTitle"
    >
      <div className="modal-box">
        <div className="modal-header-row">
          <div style={{ minWidth: 0 }}>
            <strong id="presetTransferTitle" className="modal-title-text">
              Перенос настроек (mtztohwt)
            </strong>
            <div className="sub">
              Цвета, режим, тени и все параметры Glow / 2-го градиента
            </div>
          </div>
          <button type="button" onClick={onClose}>
            Закрыть
          </button>
        </div>

        <div className="transfer-tabs" role="tablist" aria-label="Режим переноса">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'export'}
            className={`seg-btn${tab === 'export' ? ' active' : ''}`}
            onClick={() => {
              setTab('export');
              setFeedback('');
              setErrorText('');
            }}
          >
            Экспорт (в mtztohwt)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'import'}
            className={`seg-btn${tab === 'import' ? ' active' : ''}`}
            onClick={() => {
              setTab('import');
              setFeedback('');
              setErrorText('');
            }}
          >
            Импорт настроек
          </button>
        </div>

        {tab === 'export' ? (
          <div className="transfer-body">
            <div className="transfer-summary">
              <div className="wp-match-swatches" aria-label="Текущие цвета">
                <span className="wp-match-swatch" style={{ background: currentPayload.bg }} title={currentPayload.bg} />
                <span className="wp-match-swatch" style={{ background: currentPayload.fg }} title={currentPayload.fg} />
                {g.enabled && (
                  <span className="wp-match-swatch" style={{ background: g.color }} title={g.color} />
                )}
                {g.enabled && g.useSecondColor && (
                  <span className="wp-match-swatch" style={{ background: g.secondColor }} title={g.secondColor} />
                )}
              </div>
              <div className="transfer-summary-text">
                {g.enabled
                  ? `Glow: ${g.position}${g.useSecondColor ? ' · дуэт' : ''} · ${g.intensity}%`
                  : 'Без свечения'}
                {` · ${currentPayload.bg.toUpperCase()} / ${currentPayload.fg.toUpperCase()}`}
              </div>
            </div>

            <div className="btn-row">
              <button type="button" className="primary" style={{ flex: 1, justifyContent: 'center' }} onClick={handleCopyCode}>
                Скопировать код (IPS1)
              </button>
              <button type="button" style={{ flex: 1, justifyContent: 'center' }} onClick={handleDownloadJson}>
                Скачать .json
              </button>
            </div>

            <div className="btn-row">
              <button type="button" style={{ width: '100%', justifyContent: 'center' }} onClick={handleCopyJson}>
                Скопировать полный JSON
              </button>
            </div>

            <label className="transfer-field-label" htmlFor="ipsShareCodeBox">
              Короткий код для вставки в mtztohwt
            </label>
            <textarea
              id="ipsShareCodeBox"
              className="transfer-textarea"
              rows={3}
              readOnly
              value={shareCode}
              onFocus={(e) => e.currentTarget.select()}
            />

            {feedback && <div className="transfer-ok">{feedback}</div>}
            {errorText && <div className="wp-match-error">{errorText}</div>}
          </div>
        ) : (
          <div className="transfer-body">
            <div className="btn-row">
              <button
                type="button"
                onClick={() => {
                  if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                    fileInputRef.current.click();
                  }
                }}
              >
                Загрузить .json
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json,text/plain"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleLoadFile(file);
                }}
              />
              {importText && (
                <button
                  type="button"
                  onClick={() => {
                    setImportText('');
                    setFeedback('');
                    setErrorText('');
                  }}
                >
                  Очистить
                </button>
              )}
            </div>

            <label className="transfer-field-label" htmlFor="ipsImportBox">
              Вставьте код IPS1:... или JSON настроек
            </label>
            <textarea
              id="ipsImportBox"
              className="transfer-textarea"
              rows={5}
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                setErrorText('');
                setFeedback('');
              }}
              placeholder='IPS1:... или {"bg":"#070d29","fg":"#eef4ff","glow":{...}}'
            />

            {parsedImport && parsedImport.ok && (
              <div className="transfer-summary">
                <div className="wp-match-swatches">
                  <span className="wp-match-swatch" style={{ background: parsedImport.payload.bg }} />
                  <span className="wp-match-swatch" style={{ background: parsedImport.payload.fg }} />
                  {parsedImport.payload.glow.enabled && (
                    <span className="wp-match-swatch" style={{ background: parsedImport.payload.glow.color }} />
                  )}
                  {parsedImport.payload.glow.enabled && parsedImport.payload.glow.useSecondColor && (
                    <span className="wp-match-swatch" style={{ background: parsedImport.payload.glow.secondColor }} />
                  )}
                </div>
                <div className="transfer-summary-text">
                  Готово: {parsedImport.payload.bg.toUpperCase()} / {parsedImport.payload.fg.toUpperCase()}
                  {parsedImport.payload.glow.enabled
                    ? ` · Glow ${parsedImport.payload.glow.position} (${parsedImport.payload.glow.intensity}%)`
                    : ' · без Glow'}
                </div>
              </div>
            )}

            {parsedImport && !parsedImport.ok && (
              <div className="wp-match-error">{parsedImport.error}</div>
            )}
            {feedback && <div className="transfer-ok">{feedback}</div>}
            {errorText && <div className="wp-match-error">{errorText}</div>}

            <div className="btn-row wp-match-footer" style={{ marginTop: 4 }}>
              <button type="button" onClick={onClose}>
                Отмена
              </button>
              <div className="btn-row">
                <button
                  type="button"
                  disabled={!parsedImport || !parsedImport.ok}
                  onClick={() => {
                    if (!parsedImport?.ok) return;
                    onImportToPreview(parsedImport.payload);
                    onClose();
                  }}
                >
                  В пример
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={!parsedImport || !parsedImport.ok || totalIcons === 0}
                  onClick={() => {
                    if (!parsedImport?.ok) return;
                    onImportToAll(parsedImport.payload);
                    onClose();
                  }}
                >
                  {totalIcons > 0 ? `Окрасить все (${totalIcons})` : 'Окрасить все'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
