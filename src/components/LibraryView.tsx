import { useMemo, useState } from 'react';
import { Edit3, Image as ImageIcon, LayoutGrid, List, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { PRIORITY_META, STATUS_META } from '../data/defaults';
import type {
  LibraryLayout,
  MediaCategory,
  MediaItem,
  MediaStatus,
  SortOption,
} from '../types/media';
import { fetchCoverByTitle } from '../utils/mediaLookup';
import { formatRussianDate } from '../utils/storage';
import { CoverArt } from './CoverArt';

interface LibraryViewProps {
  mode: 'all' | 'completed';
  items: MediaItem[];
  categories: MediaCategory[];
  onIncrementProgress: (id: string, delta: number) => void;
  onStatusChange: (id: string, status: MediaStatus) => void;
  onBatchUpdateCovers?: (updates: Record<string, string>) => void;
  onEditItem: (item: MediaItem) => void;
  onDeleteItem: (id: string) => void;
  onAddNew: () => void;
}

export function LibraryView({
  mode,
  items,
  categories,
  onIncrementProgress,
  onStatusChange,
  onBatchUpdateCovers,
  onEditItem,
  onDeleteItem,
  onAddNew,
}: LibraryViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<MediaStatus | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortOption>(
    mode === 'completed' ? 'updatedAt' : 'priority',
  );
  const [layout, setLayout] = useState<LibraryLayout>('table');
  const [fetchingCovers, setFetchingCovers] = useState(false);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const missingCoversCount = useMemo(
    () =>
      items.filter(
        (it) =>
          !it.coverUrl &&
          (it.categoryId === 'movies' ||
            it.categoryId === 'series' ||
            it.categoryId === 'anime' ||
            it.categoryId === 'books'),
      ).length,
    [items],
  );

  const handleFetchMissingCovers = async () => {
    if (!onBatchUpdateCovers || fetchingCovers) return;
    const targets = items
      .filter(
        (it) =>
          !it.coverUrl &&
          (it.categoryId === 'movies' ||
            it.categoryId === 'series' ||
            it.categoryId === 'anime' ||
            it.categoryId === 'books'),
      )
      .slice(0, 16);
    if (targets.length === 0) return;
    setFetchingCovers(true);
    try {
      const updates: Record<string, string> = {};
      await Promise.all(
        targets.map(async (it) => {
          const found = await fetchCoverByTitle(it.title, it.categoryId, it.year);
          if (found) updates[it.id] = found;
        }),
      );
      if (Object.keys(updates).length > 0) {
        onBatchUpdateCovers(updates);
      }
    } finally {
      setFetchingCovers(false);
    }
  };

  const baseItems = useMemo(() => {
    if (mode === 'completed') {
      return items.filter((it) => it.status === 'completed');
    }
    return items;
  }, [items, mode]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseItems
      .filter((it) => {
        if (categoryFilter !== 'all' && it.categoryId !== categoryFilter) return false;
        if (mode === 'all' && statusFilter !== 'all' && it.status !== statusFilter) return false;
        if (!q) return true;
        const haystack = [
          it.title,
          it.creator ?? '',
          it.notes ?? '',
          it.sourceRef ?? '',
          it.tags.join(' '),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'priority': {
            const p = PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight;
            if (p !== 0) return p;
            return b.updatedAt.localeCompare(a.updatedAt);
          }
          case 'plannedDate': {
            const da = a.plannedDate ?? '9999-12-31';
            const db = b.plannedDate ?? '9999-12-31';
            return da.localeCompare(db);
          }
          case 'rating':
            return (b.rating ?? 0) - (a.rating ?? 0);
          case 'progress': {
            const pa = a.total > 0 ? a.progress / a.total : 0;
            const pb = b.total > 0 ? b.progress / b.total : 0;
            return pb - pa;
          }
          case 'title':
            return a.title.localeCompare(b.title, 'ru');
          case 'updatedAt':
          default:
            return (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt);
        }
      });
  }, [baseItems, categoryFilter, mode, search, sortBy, statusFilter]);

  const completedSummary = useMemo(() => {
    if (mode !== 'completed') return null;
    const rated = baseItems.filter((i) => typeof i.rating === 'number');
    const avg =
      rated.length > 0
        ? (rated.reduce((sum, i) => sum + (i.rating ?? 0), 0) / rated.length).toFixed(1)
        : '—';
    return { total: baseItems.length, ratedCount: rated.length, avg };
  }, [baseItems, mode]);

  const formatProgress = (item: MediaItem, cat?: MediaCategory) => {
    const unit = cat?.unit ?? 'ед.';
    const season = cat?.hasSeasons && item.season ? `С${item.season} · ` : '';
    if (item.total > 0) return `${season}${item.progress} / ${item.total} ${unit}`;
    return `${season}${item.progress} ${unit}`;
  };

  const renderCardGrid = (mobileOnly = false) => (
    <div
      className={
        mobileOnly
          ? 'grid grid-cols-1 gap-3.5 md:hidden'
          : 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'
      }
    >
      {filteredItems.map((item) => {
        const cat = catMap.get(item.categoryId);
        const pct =
          item.total > 0 ? Math.min(100, Math.round((item.progress / item.total) * 100)) : 0;
        const step = cat?.step ?? 1;

        return (
          <article
            key={item.id}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <div className="flex items-start gap-3">
                <CoverArt
                  src={item.coverUrl}
                  title={item.title}
                  kind={cat?.icon ?? 'other'}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>{cat?.name ?? 'Разное'}</span>
                        <span aria-hidden="true">·</span>
                        <span className={STATUS_META[item.status].toneClass}>
                          {STATUS_META[item.status].label}
                        </span>
                        {item.rating && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-300">
                              {item.rating}/10
                            </span>
                          </>
                        )}
                      </p>
                      <h3 className="mt-1 text-base font-semibold leading-snug text-slate-900 dark:text-slate-100">
                        {item.title}
                      </h3>
                      {(item.creator || item.year) && (
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {[item.creator, item.year].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onEditItem(item)}
                        className="flex h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:h-8 sm:w-8 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        aria-label={`Редактировать ${item.title}`}
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        className="flex h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:h-8 sm:w-8 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        aria-label={`Удалить ${item.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {item.notes && (
                <p className="mt-3 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">
                  {item.notes}
                </p>
              )}
              {item.sourceRef && (
                <p className="font-mono-tabular mt-2 truncate text-xs text-slate-400 dark:text-slate-500">
                  {item.sourceRef}
                </p>
              )}
            </div>

            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3.5 sm:mt-5 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-300">
                  {formatProgress(item, cat)}
                </span>
                <span className="font-mono-tabular text-slate-400">
                  {item.plannedDate ? formatRussianDate(item.plannedDate) : ''}
                </span>
              </div>
              {item.total > 0 && (
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 sm:h-1.5 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-fern-600 dark:bg-fern-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}
              {item.status !== 'completed' && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => onIncrementProgress(item.id, step)}
                    className="font-mono-tabular min-h-[40px] rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:px-2.5 sm:py-1 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    +{step} {cat?.unit ?? 'ед.'}
                  </button>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      {mode === 'completed' && completedSummary && (
        <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          <div className="px-5 py-3.5 sm:py-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Завершено всего</p>
            <p className="font-mono-tabular mt-1 text-xl font-semibold text-slate-900 sm:text-2xl dark:text-slate-100">
              {completedSummary.total}
            </p>
          </div>
          <div className="px-5 py-3.5 sm:py-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Средняя оценка</p>
            <p className="font-mono-tabular mt-1 text-xl font-semibold text-slate-900 sm:text-2xl dark:text-slate-100">
              {completedSummary.avg} {completedSummary.avg !== '—' ? '/ 10' : ''}
            </p>
          </div>
          <div className="px-5 py-3.5 sm:py-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">С оценкой</p>
            <p className="font-mono-tabular mt-1 text-xl font-semibold text-slate-900 sm:text-2xl dark:text-slate-100">
              {completedSummary.ratedCount}
            </p>
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по названию, автору, тегу..."
              className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:bg-white focus:outline-none sm:min-h-0 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-950"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'all' && (
              <select
                aria-label="Фильтр по статусу"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as MediaStatus | 'all')}
                className="min-h-[44px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-fern-600 focus:outline-none sm:min-h-0 sm:flex-none sm:text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="all">Все статусы</option>
                {(Object.keys(STATUS_META) as MediaStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {STATUS_META[st].label}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Сортировка"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-h-[44px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-fern-600 focus:outline-none sm:min-h-0 sm:flex-none sm:text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="priority">По приоритету</option>
              <option value="plannedDate">По дате плана</option>
              <option value="updatedAt">По дате обновления</option>
              <option value="progress">По прогрессу</option>
              <option value="rating">По оценке</option>
              <option value="title">По алфавиту</option>
            </select>

            {onBatchUpdateCovers && missingCoversCount > 0 && (
              <button
                type="button"
                onClick={handleFetchMissingCovers}
                disabled={fetchingCovers}
                className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:min-h-[34px] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                title="Подобрать обложки для записей без постера"
              >
                {fetchingCovers ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Обложки ({missingCoversCount})</span>
              </button>
            )}

            <div className="hidden items-center rounded-lg border border-slate-200 p-0.5 md:flex dark:border-slate-700">
              <button
                type="button"
                onClick={() => setLayout('table')}
                aria-label="Вид: таблица"
                className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                  layout === 'table'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setLayout('cards')}
                aria-label="Вид: карточки"
                className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                  layout === 'cards'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Category segmented buttons (horizontal scroll on mobile) */}
        <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-3 sm:flex-wrap sm:overflow-visible dark:border-slate-800">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-0 ${
              categoryFilter === 'all'
                ? 'bg-fern-600 text-white dark:bg-fern-500'
                : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Все ({baseItems.length})
          </button>
          {categories.map((cat) => {
            const count = baseItems.filter((i) => i.categoryId === cat.id).length;
            if (count === 0 && cat.isCustom) return null;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-0 ${
                  categoryFilter === cat.id
                    ? 'bg-fern-600 text-white dark:bg-fern-500'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {cat.name} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty State */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Ничего не найдено
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Измените параметры поиска или добавьте новую запись.
          </p>
          <button
            type="button"
            onClick={onAddNew}
            className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-fern-600 px-4 py-2 text-sm font-medium text-white hover:bg-fern-700 dark:bg-fern-500 dark:hover:bg-fern-600"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Добавить запись
          </button>
        </div>
      ) : layout === 'table' ? (
        <>
          {/* Mobile automatically gets touch cards instead of horizontal-scrolling table */}
          {renderCardGrid(true)}

          {/* Dense Desktop Table View */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="px-5 py-3">Название и детали</th>
                  <th className="px-4 py-3">Статус</th>
                  <th className="px-4 py-3 text-right">Прогресс</th>
                  <th className="px-4 py-3 text-right">
                    {mode === 'completed' ? 'Оценка' : 'План'}
                  </th>
                  <th className="px-4 py-3 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredItems.map((item) => {
                  const cat = catMap.get(item.categoryId);
                  const step = cat?.step ?? 1;
                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <CoverArt
                            src={item.coverUrl}
                            title={item.title}
                            kind={cat?.icon ?? 'other'}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onEditItem(item)}
                              className="text-left font-semibold text-slate-900 hover:text-fern-600 dark:text-slate-100 dark:hover:text-fern-400"
                            >
                              {item.title}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                              <span>{cat?.name ?? 'Разное'}</span>
                              {item.creator && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{item.creator}</span>
                                </>
                              )}
                              {item.year && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-tabular">{item.year}</span>
                                </>
                              )}
                              {item.tags.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{item.tags.join(', ')}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 align-middle">
                        <select
                          aria-label={`Статус для ${item.title}`}
                          value={item.status}
                          onChange={(e) => onStatusChange(item.id, e.target.value as MediaStatus)}
                          className={`rounded-md border border-transparent bg-transparent py-1 pr-2 text-xs font-medium hover:border-slate-200 focus:border-fern-600 focus:outline-none dark:hover:border-slate-700 ${STATUS_META[item.status].toneClass}`}
                        >
                          {(Object.keys(STATUS_META) as MediaStatus[]).map((st) => (
                            <option
                              key={st}
                              value={st}
                              className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                            >
                              {STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-4 py-3 text-right align-middle">
                        <div className="inline-flex items-center gap-2">
                          <span className="font-mono-tabular text-xs font-medium text-slate-700 dark:text-slate-300">
                            {formatProgress(item, cat)}
                          </span>
                          {item.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => onIncrementProgress(item.id, step)}
                              className="font-mono-tabular rounded border border-slate-200 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              title={`Добавить +${step} ${cat?.unit ?? ''}`}
                            >
                              +{step}
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right align-middle">
                        <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                          {mode === 'completed'
                            ? item.rating
                              ? `${item.rating} / 10`
                              : '—'
                            : formatRussianDate(item.plannedDate)}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right align-middle">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            aria-label={`Редактировать ${item.title}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                            aria-label={`Удалить ${item.title}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        renderCardGrid(false)
      )}
    </div>
  );
}
