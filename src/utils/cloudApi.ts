import { authFetch } from '../lib/firebase';
import type { MediaCategory, MediaItem, MediaStatus } from '../types/media';

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || fallbackMsg);
  }
  return data;
}

export interface CloudUserProfile {
  uid: string;
  email: string;
  displayName: string;
  theme: 'light' | 'dark';
}

export interface CloudLibraryPayload {
  theme: 'light' | 'dark';
  categories: MediaCategory[];
  items: MediaItem[];
}

export const cloudApi = {
  async getMe(): Promise<CloudUserProfile> {
    const res = await authFetch('/api/auth/me');
    const data = await parseJsonOrThrow<{ user: CloudUserProfile }>(
      res,
      'Не удалось получить данные профиля.',
    );
    return data.user;
  },

  async getLibrary(): Promise<CloudLibraryPayload> {
    const res = await authFetch('/api/library');
    return parseJsonOrThrow<CloudLibraryPayload>(
      res,
      'Не удалось загрузить библиотеку из облака.',
    );
  },

  async createItem(
    input: Omit<MediaItem, 'id' | 'createdAt' | 'updatedAt' | 'queueOrder'>,
  ): Promise<MediaItem> {
    const res = await authFetch('/api/items', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = await parseJsonOrThrow<{ item: MediaItem }>(
      res,
      'Не удалось добавить запись в облако.',
    );
    return data.item;
  },

  async updateItem(
    clientId: string,
    input: Omit<MediaItem, 'id' | 'createdAt' | 'updatedAt' | 'queueOrder'>,
  ): Promise<MediaItem> {
    const res = await authFetch(`/api/items/${encodeURIComponent(clientId)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    const data = await parseJsonOrThrow<{ item: MediaItem }>(
      res,
      'Не удалось сохранить изменения записи.',
    );
    return data.item;
  },

  async patchItemProgress(
    clientId: string,
    patch: {
      progress?: number;
      status?: MediaStatus;
      plannedDate?: string | null;
      completedAt?: string | null;
    },
  ): Promise<MediaItem> {
    const res = await authFetch(
      `/api/items/${encodeURIComponent(clientId)}/progress`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      },
    );
    const data = await parseJsonOrThrow<{ item: MediaItem }>(
      res,
      'Не удалось обновить прогресс записи.',
    );
    return data.item;
  },

  async deleteItem(clientId: string): Promise<void> {
    const res = await authFetch(`/api/items/${encodeURIComponent(clientId)}`, {
      method: 'DELETE',
    });
    await parseJsonOrThrow<{ ok: boolean }>(res, 'Не удалось удалить запись.');
  },

  async reorderQueue(orderedIds: string[]): Promise<void> {
    const res = await authFetch('/api/items/reorder', {
      method: 'PUT',
      body: JSON.stringify({ orderedIds }),
    });
    await parseJsonOrThrow<{ ok: boolean }>(
      res,
      'Не удалось сохранить порядок очереди.',
    );
  },

  async batchUpdateCovers(updates: Record<string, string>): Promise<number> {
    const res = await authFetch('/api/items/covers/batch', {
      method: 'POST',
      body: JSON.stringify({ updates }),
    });
    const data = await parseJsonOrThrow<{ updated: number }>(
      res,
      'Не удалось сохранить обложки в облаке.',
    );
    return data.updated;
  },

  async saveCategory(category: MediaCategory): Promise<MediaCategory> {
    const res = await authFetch('/api/categories', {
      method: 'POST',
      body: JSON.stringify(category),
    });
    const data = await parseJsonOrThrow<{ category: MediaCategory }>(
      res,
      'Не удалось сохранить категорию.',
    );
    return data.category;
  },

  async deleteCategory(slug: string): Promise<void> {
    const res = await authFetch(`/api/categories/${encodeURIComponent(slug)}`, {
      method: 'DELETE',
    });
    await parseJsonOrThrow<{ ok: boolean }>(res, 'Не удалось удалить категорию.');
  },

  async importDatabase(
    payload: { categories: MediaCategory[]; items: MediaItem[] },
    mode: 'merge' | 'replace',
  ): Promise<{ added: number; total: number }> {
    const res = await authFetch('/api/sync/import', {
      method: 'POST',
      body: JSON.stringify({ ...payload, mode }),
    });
    return parseJsonOrThrow<{ added: number; total: number }>(
      res,
      'Не удалось перенести записи в облако.',
    );
  },

  async updateTheme(theme: 'light' | 'dark'): Promise<'light' | 'dark'> {
    const res = await authFetch('/api/settings/theme', {
      method: 'PATCH',
      body: JSON.stringify({ theme }),
    });
    const data = await parseJsonOrThrow<{ theme: 'light' | 'dark' }>(
      res,
      'Не удалось сохранить тему оформления.',
    );
    return data.theme;
  },
};
