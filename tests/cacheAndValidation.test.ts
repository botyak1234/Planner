import { describe, expect, it } from 'vitest';
import { cacheService } from '../src/server/cache/cacheService.ts';
import {
  batchCoversSchema,
  categoryInputSchema,
  mediaItemInputSchema,
  patchMediaItemSchema,
  recommendRequestSchema,
  reorderQueueSchema,
  syncImportSchema,
  themeSchema,
} from '../src/server/gateway/validation.ts';

describe('cacheService in-memory fallback', () => {
  it('stores, retrieves, deletes, and invalidates by prefix', async () => {
    const keyA = 'test:lib:1';
    const keyB = 'test:lib:2';
    const keyOther = 'test:other:1';

    await cacheService.set(keyA, { count: 3 }, 60);
    await cacheService.set(keyB, { count: 7 }, 60);
    await cacheService.set(keyOther, { ok: true }, 60);

    expect(await cacheService.get<{ count: number }>(keyA)).toEqual({ count: 3 });
    expect(await cacheService.get<{ count: number }>(keyB)).toEqual({ count: 7 });

    await cacheService.del(keyA);
    expect(await cacheService.get(keyA)).toBeNull();

    await cacheService.invalidatePrefix('test:lib:');
    expect(await cacheService.get(keyB)).toBeNull();
    expect(await cacheService.get<{ ok: boolean }>(keyOther)).toEqual({ ok: true });

    await cacheService.del(keyOther);
  });
});

describe('API Gateway Zod validation schemas', () => {
  it('validates recommendation query bounds', () => {
    expect(recommendRequestSchema.safeParse({ query: 'ок' }).success).toBe(false);
    const valid = recommendRequestSchema.safeParse({
      query: 'хочу старый уютный новогодний фильм',
      excludeTitles: ['Один дома'],
    });
    expect(valid.success).toBe(true);
  });

  it('validates media item creation and rejects invalid values', () => {
    expect(
      mediaItemInputSchema.safeParse({ title: '', categoryId: 'movies' }).success,
    ).toBe(false);

    const parsed = mediaItemInputSchema.safeParse({
      title: 'Интерстеллар',
      categoryId: 'movies',
      status: 'planned',
      priority: 'high',
      progress: 0,
      total: 1,
      durationMinutes: 169,
      year: '2014',
      tags: ['фантастика'],
    });
    expect(parsed.success).toBe(true);
  });

  it('validates partial progress patch, reorder, batch covers, category, sync, and theme', () => {
    expect(
      patchMediaItemSchema.safeParse({ progress: 5, status: 'in_progress' }).success,
    ).toBe(true);
    expect(patchMediaItemSchema.safeParse({ progress: -1 }).success).toBe(false);

    expect(reorderQueueSchema.safeParse({ orderedIds: ['a', 'b'] }).success).toBe(true);
    expect(reorderQueueSchema.safeParse({ orderedIds: [] }).success).toBe(false);

    expect(
      batchCoversSchema.safeParse({
        updates: { 'id-1': 'https://example.com/poster.jpg' },
      }).success,
    ).toBe(true);

    expect(
      categoryInputSchema.safeParse({
        id: 'podcasts',
        name: 'Подкасты',
        unit: 'выпуск',
        step: 1,
        icon: 'other',
      }).success,
    ).toBe(true);
    expect(
      categoryInputSchema.safeParse({
        id: 'невалидный slug!',
        name: 'Тест',
        unit: 'шт',
      }).success,
    ).toBe(false);

    expect(
      syncImportSchema.safeParse({ mode: 'merge', categories: [], items: [] }).success,
    ).toBe(true);

    expect(themeSchema.safeParse({ theme: 'dark' }).success).toBe(true);
    expect(themeSchema.safeParse({ theme: 'blue' }).success).toBe(false);
  });
});
