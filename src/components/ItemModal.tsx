import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Loader2, Search, Trash2, Upload, X } from 'lucide-react';
import { PRIORITY_META, STATUS_META } from '../data/defaults';
import type {
  MediaCategory,
  MediaItem,
  MediaLookupResult,
  MediaPriority,
  MediaStatus,
} from '../types/media';
import {
  applyLookupToDraft,
  fetchCoverByTitle,
  resizeImageFileToDataUrl,
  sanitizeCoverUrl,
  searchMediaInfo,
} from '../utils/mediaLookup';
import { offsetDateISO, todayISO } from '../utils/storage';
import { formatDurationRu, getDefaultUnitMinutes } from '../utils/timePlanner';
import { CoverArt } from './CoverArt';

interface ItemModalProps {
  isOpen: boolean;
  item: MediaItem | null;
  categories: MediaCategory[];
  defaultStatus?: MediaStatus;
  onClose: () => void;
  onSave: (
    data: Omit<MediaItem, 'id' | 'createdAt' | 'updatedAt' | 'queueOrder'> & {
      id?: string;
    },
  ) => void;
  onOpenCategories: () => void;
}

function getNextWeekendISO(): string {
  const d = new Date();
  const day = d.getDay();
  const daysToSat = day === 6 ? 7 : 6 - day;
  return offsetDateISO(daysToSat);
}

export function ItemModal({
  isOpen,
  item,
  categories,
  defaultStatus = 'planned',
  onClose,
  onSave,
  onOpenCategories,
}: ItemModalProps) {
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? 'series');
  const [status, setStatus] = useState<MediaStatus>(defaultStatus);
  const [priority, setPriority] = useState<MediaPriority>('normal');
  const [progress, setProgress] = useState<number>(0);
  const [total, setTotal] = useState<number>(0);
  const [season, setSeason] = useState<string>('1');
  const [avgEpisodeMinutes, setAvgEpisodeMinutes] = useState<string>('');
  const [durationMinutes, setDurationMinutes] = useState<string>('');
  const [creator, setCreator] = useState('');
  const [year, setYear] = useState('');
  const [plannedDate, setPlannedDate] = useState('');
  const [rating, setRating] = useState<string>('');
  const [tagsText, setTagsText] = useState('');
  const [sourceRef, setSourceRef] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [coverLoading, setCoverLoading] = useState(false);
  const [coverMessage, setCoverMessage] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  // API Lookup state
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupMessage, setLookupMessage] = useState('');
  const [lookupResults, setLookupResults] = useState<MediaLookupResult[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setLookupError('');
    setLookupMessage('');
    setLookupResults([]);
    if (item) {
      setTitle(item.title);
      setLookupQuery(item.title);
      setCategoryId(item.categoryId);
      setStatus(item.status);
      setPriority(item.priority);
      setProgress(item.progress);
      setTotal(item.total);
      setSeason(item.season !== undefined ? String(item.season) : '1');
      setAvgEpisodeMinutes(
        item.avgEpisodeMinutes !== undefined ? String(item.avgEpisodeMinutes) : '',
      );
      setDurationMinutes(
        item.durationMinutes !== undefined ? String(item.durationMinutes) : '',
      );
      setCreator(item.creator ?? '');
      setYear(item.year ?? '');
      setPlannedDate(item.plannedDate ?? '');
      setRating(item.rating !== undefined ? String(item.rating) : '');
      setTagsText(item.tags.join(', '));
      setSourceRef(item.sourceRef ?? '');
      setCoverUrl(item.coverUrl ?? '');
      setCoverMessage('');
      setNotes(item.notes ?? '');
    } else {
      setTitle('');
      setLookupQuery('');
      setCategoryId(categories[0]?.id ?? 'series');
      setStatus(defaultStatus);
      setPriority('normal');
      setProgress(0);
      setTotal(0);
      setSeason('1');
      setAvgEpisodeMinutes('');
      setDurationMinutes('');
      setCreator('');
      setYear('');
      setPlannedDate('');
      setRating('');
      setTagsText('');
      setSourceRef('');
      setCoverUrl('');
      setCoverMessage('');
      setNotes('');
    }
  }, [isOpen, item, categories, defaultStatus]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedCategory =
    categories.find((c) => c.id === categoryId) ?? categories[0];

  const handleLookup = async () => {
    const q = (lookupQuery || title).trim();
    setLookupError('');
    setLookupMessage('');
    if (q.length < 2) {
      setLookupError('Введите минимум 2 символа для поиска в справочнике.');
      return;
    }
    setLookupLoading(true);
    try {
      const apiKind =
        categoryId === 'series' ||
        categoryId === 'movies' ||
        categoryId === 'anime' ||
        categoryId === 'books'
          ? categoryId
          : 'all';
      const data = await searchMediaInfo(q, apiKind);
      setLookupResults(data.results);
      if (data.message) setLookupMessage(data.message);
    } catch (err) {
      setLookupResults([]);
      setLookupError(
        err instanceof Error
          ? err.message
          : 'Не удалось выполнить поиск по справочнику.',
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const handleApplyLookup = (res: MediaLookupResult) => {
    const draft = applyLookupToDraft(res, categories);
    if (draft.title) setTitle(draft.title);
    if (draft.categoryId) setCategoryId(draft.categoryId);
    if (draft.year) setYear(draft.year);
    if (draft.creator) setCreator(draft.creator);
    if (draft.total !== undefined) setTotal(draft.total);
    if (draft.avgEpisodeMinutes !== undefined) {
      setAvgEpisodeMinutes(String(draft.avgEpisodeMinutes));
    } else {
      setAvgEpisodeMinutes('');
    }
    if (draft.durationMinutes !== undefined) {
      setDurationMinutes(String(draft.durationMinutes));
    } else {
      setDurationMinutes('');
    }
    if (draft.season !== undefined) setSeason(String(draft.season));
    if (draft.coverUrl) setCoverUrl(draft.coverUrl);
    if (draft.notes && !notes.trim()) setNotes(draft.notes);
    setLookupResults([]);
    setLookupMessage(`Подставлены данные из ${res.sourceName}.`);
  };

  const handleFindCover = async () => {
    const q = (title || lookupQuery).trim();
    setCoverMessage('');
    if (q.length < 2) {
      setCoverMessage('Сначала укажите название (минимум 2 символа).');
      return;
    }
    setCoverLoading(true);
    try {
      const found = await fetchCoverByTitle(q, categoryId, year);
      if (found) {
        setCoverUrl(found);
        setCoverMessage('Обложка найдена и подставлена.');
      } else {
        setCoverMessage('Не удалось найти обложку автоматически. Можно вставить ссылку или загрузить файл.');
      }
    } finally {
      setCoverLoading(false);
    }
  };

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCoverMessage('');
    setCoverLoading(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 300);
      setCoverUrl(dataUrl);
      setCoverMessage('Изображение сжато и добавлено (сохранится даже в файле для флешки).');
    } catch (err) {
      setCoverMessage(
        err instanceof Error ? err.message : 'Не удалось загрузить файл обложки.',
      );
    } finally {
      setCoverLoading(false);
    }
  };

  const unitMinPreview =
    Number(avgEpisodeMinutes) > 0
      ? Number(avgEpisodeMinutes)
      : getDefaultUnitMinutes(selectedCategory);

  const remainingMinPreview =
    categoryId === 'movies'
      ? Math.max(0, (Number(durationMinutes) || total || unitMinPreview) - progress)
      : total > 0
        ? Math.max(0, total - progress) * unitMinPreview
        : unitMinPreview;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Введите название.');
      return;
    }

    const parsedDuration = Number(durationMinutes) > 0 ? Math.round(Number(durationMinutes)) : undefined;
    const parsedAvgEp = Number(avgEpisodeMinutes) > 0 ? Math.round(Number(avgEpisodeMinutes)) : undefined;

    let safeTotal = Math.max(0, Number(total) || 0);
    if (categoryId === 'movies' && safeTotal === 0 && parsedDuration) {
      safeTotal = parsedDuration;
    }

    let safeProgress = Math.max(0, Number(progress) || 0);
    if (status === 'completed' && safeTotal > 0 && safeProgress < safeTotal) {
      safeProgress = safeTotal;
    }

    const parsedTags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const parsedRating = rating ? Math.min(10, Math.max(1, Number(rating))) : undefined;
    const parsedSeason =
      selectedCategory?.hasSeasons && season ? Math.max(1, Number(season) || 1) : undefined;

    onSave({
      id: item?.id,
      title: trimmedTitle,
      categoryId,
      status,
      priority,
      progress: safeProgress,
      total: safeTotal,
      season: parsedSeason,
      avgEpisodeMinutes: parsedAvgEp,
      durationMinutes:
        parsedDuration ??
        (categoryId === 'movies' && safeTotal > 0
          ? safeTotal
          : safeTotal > 0 && parsedAvgEp
            ? safeTotal * parsedAvgEp
            : undefined),
      creator: creator.trim() || undefined,
      year: year.trim() || undefined,
      plannedDate: plannedDate || undefined,
      rating: parsedRating,
      tags: parsedTags,
      sourceRef: sourceRef.trim() || undefined,
      coverUrl: sanitizeCoverUrl(coverUrl),
      notes: notes.trim() || undefined,
      completedAt:
        status === 'completed' ? item?.completedAt || todayISO() : undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:max-h-[90vh] sm:rounded-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700"
          aria-hidden="true"
        />
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4 dark:border-slate-800">
          <h2
            id="item-modal-title"
            className="text-base font-semibold text-slate-900 sm:text-lg dark:text-slate-100"
          >
            {item ? 'Редактировать запись' : 'Новая запись в очередь'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fern-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Закрыть окно"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-4 pt-4 sm:px-6 sm:pt-6">
          {/* API Lookup Box */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <label
              htmlFor="api-lookup-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Автозаполнение по API (длительность, серии, год, средняя длина серии)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="api-lookup-input"
                type="text"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleLookup();
                  }
                }}
                placeholder="Например: Severance, Dune, Frieren..."
                className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:outline-none sm:min-h-[38px] sm:text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleLookup}
                disabled={lookupLoading}
                className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 sm:min-h-[38px] sm:w-auto sm:text-xs dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
              >
                {lookupLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                ) : (
                  <Search className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                )}
                Найти по API
              </button>
            </div>

            {lookupError && (
              <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
                {lookupError}
              </p>
            )}
            {lookupMessage && !lookupError && (
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                {lookupMessage}
              </p>
            )}

            {lookupResults.length > 0 && (
              <div className="mt-2.5 max-h-60 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                {lookupResults.map((res) => (
                  <div
                    key={res.externalId}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CoverArt
                        src={res.coverUrl}
                        title={res.title}
                        kind={
                          res.categoryId === 'movies'
                            ? 'movie'
                            : res.categoryId === 'books'
                              ? 'book'
                              : res.categoryId === 'anime'
                                ? 'anime'
                                : 'series'
                        }
                        size="xs"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {res.title}
                        </p>
                        <p className="font-mono-tabular truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {[
                            res.year,
                            res.episodesCount ? `${res.episodesCount} сер.` : null,
                            res.avgEpisodeMinutes ? `~${res.avgEpisodeMinutes} мин/сер.` : null,
                            res.durationMinutes ? `всего ${formatDurationRu(res.durationMinutes)}` : null,
                            res.pagesCount ? `${res.pagesCount} стр.` : null,
                            res.sourceName,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplyLookup(res)}
                      className="min-h-[38px] shrink-0 whitespace-nowrap rounded-md bg-fern-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-fern-700"
                    >
                      Выбрать
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="item-title"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Название
            </label>
            <input
              id="item-title"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Разделение, Дюна, Ведьмак 3..."
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:outline-none focus:ring-2 focus:ring-fern-600/20 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="item-category"
                  className="text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Категория
                </label>
                <button
                  type="button"
                  onClick={onOpenCategories}
                  className="py-1 text-xs font-medium text-fern-600 hover:underline dark:text-fern-400"
                >
                  Настроить категории
                </button>
              </div>
              <select
                id="item-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-fern-600 focus:outline-none focus:ring-2 focus:ring-fern-600/20 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({cat.unit})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="item-status"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Статус
              </label>
              <select
                id="item-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as MediaStatus)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-fern-600 focus:outline-none focus:ring-2 focus:ring-fern-600/20 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {(Object.keys(STATUS_META) as MediaStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {STATUS_META[key].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {selectedCategory?.hasSeasons && (
              <div>
                <label
                  htmlFor="item-season"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Сезон
                </label>
                <input
                  id="item-season"
                  type="number"
                  min={1}
                  value={season}
                  onChange={(e) => setSeason(e.target.value)}
                  className="font-mono-tabular min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="item-progress"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Пройдено ({selectedCategory?.unit ?? 'ед.'})
              </label>
              <input
                id="item-progress"
                type="number"
                min={0}
                value={progress}
                onChange={(e) => setProgress(Math.max(0, Number(e.target.value)))}
                className="font-mono-tabular min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="item-total"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Всего ({selectedCategory?.unit ?? 'ед.'})
              </label>
              <input
                id="item-total"
                type="number"
                min={0}
                value={total}
                onChange={(e) => setTotal(Math.max(0, Number(e.target.value)))}
                placeholder="0"
                className="font-mono-tabular min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            {categoryId === 'movies' ? (
              <div>
                <label
                  htmlFor="item-duration"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Длительность (мин.)
                </label>
                <input
                  id="item-duration"
                  type="number"
                  min={1}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  placeholder="120"
                  className="font-mono-tabular min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="item-avg-ep"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Ср. длина 1 ед. (мин.)
                </label>
                <input
                  id="item-avg-ep"
                  type="number"
                  min={1}
                  value={avgEpisodeMinutes}
                  onChange={(e) => setAvgEpisodeMinutes(e.target.value)}
                  placeholder={String(getDefaultUnitMinutes(selectedCategory))}
                  className="font-mono-tabular min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            )}
          </div>

          <p className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
            Оценка времени до завершения: {formatDurationRu(remainingMinPreview)}
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Приоритет
              </label>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {(['high', 'normal', 'low'] as MediaPriority[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`min-h-[40px] flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-[34px] ${
                      priority === p
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {PRIORITY_META[p].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="item-date"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Плановая дата
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="item-date"
                  type="date"
                  value={plannedDate}
                  onChange={(e) => setPlannedDate(e.target.value)}
                  className="font-mono-tabular min-h-[44px] min-w-[140px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setPlannedDate(todayISO())}
                  className="min-h-[44px] flex-1 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:flex-none dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Сегодня
                </button>
                <button
                  type="button"
                  onClick={() => setPlannedDate(getNextWeekendISO())}
                  className="min-h-[44px] flex-1 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:flex-none dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Выходные
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="item-creator"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Автор / Режиссёр / Студия
              </label>
              <input
                id="item-creator"
                type="text"
                value={creator}
                onChange={(e) => setCreator(e.target.value)}
                placeholder="Лю Цысинь, Дени Вильнёв..."
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="item-year"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Год / Оценка
              </label>
              <div className="flex gap-2">
                <input
                  id="item-year"
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="2025"
                  className="font-mono-tabular min-h-[44px] w-1/2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <select
                  aria-label="Оценка от 1 до 10"
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  className="font-mono-tabular min-h-[44px] w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-2 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Без оценки</option>
                  {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} / 10
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="item-tags"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Теги (через запятую)
              </label>
              <input
                id="item-tags"
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="фантастика, с друзьями, на вечер"
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="item-source"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Где лежит (папка на флешке / ссылка)
              </label>
              <input
                id="item-source"
                type="text"
                value={sourceRef}
                onChange={(e) => setSourceRef(e.target.value)}
                placeholder="E:\Фильмы\... или ссылка"
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Cover art editor */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <CoverArt
                src={coverUrl}
                title={title || 'Без названия'}
                kind={selectedCategory?.icon ?? 'other'}
                size="md"
              />
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <ImageIcon className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>Обложка / постер</span>
                </div>
                <input
                  id="item-cover-url"
                  type="text"
                  value={coverUrl.startsWith('data:') ? '' : coverUrl}
                  onChange={(e) => {
                    setCoverUrl(e.target.value);
                    setCoverMessage('');
                  }}
                  placeholder={
                    coverUrl.startsWith('data:')
                      ? 'Загружен локальный файл (вставьте ссылку, чтобы заменить)'
                      : 'https://... (ссылка на постер или обложку)'
                  }
                  aria-label="Ссылка на обложку"
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:outline-none sm:text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleFindCover}
                    disabled={coverLoading}
                    className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {coverLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Найти по названию
                  </button>
                  <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Загрузить файл</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCoverFileChange}
                      className="sr-only"
                    />
                  </label>
                  {coverUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setCoverUrl('');
                        setCoverMessage('');
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Убрать
                    </button>
                  )}
                </div>
                {coverMessage && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{coverMessage}</p>
                )}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="item-notes"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Заметки / отзыв / закладка
            </label>
            <textarea
              id="item-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="На каком моменте остановились, кто посоветовал, впечатления..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="sticky bottom-0 -mx-4 flex items-center justify-end gap-3 border-t border-slate-200 bg-white/95 px-4 py-3.5 pb-safe backdrop-blur-sm sm:-mx-6 sm:px-6 sm:py-4 dark:border-slate-800 dark:bg-slate-900/95">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 whitespace-nowrap rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:flex-none dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="min-h-[44px] flex-1 whitespace-nowrap rounded-lg bg-fern-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-fern-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fern-600 focus-visible:ring-offset-2 sm:flex-none dark:bg-fern-500 dark:hover:bg-fern-600"
            >
              {item ? 'Сохранить' : 'Добавить'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
