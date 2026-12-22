import { eventBroker } from '../broker/eventBroker.ts';
import { cacheService } from '../cache/cacheService.ts';
import { findCoverUrl } from './catalogService.ts';
import { invalidateUserLibraryCache, updateMediaItemCover } from './libraryService.ts';

let registered = false;

export function registerWorkerHandlers(): void {
  if (registered) return;
  registered = true;

  eventBroker.subscribe('cover.requested', async (event) => {
    const userId = event.userId;
    const clientId = String(event.payload['clientId'] ?? event.aggregateId);
    const title = String(event.payload['title'] ?? '').trim();
    const categoryId = String(event.payload['categoryId'] ?? 'all');
    const year =
      typeof event.payload['year'] === 'string' ? event.payload['year'] : undefined;

    if (!userId || !clientId || title.length < 2) return;

    const coverUrl = await findCoverUrl(title, categoryId, year);
    if (coverUrl) {
      await updateMediaItemCover(userId, clientId, coverUrl);
    }
  });

  const invalidationTopics = [
    'media.created',
    'media.updated',
    'media.completed',
    'media.deleted',
    'media.reordered',
    'category.changed',
    'library.synced',
  ] as const;

  for (const topic of invalidationTopics) {
    eventBroker.subscribe(topic, async (event) => {
      if (event.userId) {
        await invalidateUserLibraryCache(event.userId);
      }
    });
  }
}

export async function runWorkerMaintenanceTick(): Promise<void> {
  await eventBroker.processPendingOutboxBatch(20);
  await cacheService.purgeExpiredPersistent();
}
