import { eq } from 'drizzle-orm';
import { DEFAULT_CATEGORIES, createSeedItems } from '../../data/defaults.ts';
import { db } from '../../db/index.ts';
import { categories, mediaItems, users } from '../../db/schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
) {
  try {
    const safeEmail = email || `${uid}@firebase.local`;
    const safeName = (displayName || safeEmail.split('@')[0] || 'Пользователь').slice(0, 80);

    const [user] = await db
      .insert(users)
      .values({
        uid,
        email: safeEmail,
        displayName: safeName,
        theme: 'light',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: safeEmail,
          displayName: safeName,
          updatedAt: new Date(),
        },
      })
      .returning();

    await seedUserDefaultsIfEmpty(user.id);
    return user;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Не удалось синхронизировать профиль пользователя. Попробуйте позже.', {
      cause: error,
    });
  }
}

async function seedUserDefaultsIfEmpty(userId: number): Promise<void> {
  const existingCats = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.userId, userId))
    .limit(1);

  if (existingCats.length === 0) {
    await db
      .insert(categories)
      .values(
        DEFAULT_CATEGORIES.map((c) => ({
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

  const existingItems = await db
    .select({ id: mediaItems.id })
    .from(mediaItems)
    .where(eq(mediaItems.userId, userId))
    .limit(1);

  if (existingItems.length === 0 && existingCats.length === 0) {
    const starter = createSeedItems();
    await db
      .insert(mediaItems)
      .values(
        starter.map((it) => ({
          clientId: it.id,
          userId,
          title: it.title,
          categoryId: it.categoryId,
          status: it.status,
          priority: it.priority,
          progress: it.progress,
          total: it.total,
          season: it.season ?? null,
          avgEpisodeMinutes: it.avgEpisodeMinutes ?? null,
          durationMinutes: it.durationMinutes ?? null,
          creator: it.creator ?? null,
          year: it.year ?? null,
          plannedDate: it.plannedDate ?? null,
          queueOrder: it.queueOrder,
          rating: it.rating ?? null,
          tags: it.tags,
          notes: it.notes ?? null,
          sourceRef: it.sourceRef ?? null,
          coverUrl: it.coverUrl ?? null,
          completedAt: it.completedAt ?? null,
        })),
      )
      .onConflictDoNothing();
  }
}

export async function updateUserTheme(
  userId: number,
  theme: 'light' | 'dark',
): Promise<'light' | 'dark'> {
  try {
    await db
      .update(users)
      .set({ theme, updatedAt: new Date() })
      .where(eq(users.id, userId));
    return theme;
  } catch (error) {
    console.error('Failed to update user theme:', error);
    throw new Error('Не удалось сохранить настройку темы.', { cause: error });
  }
}
