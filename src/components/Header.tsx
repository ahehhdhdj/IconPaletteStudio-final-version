import React, { useRef } from 'react';
import { isNativeAndroid } from '../utils/nativeFolderPicker';
import { RASTER_EXTS, fileExt } from '../utils/recolorEngine';

interface HeaderProps {
  onFilesSelected: (files: File[], galleryOnly?: boolean) => void;
  onFolderEmpty: () => void;
  onPickNativeFolder: () => void;
  onDownloadAll: () => void;
  onExportZip: () => void;
  onExportMtz: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onFilesSelected,
  onFolderEmpty,
  onPickNativeFolder,
  onDownloadAll,
  onExportZip,
  onExportMtz,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  return (
    <header>
      <div className="header-inner">
        <div className="header-brand">
          <h1>Студия перекраски иконок</h1>
          <div className="sub">
            Локальная перекраска PNG, ZIP и MTZ с сохранением полутонов и альфа-канала
          </div>
        </div>
        <div className="btn-row header-actions">
          <button
            type="button"
            className="file-btn"
            onClick={() => {
              if (fileInputRef.current) {
                fileInputRef.current.value = '';
                fileInputRef.current.click();
              }
            }}
          >
            Загрузить файлы / ZIP / MTZ
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".png,.zip,.mtz,image/*,application/zip,application/octet-stream,*/*"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files?.length) {
                onFilesSelected(Array.from(e.target.files), false);
              }
            }}
          />

          <button
            type="button"
            className="file-btn"
            onClick={() => {
              if (galleryInputRef.current) {
                galleryInputRef.current.value = '';
                galleryInputRef.current.click();
              }
            }}
          >
            Из галереи
          </button>
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/*"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files?.length) {
                onFilesSelected(Array.from(e.target.files), true);
              }
            }}
          />

          <button
            type="button"
            className="file-btn"
            onClick={() => {
              if (isNativeAndroid()) {
                onPickNativeFolder();
                return;
              }
              if (folderInputRef.current) {
                folderInputRef.current.value = '';
                folderInputRef.current.click();
              }
            }}
          >
            Из папки
          </button>
          <input
            ref={folderInputRef}
            type="file"
            multiple
            {...({ webkitdirectory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            style={{ display: 'none' }}
            onChange={(e) => {
              const files = Array.from(e.target.files || []).filter((f) =>
                RASTER_EXTS.includes(fileExt(f.name))
              );
              if (!files.length) {
                onFolderEmpty();
                return;
              }
              onFilesSelected(files, true);
            }}
          />

          <button type="button" className="primary" onClick={onDownloadAll}>
            Скачать все иконки
          </button>
          <button type="button" onClick={onExportZip}>
            Скачать ZIP
          </button>
          <button type="button" onClick={onExportMtz}>
            Скачать MTZ
          </button>
        </div>
      </div>
    </header>
  );
};
