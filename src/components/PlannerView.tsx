import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Calendar, Clock, Edit3, Play } from 'lucide-react';
import { PRIORITY_META, STATUS_META } from '../data/defaults';
import type { MediaCategory, MediaItem } from '../types/media';
import {
  formatRussianDate,
  isOverdue,
  isWithinDays,
  offsetDateISO,
  todayISO,
} from '../utils/storage';
import {
  buildFreeTimePlan,
  estimateQueueDays,
  formatDurationRu,
  getItemRemainingMinutes,
  sortQueueItems,
} from '../utils/timePlanner';
import { CategoryIcon } from './CategoryIcon';
import { CoverArt } from './CoverArt';

interface PlannerViewProps {
  items: MediaItem[];
  categories: MediaCategory[];
  onReschedule: (id: string, plannedDate?: string) => void;
  onMoveQueue: (id: string, direction: 'up' | 'down') => void;
  onStartItem: (id: string) => void;
  onEditItem: (item: MediaItem) => void;
}

const FREE_TIME_PRESETS = [
  { label: '30 мин', minutes: 30 },
  { label: '1 час', minutes: 60 },
  { label: '2 часа', minutes: 120 },
  { label: 'Вечер (3 ч)', minutes: 180 },
  { label: 'Выходные (6 ч)', minutes: 360 },
];

export function PlannerView({
  items,
  categories,
  onReschedule,
  onMoveQueue,
  onStartItem,
  onEditItem,
}: PlannerViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [freeMinutes, setFreeMinutes] = useState<number>(120);
  const [dailyPaceMinutes, setDailyPaceMinutes] = useState<number>(90);
  const [allowPartial, setAllowPartial] = useState<boolean>(false);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const today = todayISO();

  const freeTimePlan = useMemo(
    () =>
      buildFreeTimePlan(items, categories, freeMinutes, {
        categoryFilter,
        allowPartial,
      }),
    [items, categories, freeMinutes, categoryFilter, allowPartial],
  );

  const paceEstimate = useMemo(
    () => estimateQueueDays(freeTimePlan.queueTotalMinutes, dailyPaceMinutes),
    [freeTimePlan.queueTotalMinutes, dailyPaceMinutes],
  );

  const openItems = useMemo(
    () =>
      sortQueueItems(
        items.filter(
          (it) =>
            (it.status === 'planned' ||
              it.status === 'in_progress' ||
              it.status === 'on_hold') &&
            (categoryFilter === 'all' || it.categoryId === categoryFilter),
        ),
      ),
    [items, categoryFilter],
  );

  const dueNow = openItems.filter((it) => Boolean(it.plannedDate && it.plannedDate <= today));
  const thisWeek = openItems.filter(
    (it) => it.plannedDate && it.plannedDate > today && isWithinDays(it.plannedDate, 7),
  );
  const laterScheduled = openItems.filter(
    (it) => it.plannedDate && !isWithinDays(it.plannedDate, 7) && it.plannedDate > today,
  );
  const unscheduled = openItems.filter((it) => !it.plannedDate);

  const sections: { title: string; subtitle: string; rows: MediaItem[] }[] = [
    {
      title: 'На сегодня и просрочено',
      subtitle: 'То, что стоит посмотреть или прочитать в первую очередь',
      rows: dueNow,
    },
    {
      title: 'Ближайшие 7 дней',
      subtitle: 'План на текущую неделю',
      rows: thisWeek,
    },
    {
      title: 'Позже по календарю',
      subtitle: 'Запланировано на будущие даты',
      rows: laterScheduled,
    },
    {
      title: 'Общая очередь без даты',
      subtitle: 'Порядок задаётся приоритетом и стрелками очереди',
      rows: unscheduled,
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Free-Time Watch Planner Feature */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-fern-600 dark:text-fern-400">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>Расчёт очереди по свободному времени</span>
            </div>
            <h2 className="mt-1 text-base font-semibold text-slate-900 sm:text-lg dark:text-slate-100">
              Что успею посмотреть и сколько займёт вся очередь
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Укажите свободное окно — система подберёт серии и фильмы из вашей очереди с учётом
              средней длительности.
            </p>
          </div>

          <div className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Осталось в выбранной очереди ({freeTimePlan.queueItemCount})
            </p>
            <p className="font-mono-tabular mt-0.5 text-xl font-semibold text-slate-900 dark:text-slate-100">
              {formatDurationRu(freeTimePlan.queueTotalMinutes)}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 lg:grid-cols-12 dark:border-slate-800">
          <div className="space-y-3 lg:col-span-5">
            <div>
              <label
                htmlFor="free-minutes-input"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Свободное время сейчас (в минутах)
              </label>
              <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
                {FREE_TIME_PRESETS.map((preset) => (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() => setFreeMinutes(preset.minutes)}
                    className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-0 ${
                      freeMinutes === preset.minutes
                        ? 'bg-fern-600 text-white dark:bg-fern-500'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="mt-2.5 flex items-center gap-3">
                <input
                  id="free-minutes-input"
                  type="number"
                  min={5}
                  max={3000}
                  step={5}
                  value={freeMinutes}
                  onChange={(e) => setFreeMinutes(Math.max(5, Number(e.target.value) || 5))}
                  className="font-mono-tabular min-h-[44px] w-28 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:min-h-0 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                  = {formatDurationRu(freeMinutes)}
                </span>
              </div>
            </div>

            <label className="flex min-h-[44px] items-center gap-2.5 text-xs text-slate-600 sm:min-h-0 dark:text-slate-400">
              <input
                type="checkbox"
                checked={allowPartial}
                onChange={(e) => setAllowPartial(e.target.checked)}
                className="h-5 w-5 rounded border-slate-300 text-fern-600 focus:ring-fern-600 sm:h-4 sm:w-4"
              />
              Включать частичный просмотр, если фильм не влезает целиком
            </label>

            <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
              <label
                htmlFor="daily-pace-input"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Темп в день (минут), чтобы закрыть всю очередь:
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  id="daily-pace-input"
                  type="number"
                  min={15}
                  max={720}
                  step={15}
                  value={dailyPaceMinutes}
                  onChange={(e) =>
                    setDailyPaceMinutes(Math.max(15, Number(e.target.value) || 15))
                  }
                  className="font-mono-tabular min-h-[44px] w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:min-h-0 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {paceEstimate.days === 0
                    ? 'Очередь уже пуста'
                    : `Займёт ${paceEstimate.days} дн. (до ${formatRussianDate(
                        paceEstimate.finishDateISO,
                      )})`}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                План на {formatDurationRu(freeTimePlan.freeMinutes)}
              </span>
              <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                Занято: {formatDurationRu(freeTimePlan.totalUsedMinutes)} · Свободно:{' '}
                {formatDurationRu(freeTimePlan.leftoverMinutes)}
              </span>
            </div>

            {freeTimePlan.entries.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                За выбранное время не помещается ни один целый элемент очереди. Увеличьте окно или
                разрешите частичный просмотр.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {freeTimePlan.entries.map((entry) => (
                  <div
                    key={entry.item.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CoverArt
                        src={entry.item.coverUrl}
                        title={entry.item.title}
                        kind={entry.category?.icon ?? 'other'}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {entry.item.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {entry.category?.name ?? 'Разное'} ·{' '}
                          {entry.item.categoryId === 'movies'
                            ? entry.isWholeCompletion
                              ? 'целиком'
                              : `${entry.unitsToConsume} мин`
                            : `${entry.unitsToConsume} ${entry.unitLabel}`}
                          {entry.isWholeCompletion ? ' · закроет запись полностью' : ''}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-tabular shrink-0 text-xs font-semibold text-fern-700 dark:text-fern-400">
                      {formatDurationRu(entry.minutesUsed)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Category segmented filter (horizontal scroll on mobile) */}
      <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 sm:flex-wrap sm:overflow-visible dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors sm:min-h-0 ${
            categoryFilter === 'all'
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
          }`}
        >
          Все категории
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategoryFilter(cat.id)}
            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors sm:min-h-0 ${
              categoryFilter === cat.id
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {openItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <Calendar className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            В очереди по выбранному фильтру пока пусто
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Добавьте фильмы, сериалы или книги — они появятся здесь для расчёта времени и очереди.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {sections.map((section) => {
            if (section.rows.length === 0) return null;
            return (
              <section key={section.title} className="space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {section.title}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {section.subtitle}
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs font-medium text-slate-500 dark:text-slate-400">
                    {section.rows.length}
                  </span>
                </div>

                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                  {section.rows.map((item) => {
                    const cat = catMap.get(item.categoryId);
                    const overdue = isOverdue(item.plannedDate) && item.status !== 'completed';
                    const remainingMin = getItemRemainingMinutes(item, cat);

                    return (
                      <div
                        key={item.id}
                        className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <CoverArt
                            src={item.coverUrl}
                            title={item.title}
                            kind={cat?.icon ?? 'other'}
                            size="xs"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                              <CategoryIcon
                                kind={cat?.icon ?? 'other'}
                                className="h-3.5 w-3.5 shrink-0 text-slate-400"
                              />
                              <span>{cat?.name ?? 'Разное'}</span>
                              <span aria-hidden="true">·</span>
                              <span className={STATUS_META[item.status].toneClass}>
                                {STATUS_META[item.status].label}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className={PRIORITY_META[item.priority].toneClass}>
                                {PRIORITY_META[item.priority].label}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">
                                Осталось: {formatDurationRu(remainingMin)}
                              </span>
                              {item.plannedDate && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={`font-mono-tabular ${
                                      overdue ? 'font-medium text-amber-700 dark:text-amber-400' : ''
                                    }`}
                                  >
                                    {formatRussianDate(item.plannedDate)}
                                    {overdue ? ' (сдвинулось)' : ''}
                                  </span>
                                </>
                              )}
                            </div>
                            <p className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {item.title}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onMoveQueue(item.id, 'up')}
                              className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 sm:h-8 sm:w-8 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                              aria-label={`Поднять ${item.title} выше в очереди`}
                              title="Выше в очереди"
                            >
                              <ArrowUp className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onMoveQueue(item.id, 'down')}
                              className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 sm:h-8 sm:w-8 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                              aria-label={`Опустить ${item.title} ниже в очереди`}
                              title="Ниже в очереди"
                            >
                              <ArrowDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => onReschedule(item.id, today)}
                            className="min-h-[40px] whitespace-nowrap rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-0 sm:px-2.5 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Сегодня
                          </button>
                          <button
                            type="button"
                            onClick={() => onReschedule(item.id, offsetDateISO(1))}
                            className="min-h-[40px] whitespace-nowrap rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-0 sm:px-2.5 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Завтра
                          </button>
                          <input
                            type="date"
                            aria-label={`Выбрать дату для ${item.title}`}
                            value={item.plannedDate ?? ''}
                            onChange={(e) =>
                              onReschedule(item.id, e.target.value || undefined)
                            }
                            className="font-mono-tabular min-h-[40px] rounded-md border border-slate-200 bg-white px-2.5 py-1 text-sm text-slate-700 focus:border-fern-600 focus:outline-none sm:min-h-0 sm:px-2 sm:text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                          />
                          {item.status !== 'in_progress' && (
                            <button
                              type="button"
                              onClick={() => onStartItem(item.id)}
                              className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-md bg-fern-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-fern-700 sm:min-h-0 sm:px-2.5 dark:bg-fern-500 dark:hover:bg-fern-600"
                            >
                              <Play className="h-3 w-3" aria-hidden="true" />
                              Начать
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            className="flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:h-8 sm:w-8 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            aria-label={`Редактировать ${item.title}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
