import React, { useState } from 'react';
import { Check, Edit3, Loader2, Plus, RefreshCw, Search, Shuffle, X } from 'lucide-react';
import { PRIORITY_META, STATUS_META } from '../data/defaults';
import type {
  MediaCategory,
  MediaItem,
  MediaStatus,
  MoodRecommendationItem,
} from '../types/media';
import {
  recommendMediaByPrompt,
  recommendationToNewItemPayload,
} from '../utils/mediaLookup';
import { formatRussianDate, isOverdue, todayISO } from '../utils/storage';
import { formatDurationRu, getItemRemainingMinutes } from '../utils/timePlanner';
import { CategoryIcon } from './CategoryIcon';
import { CoverArt } from './CoverArt';

const QUICK_MOOD_EXAMPLES = [
  'хочу фильм новогодний какой-нибудь старый и семейный',
  'уютный детектив на один вечер с неожиданной развязкой',
  'короткий мини-сериал на выходные, чтобы не оторваться',
  'доброе аниме или мультфильм с тёплой атмосферой',
];

interface ActiveViewProps {
  items: MediaItem[];
  categories: MediaCategory[];
  onIncrementProgress: (id: string, delta: number) => void;
  onMarkCompleted: (id: string) => void;
  onStartItem: (id: string) => void;
  onEditItem: (item: MediaItem) => void;
  onQuickSaveItem: (
    data: Omit<MediaItem, 'id' | 'createdAt' | 'updatedAt' | 'queueOrder'>,
  ) => void;
  onAddNew: () => void;
}

export function ActiveView({
  items,
  categories,
  onIncrementProgress,
  onMarkCompleted,
  onStartItem,
  onEditItem,
  onQuickSaveItem,
  onAddNew,
}: ActiveViewProps) {
  const [pickerCategory, setPickerCategory] = useState<string>('all');
  const [pickedItemId, setPickedItemId] = useState<string | null>(null);

  const [moodQuery, setMoodQuery] = useState('');
  const [moodLoading, setMoodLoading] = useState(false);
  const [moodError, setMoodError] = useState('');
  const [moodSummary, setMoodSummary] = useState('');
  const [moodResults, setMoodResults] = useState<MoodRecommendationItem[]>([]);

  const catMap = new Map(categories.map((c) => [c.id, c]));

  const inProgressItems = items
    .filter((it) => it.status === 'in_progress')
    .sort((a, b) => PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight);

  const dueTodayItems = items.filter(
    (it) =>
      it.status === 'planned' &&
      it.plannedDate &&
      it.plannedDate <= todayISO(),
  );

  const totalQueueMinutes = items
    .filter((it) => it.status === 'planned' || it.status === 'in_progress')
    .reduce((sum, it) => sum + getItemRemainingMinutes(it, catMap.get(it.categoryId)), 0);

  const completedCount = items.filter((it) => it.status === 'completed').length;

  const handlePickRandom = () => {
    const candidates = items.filter(
      (it) =>
        (it.status === 'planned' || it.status === 'on_hold' || it.status === 'in_progress') &&
        (pickerCategory === 'all' || it.categoryId === pickerCategory),
    );
    if (candidates.length === 0) {
      setPickedItemId(null);
      return;
    }
    const pool =
      candidates.length > 1 ? candidates.filter((c) => c.id !== pickedItemId) : candidates;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    setPickedItemId(chosen.id);
  };

  const runMoodSearch = async (queryText: string, excludePrevious = false) => {
    const trimmed = queryText.trim();
    setMoodError('');
    if (trimmed.length < 3) {
      setMoodError('Опишите желаемый фильм, сериал или книгу хотя бы в паре слов.');
      return;
    }
    setMoodLoading(true);
    try {
      const existingTitles = items.map((it) => it.title);
      const previousRecTitles = excludePrevious ? moodResults.map((r) => r.title) : [];
      const data = await recommendMediaByPrompt(trimmed, [
        ...existingTitles,
        ...previousRecTitles,
      ]);
      setMoodSummary(data.summary);
      setMoodResults(data.items);
      if (data.items.length === 0) {
        setMoodError('Не удалось подобрать варианты по этому описанию. Попробуйте переформулировать.');
      }
    } catch (err) {
      setMoodError(
        err instanceof Error
          ? err.message
          : 'Не удалось сформировать подборку. Попробуйте повторить запрос.',
      );
    } finally {
      setMoodLoading(false);
    }
  };

  const handleMoodSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runMoodSearch(moodQuery, false);
  };

  const handleSaveRecommendation = (
    rec: MoodRecommendationItem,
    status: MediaStatus,
  ) => {
    const payload = recommendationToNewItemPayload(rec, categories, status);
    onQuickSaveItem(payload);
  };

  const pickedItem = pickedItemId ? items.find((i) => i.id === pickedItemId) ?? null : null;
  const pickedCat = pickedItem ? catMap.get(pickedItem.categoryId) : undefined;

  const renderProgressText = (item: MediaItem, cat?: MediaCategory) => {
    const unit = cat?.unit ?? 'ед.';
    const seasonPart = cat?.hasSeasons && item.season ? `С${item.season} · ` : '';
    if (item.total > 0) {
      return `${seasonPart}${item.progress} / ${item.total} ${unit}`;
    }
    return `${seasonPart}${item.progress} ${unit}`;
  };

  const getPercent = (item: MediaItem) => {
    if (item.total <= 0) return 0;
    return Math.min(100, Math.round((item.progress / item.total) * 100));
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* 4-column flat KPI strip (2x2 clean grid on mobile, 4x1 on sm+) */}
      <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="border-r border-b border-slate-200 px-4 py-3.5 sm:border-b-0 sm:px-5 sm:py-4 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Сейчас в работе</p>
          <p className="font-mono-tabular mt-1 text-xl font-semibold text-slate-900 sm:text-2xl dark:text-slate-100">
            {inProgressItems.length}
          </p>
        </div>
        <div className="border-b border-slate-200 px-4 py-3.5 sm:border-r sm:border-b-0 sm:px-5 sm:py-4 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Очередь займёт
          </p>
          <p className="font-mono-tabular mt-1 text-xl font-semibold text-slate-900 sm:text-2xl dark:text-slate-100">
            {formatDurationRu(totalQueueMinutes)}
          </p>
        </div>
        <div className="border-r border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Завершено</p>
          <p className="font-mono-tabular mt-1 text-xl font-semibold text-slate-900 sm:text-2xl dark:text-slate-100">
            {completedCount}
          </p>
        </div>
        <div className="px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Всего в библиотеке
          </p>
          <p className="font-mono-tabular mt-1 text-xl font-semibold text-slate-900 sm:text-2xl dark:text-slate-100">
            {items.length}
          </p>
        </div>
      </div>

      {/* Free-Text Discovery & Queue Randomizer */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Подборка по вашему описанию
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Напишите в свободной форме, что хочется посмотреть или почитать — подберём подходящие
            варианты и сразу добавим в очередь.
          </p>
        </div>

        <form onSubmit={handleMoodSubmit} className="mt-3.5 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <input
              type="text"
              value={moodQuery}
              onChange={(e) => setMoodQuery(e.target.value)}
              placeholder="Например: хочу фильм новогодний какой-нибудь старый и семейный"
              aria-label="Описание желаемого фильма или сериала"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pr-10 pl-3.5 py-2 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:outline-none focus:ring-2 focus:ring-fern-600/20 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-500"
            />
            {moodQuery && (
              <button
                type="button"
                onClick={() => setMoodQuery('')}
                aria-label="Очистить описание"
                className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={moodLoading}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-fern-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-fern-700 disabled:opacity-60 sm:w-auto dark:bg-fern-500 dark:hover:bg-fern-600"
          >
            {moodLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" aria-hidden="true" />
            )}
            {moodLoading ? 'Подбираем...' : 'Подобрать'}
          </button>
        </form>

        <div className="no-scrollbar mt-2.5 flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 sm:flex-wrap">
          <span className="shrink-0 text-xs text-slate-400 dark:text-slate-500">Примеры:</span>
          {QUICK_MOOD_EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              disabled={moodLoading}
              onClick={() => {
                setMoodQuery(example);
                void runMoodSearch(example, false);
              }}
              className="min-h-[34px] shrink-0 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {example}
            </button>
          ))}
        </div>

        {moodError && (
          <div
            role="alert"
            className="mt-3.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            {moodError}
          </div>
        )}

        {moodResults.length > 0 && (
          <div className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {moodSummary}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={moodLoading}
                  onClick={() => void runMoodSearch(moodQuery, true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Другие варианты
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoodResults([]);
                    setMoodSummary('');
                    setMoodError('');
                  }}
                  className="min-h-[38px] whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  Скрыть
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {moodResults.map((rec) => {
                const cat = catMap.get(rec.categoryId);
                const alreadyInLibrary = items.some(
                  (it) => it.title.trim().toLowerCase() === rec.title.trim().toLowerCase(),
                );
                const timeText =
                  rec.categoryId === 'movies'
                    ? rec.durationMinutes
                      ? `~${formatDurationRu(rec.durationMinutes)}`
                      : null
                    : rec.episodesCount
                      ? `${rec.episodesCount} ${cat?.unit ?? 'ед.'}${
                          rec.avgEpisodeMinutes ? ` · ~${rec.avgEpisodeMinutes} мин` : ''
                        }`
                      : null;

                return (
                  <article
                    key={rec.id}
                    className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="flex items-start gap-3.5">
                      <CoverArt
                        src={rec.coverUrl}
                        title={rec.title}
                        kind={cat?.icon ?? 'movie'}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <CategoryIcon
                            kind={cat?.icon ?? 'movie'}
                            className="h-3.5 w-3.5 shrink-0 text-slate-400"
                          />
                          <span>{cat?.name ?? 'Фильмы'}</span>
                          {rec.year && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">{rec.year}</span>
                            </>
                          )}
                          {timeText && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">{timeText}</span>
                            </>
                          )}
                          {rec.creator && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{rec.creator}</span>
                            </>
                          )}
                        </div>

                        <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {rec.title}
                          {rec.originalTitle &&
                            rec.originalTitle.toLowerCase() !== rec.title.toLowerCase() && (
                              <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400">
                                ({rec.originalTitle})
                              </span>
                            )}
                        </h3>

                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {rec.whyFits}
                        </p>

                        {rec.tags.length > 0 && (
                          <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                            {rec.tags.join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-2 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                      {alreadyInLibrary ? (
                        <span className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Уже в вашей библиотеке
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSaveRecommendation(rec, 'planned')}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 sm:min-h-[36px] dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />В очередь
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveRecommendation(rec, 'in_progress')}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-[36px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            Начать сейчас
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* Randomizer from saved queue */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Или выберите случайный вариант из уже сохранённой очереди:
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-2.5">
            <select
              aria-label="Категория для подбора"
              value={pickerCategory}
              onChange={(e) => setPickerCategory(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:min-h-0 sm:w-auto sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="all">Любая категория</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handlePickRandom}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 sm:min-h-0 sm:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Shuffle className="h-4 w-4" aria-hidden="true" />
              Случайный из очереди
            </button>
          </div>
        </div>

        {pickedItem && (
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
            <div className="flex min-w-0 items-center gap-3">
              <CoverArt
                src={pickedItem.coverUrl}
                title={pickedItem.title}
                kind={pickedCat?.icon ?? 'other'}
                size="xs"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{pickedCat?.name ?? 'Разное'}</span>
                  <span aria-hidden="true">·</span>
                  <span className={STATUS_META[pickedItem.status].toneClass}>
                    {STATUS_META[pickedItem.status].label}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    Осталось ~{formatDurationRu(getItemRemainingMinutes(pickedItem, pickedCat))}
                  </span>
                </div>
                <p className="mt-1 truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                  {pickedItem.title}
                </p>
                {pickedItem.notes && (
                  <p className="mt-0.5 line-clamp-1 text-sm text-slate-600 dark:text-slate-400">
                    {pickedItem.notes}
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {pickedItem.status !== 'in_progress' && (
                <button
                  type="button"
                  onClick={() => onStartItem(pickedItem.id)}
                  className="min-h-[44px] flex-1 whitespace-nowrap rounded-lg bg-fern-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-fern-700 sm:min-h-0 sm:flex-none dark:bg-fern-500 dark:hover:bg-fern-600"
                >
                  Взять в работу
                </button>
              )}
              <button
                type="button"
                onClick={() => onEditItem(pickedItem)}
                className="min-h-[44px] flex-1 whitespace-nowrap rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:flex-none dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Открыть
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Active In-Progress Section */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Активный прогресс
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Отмечайте серии, прочитанные страницы и часы в один клик.
          </p>
        </div>

        {inProgressItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Пока ничего не отмечено статусом «В процессе»
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Добавьте новый сериал, книгу или фильм, чтобы отслеживать прогресс и оставшееся
              время.
            </p>
            <button
              type="button"
              onClick={onAddNew}
              className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-fern-600 px-4 py-2 text-sm font-medium text-white hover:bg-fern-700 dark:bg-fern-500 dark:hover:bg-fern-600"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Добавить первую запись
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {inProgressItems.map((item) => {
              const cat = catMap.get(item.categoryId);
              const pct = getPercent(item);
              const step = cat?.step ?? 1;
              const remMin = getItemRemainingMinutes(item, cat);

              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 sm:p-5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                >
                  <div className="flex items-start gap-3.5 sm:gap-4">
                    <CoverArt
                      src={item.coverUrl}
                      title={item.title}
                      kind={cat?.icon ?? 'other'}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <CategoryIcon
                              kind={cat?.icon ?? 'other'}
                              className="h-3.5 w-3.5 shrink-0 text-slate-400"
                            />
                            <span>{cat?.name ?? 'Разное'}</span>
                            {item.year && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">{item.year}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">
                              Осталось ~{formatDurationRu(remMin)}
                            </span>
                            {item.plannedDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={
                                    isOverdue(item.plannedDate)
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : ''
                                  }
                                >
                                  План: {formatRussianDate(item.plannedDate)}
                                </span>
                              </>
                            )}
                          </div>
                          <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 sm:h-9 sm:w-9 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          aria-label={`Редактировать ${item.title}`}
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                      </div>

                      {item.notes && (
                        <p className="mt-1.5 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">
                          {item.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 space-y-3 sm:mt-5">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-300">
                          {renderProgressText(item, cat)}
                        </span>
                        {item.total > 0 && (
                          <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                            {pct}%
                          </span>
                        )}
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 sm:h-1.5 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-fern-600 transition-all duration-200 dark:bg-fern-500"
                          style={{ width: `${item.total > 0 ? pct : 35}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-between">
                      <span
                        className={`text-xs font-medium ${PRIORITY_META[item.priority].toneClass}`}
                      >
                        Приоритет: {PRIORITY_META[item.priority].label}
                      </span>

                      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                        <button
                          type="button"
                          onClick={() => onIncrementProgress(item.id, step)}
                          className="font-mono-tabular min-h-[44px] whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 sm:min-h-0 sm:py-1.5 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          +{step} {cat?.unit ?? 'ед.'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onMarkCompleted(item.id)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 sm:min-h-0 sm:py-1.5 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-400 dark:hover:bg-emerald-950/70"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Завершить
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Due today from planned queue */}
      {dueTodayItems.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Запланировано на сегодня
          </h2>
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {dueTodayItems.map((item) => {
              const cat = catMap.get(item.categoryId);
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <CoverArt
                      src={item.coverUrl}
                      title={item.title}
                      kind={cat?.icon ?? 'other'}
                      size="xs"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{cat?.name ?? 'Разное'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {formatRussianDate(item.plannedDate)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          ~{formatDurationRu(getItemRemainingMinutes(item, cat))}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                    </div>
                  </div>
                  <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:items-center">
                    <button
                      type="button"
                      onClick={() => onStartItem(item.id)}
                      className="min-h-[44px] whitespace-nowrap rounded-lg bg-fern-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-fern-700 sm:min-h-0 sm:py-1.5 dark:bg-fern-500 dark:hover:bg-fern-600"
                    >
                      Начать
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditItem(item)}
                      className="min-h-[44px] whitespace-nowrap rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:py-1.5 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Изменить
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
