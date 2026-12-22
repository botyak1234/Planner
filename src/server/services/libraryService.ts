import crypto from 'node:crypto';
import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { categories, mediaItems, users } from '../../db/schema.ts';
import type {
  CategoryIconKind,
  MediaCategory,
  MediaItem,
  MediaPriority,
  MediaStatus,
} from '../../types/media.ts';
import { sanitizeCoverUrl } from '../../utils/mediaLookup.ts';
import { eventBroker } from '../broker/eventBroker.ts';
import { cacheService } from '../cache/cacheService.ts';

function libraryCacheKey(userId: number): string {
  return `library:user:${userId}`;
}

function mapCategoryRow(row: typeof categories.$inferSelect): MediaCategory {
  return {
    id: row.slug,
    name: row.name,
    unit: row.unit,
    step: row.step,
    hasSeasons: row.hasSeasons,
    defaultUnitMinutes: row.defaultUnitMinutes ?? undefined,
    icon: row.icon as CategoryIconKind,
    isCustom: row.isCustom,
  };
}

function mapItemRow(row: typeof mediaItems.$inferSelect): MediaItem {
  return {
    id: row.clientId,
    title: row.title,
    categoryId: row.categoryId,
    status: row.status as MediaStatus,
    priority: row.priority as MediaPriority,
    progress: row.progress,
    total: row.total,
    season: row.season ?? undefined,
    avgEpisodeMinutes: row.avgEpisodeMinutes ?? undefined,
    durationMinutes: row.durationMinutes ?? undefined,
    creator: row.creator ?? undefined,
    year: row.year ?? undefined,
    plannedDate: row.plannedDate ?? undefined,
    queueOrder: row.queueOrder,
    rating: row.rating ?? undefined,
    tags: Array.isArray(row.tags) ? row.tags : [],
    notes: row.notes ?? undefined,
    sourceRef: row.sourceRef ?? undefined,
    coverUrl: row.coverUrl ?? undefined,
    completedAt: row.completedAt ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function invalidateUserLibraryCache(userId: number): Promise<void> {
  await cacheService.del(libraryCacheKey(userId));
}

export async function getUserLibrary(userId: number): Promise<{
  theme: 'light' | 'dark';
  categories: MediaCategory[];
  items: MediaItem[];
}> {
  const key = libraryCacheKey(userId);
  const cached = await cacheService.get<{
    theme: 'light' | 'dark';
    categories: MediaCategory[];
    items: MediaItem[];
  }>(key);
  if (cached) return cached;

  try {
    const [userRows, catRows, itemRows] = await Promise.all([
      db.select({ theme: users.theme }).from(users).where(eq(users.id, userId)).limit(1),
      db
        .select()
        .from(categories)
        .where(eq(categories.userId, userId))
        .orderBy(asc(categories.id)),
      db
        .select()
        .from(mediaItems)
        .where(eq(mediaItems.userId, userId))
        .orderBy(desc(mediaItems.updatedAt)),
    ]);

    const result = {
      theme: (userRows[0]?.theme === 'dark' ? 'dark' : 'light') as 'light' | 'dark',
      categories: catRows.map(mapCategoryRow),
      items: itemRows.map(mapItemRow),
    };

    await cacheService.set(key, result, 300);
    return result;
  } catch (error) {
    console.error('Failed to load user library:', error);
    throw new Error('Не удалось загрузить библиотеку из базы данных.', { cause: error });
  }
}

export interface UpsertMediaInput {
  id?: string;
  title: string;
  categoryId: string;
  status: MediaStatus;
  priority: MediaPriority;
  progress: number;
  total: number;
  season?: number;
  avgEpisodeMinutes?: number;
  durationMinutes?: number;
  creator?: string;
  year?: string;
  plannedDate?: string;
  rating?: number;
  tags: string[];
  notes?: string;
  sourceRef?: string;
  coverUrl?: string;
  completedAt?: string;
}

export async function upsertMediaItem(
  userId: number,
  input: UpsertMediaInput,
): Promise<MediaItem> {
  try {
    const safeCover = sanitizeCoverUrl(input.coverUrl) ?? null;
    const isEdit = Boolean(input.id);
    const clientId = input.id?.trim() || `media-${crypto.randomUUID().slice(0, 12)}`;

    let queueOrder = 1;
    if (!isEdit) {
      const existing = await db
        .select({ queueOrder: mediaItems.queueOrder })
        .from(mediaItems)
        .where(eq(mediaItems.userId, userId));
      queueOrder = existing.reduce((max, r) => Math.max(max, r.queueOrder), 0) + 1;
    }

    const [saved] = await db
      .insert(mediaItems)
      .values({
        clientId,
        userId,
        title: input.title,
        categoryId: input.categoryId,
        status: input.status,
        priority: input.priority,
        progress: Math.max(0, Math.round(input.progress)),
        total: Math.max(0, Math.round(input.total)),
        season: input.season ?? null,
        avgEpisodeMinutes: input.avgEpisodeMinutes ?? null,
        durationMinutes: input.durationMinutes ?? null,
        creator: input.creator ?? null,
        year: input.year ?? null,
        plannedDate: input.plannedDate ?? null,
        queueOrder,
        rating: input.rating ?? null,
        tags: input.tags,
        notes: input.notes ?? null,
        sourceRef: input.sourceRef ?? null,
        coverUrl: safeCover,
        completedAt: input.completedAt ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [mediaItems.userId, mediaItems.clientId],
        set: {
          title: input.title,
          categoryId: input.categoryId,
          status: input.status,
          priority: input.priority,
          progress: Math.max(0, Math.round(input.progress)),
          total: Math.max(0, Math.round(input.total)),
          season: input.season ?? null,
          avgEpisodeMinutes: input.avgEpisodeMinutes ?? null,
          durationMinutes: input.durationMinutes ?? null,
          creator: input.creator ?? null,
          year: input.year ?? null,
          plannedDate: input.plannedDate ?? null,
          rating: input.rating ?? null,
          tags: input.tags,
          notes: input.notes ?? null,
          sourceRef: input.sourceRef ?? null,
          coverUrl: safeCover,
          completedAt: input.completedAt ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();

    const mapped = mapItemRow(saved);
    await invalidateUserLibraryCache(userId);

    const topic =
      input.status === 'completed'
        ? 'media.completed'
        : isEdit
          ? 'media.updated'
          : 'media.created';

    await eventBroker.publish({
      topic,
      aggregateType: 'media_item',
      aggregateId: mapped.id,
      userId,
      payload: { title: mapped.title, status: mapped.status, categoryId: mapped.categoryId },
    });

    if (
      !mapped.coverUrl &&
      ['movies', 'series', 'anime', 'books'].includes(mapped.categoryId)
    ) {
      await eventBroker.publish({
        topic: 'cover.requested',
        aggregateType: 'media_item',
        aggregateId: mapped.id,
        userId,
        payload: {
          clientId: mapped.id,
          title: mapped.title,
          categoryId: mapped.categoryId,
          year: mapped.year,
        },
      });
    }

    return mapped;
  } catch (error) {
    console.error('Failed to upsert media item:', error);
    throw new Error('Не удалось сохранить запись в базе данных.', { cause: error });
  }
}

export async function updateMediaItemCover(
  userId: number,
  clientId: string,
  coverUrl: string,
): Promise<void> {
  const safe = sanitizeCoverUrl(coverUrl);
  if (!safe) return;
  try {
    await db
      .update(mediaItems)
      .set({ coverUrl: safe, updatedAt: new Date() })
      .where(and(eq(mediaItems.userId, userId), eq(mediaItems.clientId, clientId)));
    await invalidateUserLibraryCache(userId);
  } catch (error) {
    console.error('Failed to update media item cover:', error);
    throw new Error('Не удалось обновить обложку записи.', { cause: error });
  }
}

export interface PatchMediaInput {
  progress?: number;
  status?: MediaStatus;
  plannedDate?: string | null;
  completedAt?: string | null;
}

export async function patchMediaItem(
  userId: number,
  clientId: string,
  patch: PatchMediaInput,
): Promise<MediaItem | null> {
  try {
    const updateData: {
      progress?: number;
      status?: string;
      plannedDate?: string | null;
      completedAt?: string | null;
      updatedAt: Date;
    } = { updatedAt: new Date() };

    if (patch.progress !== undefined) {
      updateData.progress = Math.max(0, Math.round(patch.progress));
    }
    if (patch.status !== undefined) {
      updateData.status = patch.status;
    }
    if (patch.plannedDate !== undefined) {
      updateData.plannedDate = patch.plannedDate;
    }
    if (patch.completedAt !== undefined) {
      updateData.completedAt = patch.completedAt;
    }

    const [updated] = await db
      .update(mediaItems)
      .set(updateData)
      .where(and(eq(mediaItems.userId, userId), eq(mediaItems.clientId, clientId)))
      .returning();

    if (!updated) return null;
    const mapped = mapItemRow(updated);
    await invalidateUserLibraryCache(userId);

    await eventBroker.publish({
      topic: patch.status === 'completed' ? 'media.completed' : 'media.updated',
      aggregateType: 'media_item',
      aggregateId: mapped.id,
      userId,
      payload: {
        title: mapped.title,
        status: mapped.status,
        progress: mapped.progress,
      },
    });

    return mapped;
  } catch (error) {
    console.error('Failed to patch media item:', error);
    throw new Error('Не удалось обновить прогресс записи.', { cause: error });
  }
}

export async function deleteMediaItem(userId: number, clientId: string): Promise<boolean> {
  try {
    const deleted = await db
      .delete(mediaItems)
      .where(and(eq(mediaItems.userId, userId), eq(mediaItems.clientId, clientId)))
      .returning({ clientId: mediaItems.clientId, title: mediaItems.title });

    if (deleted.length === 0) return false;
    await invalidateUserLibraryCache(userId);
    await eventBroker.publish({
      topic: 'media.deleted',
      aggregateType: 'media_item',
      aggregateId: clientId,
      userId,
      payload: { title: deleted[0].title },
    });
    return true;
  } catch (error) {
    console.error('Failed to delete media item:', error);
    throw new Error('Не удалось удалить запись из базы данных.', { cause: error });
  }
}

export async function reorderMediaQueue(
  userId: number,
  orderedClientIds: string[],
): Promise<void> {
  try {
    await Promise.all(
      orderedClientIds.map((clientId, idx) =>
        db
          .update(mediaItems)
          .set({ queueOrder: idx + 1, updatedAt: new Date() })
          .where(and(eq(mediaItems.userId, userId), eq(mediaItems.clientId, clientId))),
      ),
    );
    await invalidateUserLibraryCache(userId);
    await eventBroker.publish({
      topic: 'media.reordered',
      aggregateType: 'queue',
      aggregateId: String(userId),
      userId,
      payload: { count: orderedClientIds.length },
    });
  } catch (error) {
    console.error('Failed to reorder queue:', error);
    throw new Error('Не удалось обновить порядок очереди.', { cause: error });
  }
}

export async function batchUpdateCovers(
  userId: number,
  updates: Record<string, string>,
): Promise<number> {
  let count = 0;
  try {
    for (const [clientId, rawUrl] of Object.entries(updates)) {
      const safe = sanitizeCoverUrl(rawUrl);
      if (!safe) continue;
      const res = await db
        .update(mediaItems)
        .set({ coverUrl: safe, updatedAt: new Date() })
        .where(and(eq(mediaItems.userId, userId), eq(mediaItems.clientId, clientId)))
        .returning({ id: mediaItems.id });
      if (res.length > 0) count += 1;
    }
    if (count > 0) await invalidateUserLibraryCache(userId);
    return count;
  } catch (error) {
    console.error('Failed to batch update covers:', error);
    throw new Error('Не удалось сохранить обновлённые обложки.', { cause: error });
  }
}

export async function addCategory(
  userId: number,
  cat: MediaCategory,
): Promise<MediaCategory> {
  try {
    const [row] = await db
      .insert(categories)
      .values({
        userId,
        slug: cat.id,
        name: cat.name,
        unit: cat.unit,
        step: cat.step,
        hasSeasons: Boolean(cat.hasSeasons),
        defaultUnitMinutes: cat.defaultUnitMinutes ?? null,
        icon: cat.icon,
        isCustom: true,
      })
      .onConflictDoUpdate({
        target: [categories.userId, categories.slug],
        set: {
          name: cat.name,
          unit: cat.unit,
          step: cat.step,
          hasSeasons: Boolean(cat.hasSeasons),
          defaultUnitMinutes: cat.defaultUnitMinutes ?? null,
          icon: cat.icon,
        },
      })
      .returning();

    await invalidateUserLibraryCache(userId);
    await eventBroker.publish({
      topic: 'category.changed',
      aggregateType: 'category',
      aggregateId: row.slug,
      userId,
      payload: { action: 'upsert', name: row.name },
    });
    return mapCategoryRow(row);
  } catch (error) {
    console.error('Failed to save category:', error);
    throw new Error('Не удалось сохранить категорию.', { cause: error });
  }
}

export async function deleteCategory(userId: number, slug: string): Promise<boolean> {
  try {
    const removed = await db
      .delete(categories)
      .where(
        and(
          eq(categories.userId, userId),
          eq(categories.slug, slug),
          eq(categories.isCustom, true),
        ),
      )
      .returning({ slug: categories.slug });
    if (removed.length === 0) return false;
    await invalidateUserLibraryCache(userId);
    await eventBroker.publish({
      topic: 'category.changed',
      aggregateType: 'category',
      aggregateId: slug,
      userId,
      payload: { action: 'delete' },
    });
    return true;
  } catch (error) {
    console.error('Failed to delete category:', error);
    throw new Error('Не удалось удалить категорию.', { cause: error });
  }
}

export async function importDatabaseForUser(
  userId: number,
  payload: { categories: MediaCategory[]; items: MediaItem[] },
  mode: 'merge' | 'replace',
): Promise<{ added: number; total: number }> {
  try {
    if (mode === 'replace') {
      await db.delete(mediaItems).where(eq(mediaItems.userId, userId));
      await db.delete(categories).where(eq(categories.userId, userId));
    }

    if (payload.categories.length > 0) {
      await db
        .insert(categories)
        .values(
          payload.categories.map((c) => ({
            userId,
            slug: c.id,
            name: c.name,
            unit: c.unit,
            step: c.step,
            hasSeasons: Boolean(c.hasSeasons),
            defaultUnitMinutes: c.defaultUnitMinutes ?? null,
            icon: c.icon,
            isCustom: Boolean(c.isCustom),
          })),
        )
        .onConflictDoNothing();
    }

    let added = 0;
    const existingRows =
      mode === 'merge'
        ? await db
            .select({ clientId: mediaItems.clientId, title: mediaItems.title, categoryId: mediaItems.categoryId })
            .from(mediaItems)
            .where(eq(mediaItems.userId, userId))
        : [];
    const existingIds = new Set(existingRows.map((r) => r.clientId));
    const existingKeys = new Set(
      existingRows.map((r) => `${r.title.toLowerCase()}::${r.categoryId}`),
    );

    const toInsert = payload.items.filter(
      (it) =>
        mode === 'replace' ||
        (!existingIds.has(it.id) &&
          !existingKeys.has(`${it.title.toLowerCase()}::${it.categoryId}`)),
    );

    if (toInsert.length > 0) {
      await db
        .insert(mediaItems)
        .values(
          toInsert.map((it, idx) => ({
            clientId: it.id || `import-${crypto.randomUUID().slice(0, 12)}`,
            userId,
            title: it.title,
            categoryId: it.categoryId,
            status: it.status,
            priority: it.priority,
            progress: Math.max(0, Math.round(it.progress)),
            total: Math.max(0, Math.round(it.total)),
            season: it.season ?? null,
            avgEpisodeMinutes: it.avgEpisodeMinutes ?? null,
            durationMinutes: it.durationMinutes ?? null,
            creator: it.creator ?? null,
            year: it.year ?? null,
            plannedDate: it.plannedDate ?? null,
            queueOrder: it.queueOrder || idx + 1,
            rating: it.rating ?? null,
            tags: it.tags ?? [],
            notes: it.notes ?? null,
            sourceRef: it.sourceRef ?? null,
            coverUrl: sanitizeCoverUrl(it.coverUrl) ?? null,
            completedAt: it.completedAt ?? null,
          })),
        )
        .onConflictDoNothing();
      added = toInsert.length;
    }

    const totalRows = await db
      .select({ id: mediaItems.id })
      .from(mediaItems)
      .where(eq(mediaItems.userId, userId));

    await invalidateUserLibraryCache(userId);
    await eventBroker.publish({
      topic: 'library.synced',
      aggregateType: 'library',
      aggregateId: String(userId),
      userId,
      payload: { mode, added, total: totalRows.length },
    });

    return { added, total: totalRows.length };
  } catch (error) {
    console.error('Failed to import database for user:', error);
    throw new Error('Не удалось импортировать данные в облачную библиотеку.', {
      cause: error,
    });
  }
}
