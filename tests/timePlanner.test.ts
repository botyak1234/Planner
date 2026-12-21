import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../src/data/defaults';
import type { MediaItem } from '../src/types/media';
import {
  buildFreeTimePlan,
  estimateQueueDays,
  formatDurationRu,
  getItemRemainingMinutes,
} from '../src/utils/timePlanner';

function makeItem(overrides: Partial<MediaItem>): MediaItem {
  const now = '2026-12-12T10:00:00.000Z';
  return {
    id: 'id-1',
    title: 'Test Title',
    categoryId: 'series',
    status: 'planned',
    priority: 'normal',
    progress: 0,
    total: 10,
    queueOrder: 1,
    tags: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('timePlanner', () => {
  it('formats durations cleanly in Russian', () => {
    expect(formatDurationRu(45)).toBe('45 мин');
    expect(formatDurationRu(60)).toBe('1 ч');
    expect(formatDurationRu(135)).toBe('2 ч 15 мин');
    expect(formatDurationRu(0)).toBe('0 мин');
  });

  it('computes remaining watch time for series and movies', () => {
    const seriesCat = DEFAULT_CATEGORIES.find((c) => c.id === 'series');
    const movieCat = DEFAULT_CATEGORIES.find((c) => c.id === 'movies');

    const series = makeItem({
      categoryId: 'series',
      status: 'in_progress',
      progress: 4,
      total: 10,
      avgEpisodeMinutes: 50,
    });
    expect(getItemRemainingMinutes(series, seriesCat)).toBe(300);

    const movie = makeItem({
      categoryId: 'movies',
      status: 'planned',
      progress: 20,
      total: 140,
      durationMinutes: 140,
    });
    expect(getItemRemainingMinutes(movie, movieCat)).toBe(120);

    const done = makeItem({ status: 'completed', progress: 10, total: 10 });
    expect(getItemRemainingMinutes(done, seriesCat)).toBe(0);
  });

  it('builds a free-time plan fitting whole episodes and movies in queue order', () => {
    const items: MediaItem[] = [
      makeItem({
        id: 's1',
        title: 'Сериал А',
        categoryId: 'series',
        status: 'in_progress',
        priority: 'high',
        progress: 8,
        total: 10, // 2 eps left * 50 = 100 min
        avgEpisodeMinutes: 50,
        queueOrder: 1,
      }),
      makeItem({
        id: 'm1',
        title: 'Длинный фильм',
        categoryId: 'movies',
        status: 'planned',
        priority: 'high',
        progress: 0,
        total: 160,
        durationMinutes: 160,
        queueOrder: 2,
      }),
      makeItem({
        id: 'a1',
        title: 'Короткое аниме',
        categoryId: 'anime',
        status: 'planned',
        priority: 'normal',
        progress: 0,
        total: 12,
        avgEpisodeMinutes: 20,
        queueOrder: 3,
      }),
    ];

    // 130 minutes: fits 2 episodes of Сериал А (100 min), skips 160-min movie, fits 1 episode of Короткое аниме (20 min)
    const plan = buildFreeTimePlan(items, DEFAULT_CATEGORIES, 130, {
      allowPartial: false,
    });

    expect(plan.entries).toHaveLength(2);
    expect(plan.entries[0].item.id).toBe('s1');
    expect(plan.entries[0].unitsToConsume).toBe(2);
    expect(plan.entries[0].isWholeCompletion).toBe(true);
    expect(plan.entries[1].item.id).toBe('a1');
    expect(plan.entries[1].unitsToConsume).toBe(1);
    expect(plan.totalUsedMinutes).toBe(120);
    expect(plan.leftoverMinutes).toBe(10);
    expect(plan.queueTotalMinutes).toBe(100 + 160 + 240);
  });

  it('supports partial movie watching when allowPartial is enabled', () => {
    const items: MediaItem[] = [
      makeItem({
        id: 'm1',
        title: 'Фильм',
        categoryId: 'movies',
        status: 'planned',
        priority: 'high',
        durationMinutes: 150,
        total: 150,
      }),
    ];

    const strictPlan = buildFreeTimePlan(items, DEFAULT_CATEGORIES, 60, {
      allowPartial: false,
    });
    expect(strictPlan.entries).toHaveLength(0);

    const partialPlan = buildFreeTimePlan(items, DEFAULT_CATEGORIES, 60, {
      allowPartial: true,
    });
    expect(partialPlan.entries).toHaveLength(1);
    expect(partialPlan.entries[0].minutesUsed).toBe(60);
    expect(partialPlan.entries[0].isWholeCompletion).toBe(false);
  });

  it('estimates days needed at a given daily pace', () => {
    const res = estimateQueueDays(270, 90);
    expect(res.days).toBe(3);
    expect(res.finishDateISO).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(estimateQueueDays(0, 90).days).toBe(0);
  });
});
