import React, { useRef, useState } from 'react';
import { Download, HardDrive, RotateCcw, Trash2, Upload } from 'lucide-react';
import type { MediaCategory, MediaItem } from '../types/media';
import { generatePortableHtml } from '../utils/portableHtml';
import { buildExportPayload, parseImportedDatabase, todayISO } from '../utils/storage';

interface PortableViewProps {
  categories: MediaCategory[];
  items: MediaItem[];
  theme: 'light' | 'dark';
  ownerName?: string;
  onImportDatabase: (
    data: { categories: MediaCategory[]; items: MediaItem[] },
    mode: 'merge' | 'replace',
  ) => { added: number; total: number };
  onResetToDemo: () => void;
  onClearAll: () => void;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface SaveFilePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<{
    createWritable: () => Promise<{
      write: (data: string) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

export function PortableView({
  categories,
  items,
  theme,
  ownerName,
  onImportDatabase,
  onResetToDemo,
  onClearAll,
}: PortableViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [isDragging, setIsDragging] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const supportsDirectSave =
    typeof window !== 'undefined' &&
    typeof (window as SaveFilePickerWindow).showSaveFilePicker === 'function';

  const handleDownloadPortableHtml = () => {
    const html = generatePortableHtml(categories, items, theme, ownerName);
    triggerDownload(
      `Хроника_Портативная_${todayISO()}.html`,
      html,
      'text/html;charset=utf-8',
    );
    setNotice({
      type: 'ok',
      text: 'Портативный HTML-файл сформирован и скачан. Перенесите его на флешку — он откроется на любом ПК двойным кликом.',
    });
  };

  const handleDirectSaveToUsb = async () => {
    const win = window as SaveFilePickerWindow;
    if (!win.showSaveFilePicker) {
      handleDownloadPortableHtml();
      return;
    }
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: `Хроника_Портативная_${todayISO()}.html`,
        types: [
          {
            description: 'Портативный веб-планировщик (HTML)',
            accept: { 'text/html': ['.html'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(generatePortableHtml(categories, items, theme, ownerName));
      await writable.close();
      setNotice({
        type: 'ok',
        text: 'Файл сохранён напрямую по выбранному пути (например, на флешку).',
      });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        handleDownloadPortableHtml();
      }
    }
  };

  const handleExportJson = () => {
    const payload = buildExportPayload(categories, items, theme, ownerName);
    triggerDownload(
      `khronika_backup_${todayISO()}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    setNotice({
      type: 'ok',
      text: 'Резервная копия базы в формате JSON скачана.',
    });
  };

  const processFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseImportedDatabase(String(reader.result ?? ''));
        const result = onImportDatabase(parsed, importMode);
        setNotice({
          type: 'ok',
          text:
            importMode === 'merge'
              ? `Импорт завершён: добавлено новых записей — ${result.added}, всего в библиотеке — ${result.total}.`
              : `База полностью заменена: загружено записей — ${result.total}.`,
        });
      } catch (err) {
        setNotice({
          type: 'err',
          text:
            err instanceof Error
              ? err.message
              : 'Не удалось прочитать файл. Проверьте формат JSON.',
        });
      }
    };
    reader.readAsText(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Primary USB Portable Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
          <div className="max-w-2xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-fern-600 dark:text-fern-400">
              <HardDrive className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Автономный запуск с флешки без интернета и установки</span>
            </div>
            <h2 className="text-lg font-semibold text-slate-900 sm:text-xl dark:text-slate-100">
              Сборка в один HTML-файл для флешки и передачи другу
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Весь планировщик вместе с вашей текущей базой (
              <span className="font-mono-tabular font-medium text-slate-900 dark:text-slate-200">
                {items.length}
              </span>{' '}
              записей и{' '}
              <span className="font-mono-tabular font-medium text-slate-900 dark:text-slate-200">
                {categories.length}
              </span>{' '}
              категорий) упаковывается в один независимый файл{' '}
              <span className="font-mono-tabular">.html</span>. Он открывается двойным кликом в
              любом браузере на Windows, macOS или Linux и внутри себя тоже умеет сохранять
              обновлённые копии.
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row lg:flex-col">
            <button
              type="button"
              onClick={handleDownloadPortableHtml}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-fern-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-fern-700 sm:w-auto dark:bg-fern-500 dark:hover:bg-fern-600"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Скачать для флешки (.html)
            </button>
            {supportsDirectSave && (
              <button
                type="button"
                onClick={handleDirectSaveToUsb}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:w-auto dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <HardDrive className="h-4 w-4" aria-hidden="true" />
                Выбрать папку / флешку
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 md:grid-cols-3 dark:border-slate-800">
          <div>
            <p className="font-mono-tabular text-xs font-semibold text-slate-400">01</p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Скачайте один файл
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Внутри уже зашиты все ваши сериалы, книги, фильмы, заметки и статусы.
            </p>
          </div>
          <div>
            <p className="font-mono-tabular text-xs font-semibold text-slate-400">02</p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Закиньте на флешку
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Можно положить рядом с папкой фильмов или сериалов и отдать флешку другому человеку.
            </p>
          </div>
          <div>
            <p className="font-mono-tabular text-xs font-semibold text-slate-400">03</p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Откройте на любом ПК
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Двойной клик по файлу запускает полноценный веб-планировщик прямо в браузере.
            </p>
          </div>
        </div>
      </section>

      {/* JSON Backup & Import */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Резервная копия (.json)
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Лёгкий файл только с вашими списками — удобно пересылать в мессенджере или хранить как
            бэкап.
          </p>
          <div className="mt-5">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 sm:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Скачать базу в JSON
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Загрузить базу (.json)
            </h3>
            <div className="flex w-full items-center gap-1 rounded-lg bg-slate-100 p-1 sm:w-auto sm:p-0.5 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`min-h-[38px] flex-1 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors sm:min-h-[30px] sm:flex-none sm:px-2.5 ${
                  importMode === 'merge'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Объединить
              </button>
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`min-h-[38px] flex-1 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors sm:min-h-[30px] sm:flex-none sm:px-2.5 ${
                  importMode === 'replace'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Заменить всё
              </button>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-colors ${
              isDragging
                ? 'border-fern-500 bg-fern-50/50 dark:bg-fern-950/30'
                : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            <Upload className="h-5 w-5 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
              Перетащите сюда файл <span className="font-mono-tabular">.json</span> или выберите
              вручную
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-3 min-h-[44px] w-full whitespace-nowrap rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:w-auto dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Выбрать JSON-файл
            </button>
          </div>
        </section>
      </div>

      {/* Data Management */}
      <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Управление локальной базой
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Все данные хранятся только в вашем браузере на этом устройстве.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={() => {
              onResetToDemo();
              setNotice({ type: 'ok', text: 'Демонстрационные записи восстановлены.' });
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:w-auto dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Сбросить к примерам
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 sm:w-auto dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Очистить всё
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                  setNotice({ type: 'ok', text: 'Библиотека очищена. Можете добавлять свои записи.' });
                }}
                className="min-h-[44px] flex-1 whitespace-nowrap rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-rose-700 sm:flex-none"
              >
                Подтвердить удаление
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[44px] flex-1 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 sm:flex-none dark:border-slate-700 dark:text-slate-300"
              >
                Отмена
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
