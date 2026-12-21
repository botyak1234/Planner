import type { MediaCategory, MediaItem } from '../types/media';
import { PRIORITY_META } from '../data/defaults';

export interface TimePlanEntry {
  item: MediaItem;
  category?: MediaCategory;
  unitsToConsume: number;
  unitLabel: string;
  minutesUsed: number;
  isWholeCompletion: boolean;
  unitMinutes: number;
}

export interface FreeTimePlan {
  freeMinutes: number;
  totalUsedMinutes: number;
  leftoverMinutes: number;
  entries: TimePlanEntry[];
  queueTotalMinutes: number;
  queueItemCount: number;
}

export function getDefaultUnitMinutes(category?: MediaCategory): number {
  if (!category) return 45;
  if (category.defaultUnitMinutes && category.defaultUnitMinutes > 0) {
    return category.defaultUnitMinutes;
  }
  switch (category.id) {
    case 'movies':
      return 120;
    case 'series':
      return 48;
    case 'anime':
      return 24;
    case 'books':
      return 2; // ~2 минуты на страницу
    case 'games':
      return 60; // 1 час = 60 минут
    case 'courses':
      return 35;
    default:
      return 30;
  }
}

export function getItemUnitMinutes(
  item: MediaItem,
  category?: MediaCategory,
): number {
  if (item.avgEpisodeMinutes && item.avgEpisodeMinutes > 0) {
    return item.avgEpisodeMinutes;
  }
  return getDefaultUnitMinutes(category);
}

export function getItemTotalMinutes(
  item: MediaItem,
  category?: MediaCategory,
): number {
  if (item.categoryId === 'movies') {
    return Math.max(
      0,
      item.durationMinutes || item.total || getDefaultUnitMinutes(category),
    );
  }
  const unitMin = getItemUnitMinutes(item, category);
  if (item.total > 0) {
    return item.total * unitMin;
  }
  return item.durationMinutes || unitMin;
}

export function getItemRemainingMinutes(
  item: MediaItem,
  category?: MediaCategory,
): number {
  if (item.status === 'completed' || item.status === 'dropped') {
    return 0;
  }
  if (item.categoryId === 'movies') {
    const totalMin = getItemTotalMinutes(item, category);
    return Math.max(0, totalMin - item.progress);
  }
  const unitMin = getItemUnitMinutes(item, category);
  if (item.total > 0) {
    const remainingUnits = Math.max(0, item.total - item.progress);
    return remainingUnits * unitMin;
  }
  return item.durationMinutes && item.durationMinutes > 0
    ? item.durationMinutes
    : unitMin;
}

export function formatDurationRu(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe < 60) return `${safe} мин`;
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (mins === 0) return `${hours} ч`;
  return `${hours} ч ${mins} мин`;
}

export function sortQueueItems(items: MediaItem[]): MediaItem[] {
  return [...items].sort((a, b) => {
    if (a.status === 'in_progress' && b.status !== 'in_progress') return -1;
    if (b.status === 'in_progress' && a.status !== 'in_progress') return 1;
    const pDiff = PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight;
    if (pDiff !== 0) return pDiff;
    if (a.plannedDate && b.plannedDate && a.plannedDate !== b.plannedDate) {
      return a.plannedDate.localeCompare(b.plannedDate);
    }
    if (a.plannedDate && !b.plannedDate) return -1;
    if (!a.plannedDate && b.plannedDate) return 1;
    return a.queueOrder - b.queueOrder;
  });
}

export function buildFreeTimePlan(
  items: MediaItem[],
  categories: MediaCategory[],
  freeMinutes: number,
  options?: { categoryFilter?: string; allowPartial?: boolean },
): FreeTimePlan {
  const safeFree = Math.max(0, Math.round(freeMinutes));
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const allowPartial = options?.allowPartial ?? false;

  const queue = sortQueueItems(
    items.filter(
      (it) =>
        (it.status === 'planned' || it.status === 'in_progress') &&
        (!options?.categoryFilter ||
          options.categoryFilter === 'all' ||
          it.categoryId === options.categoryFilter),
    ),
  );

  let queueTotalMinutes = 0;
  for (const item of queue) {
    queueTotalMinutes += getItemRemainingMinutes(item, catMap.get(item.categoryId));
  }

  let budget = safeFree;
  const entries: TimePlanEntry[] = [];

  for (const item of queue) {
    if (budget <= 0) break;
    const cat = catMap.get(item.categoryId);
    const remainingMin = getItemRemainingMinutes(item, cat);
    if (remainingMin <= 0) continue;

    if (item.categoryId === 'movies') {
      if (remainingMin <= budget) {
        entries.push({
          item,
          category: cat,
          unitsToConsume: remainingMin,
          unitLabel: 'мин.',
          minutesUsed: remainingMin,
          isWholeCompletion: true,
          unitMinutes: 1,
        });
        budget -= remainingMin;
      } else if (allowPartial && budget >= 20) {
        entries.push({
          item,
          category: cat,
          unitsToConsume: budget,
          unitLabel: 'мин. (часть)',
          minutesUsed: budget,
          isWholeCompletion: false,
          unitMinutes: 1,
        });
        budget = 0;
      }
      continue;
    }

    const unitMin = getItemUnitMinutes(item, cat);
    const maxUnitsAffordable = Math.floor(budget / unitMin);
    if (maxUnitsAffordable <= 0) {
      if (allowPartial && budget >= 15 && unitMin > budget) {
        entries.push({
          item,
          category: cat,
          unitsToConsume: 1,
          unitLabel: `${cat?.unit ?? 'ед.'} (начать)`,
          minutesUsed: budget,
          isWholeCompletion: false,
          unitMinutes: unitMin,
        });
        budget = 0;
      }
      continue;
    }

    const remainingUnits =
      item.total > 0 ? Math.max(1, item.total - item.progress) : 1;
    const unitsToWatch = Math.min(remainingUnits, maxUnitsAffordable);
    const minutesUsed = unitsToWatch * unitMin;

    entries.push({
      item,
      category: cat,
      unitsToConsume: unitsToWatch,
      unitLabel: cat?.unit ?? 'ед.',
      minutesUsed,
      isWholeCompletion: item.total > 0 && unitsToWatch >= remainingUnits,
      unitMinutes: unitMin,
    });
    budget -= minutesUsed;
  }

  const totalUsedMinutes = safeFree - budget;

  return {
    freeMinutes: safeFree,
    totalUsedMinutes,
    leftoverMinutes: budget,
    entries,
    queueTotalMinutes,
    queueItemCount: queue.length,
  };
}

export function estimateQueueDays(
  totalRemainingMinutes: number,
  minutesPerDay: number,
): { days: number; finishDateISO: string } {
  const safeDaily = Math.max(1, Math.round(minutesPerDay));
  const days =
    totalRemainingMinutes <= 0
      ? 0
      : Math.ceil(totalRemainingMinutes / safeDaily);

  const d = new Date();
  d.setDate(d.getDate() + Math.max(0, days - 1));
  const finishDateISO = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(d.getDate()).padStart(2, '0')}`;

  return { days, finishDateISO };
}
