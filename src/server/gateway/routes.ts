import { Router, type Response } from 'express';
import { isSqlConfigured } from '../../db/index.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import type { MediaItem } from '../../types/media.ts';
import { findCoverUrl, lookupCatalogMedia } from '../services/catalogService.ts';
import {
  addCategory,
  batchUpdateCovers,
  deleteCategory,
  deleteMediaItem,
  getUserLibrary,
  importDatabaseForUser,
  patchMediaItem,
  reorderMediaQueue,
  upsertMediaItem,
} from '../services/libraryService.ts';
import {
  RecommendationServiceError,
  generateMoodRecommendations,
} from '../services/recommendationService.ts';
import { getOrCreateUser, updateUserTheme } from '../services/userService.ts';
import {
  batchCoversSchema,
  categoryInputSchema,
  mediaItemInputSchema,
  patchMediaItemSchema,
  recommendRequestSchema,
  reorderQueueSchema,
  syncImportSchema,
  themeSchema,
} from './validation.ts';

function ensureCloudDb(res: Response): boolean {
  if (!isSqlConfigured()) {
    res.status(503).json({
      error: 'Облачная база данных временно недоступна. Используйте локальный профиль или повторите позже.',
    });
    return false;
  }
  return true;
}

async function resolveAuthenticatedUser(req: AuthRequest) {
  const tokenUser = req.user!;
  return getOrCreateUser(
    tokenUser.uid,
    tokenUser.email ?? '',
    typeof tokenUser.name === 'string' ? tokenUser.name : undefined,
  );
}

function sendError(res: Response, err: unknown, fallbackMessage: string, status = 500) {
  const message = err instanceof Error && err.message ? err.message : fallbackMessage;
  res.status(status).json({ error: message });
}

export function createApiRouter(): Router {
  const router = Router();

  // Public media catalog & recommendation endpoints (CORS allowed so portable HTML works from file://)
  const mediaRouter = Router();
  mediaRouter.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  mediaRouter.get('/lookup', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawKind = typeof req.query.kind === 'string' ? req.query.kind : 'all';

    if (rawQuery.length < 2) {
      res.status(400).json({
        error: 'Введите минимум 2 символа для поиска фильма, сериала или книги.',
      });
      return;
    }
    if (rawQuery.length > 120) {
      res.status(400).json({
        error: 'Поисковый запрос слишком длинный (максимум 120 символов).',
      });
      return;
    }

    try {
      const data = await lookupCatalogMedia(rawQuery, rawKind);
      res.json(data);
    } catch (err) {
      sendError(
        res,
        err,
        'Не удалось получить данные из внешних справочников. Вы можете заполнить поля вручную.',
        502,
      );
    }
  });

  mediaRouter.get('/cover', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawKind = typeof req.query.kind === 'string' ? req.query.kind : 'all';
    const rawYear = typeof req.query.year === 'string' ? req.query.year.trim() : undefined;

    if (rawQuery.length < 2) {
      res.status(400).json({ error: 'Введите минимум 2 символа для поиска обложки.' });
      return;
    }

    try {
      const coverUrl = await findCoverUrl(rawQuery.slice(0, 120), rawKind, rawYear);
      res.json({ coverUrl: coverUrl ?? null });
    } catch {
      res.json({ coverUrl: null });
    }
  });

  mediaRouter.post('/recommend', async (req, res) => {
    const parsed = recommendRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Проверьте текст запроса.',
      });
      return;
    }

    try {
      const data = await generateMoodRecommendations(
        parsed.data.query,
        parsed.data.excludeTitles,
      );
      res.json(data);
    } catch (err) {
      if (err instanceof RecommendationServiceError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      sendError(
        res,
        err,
        'Не удалось сформировать подборку по описанию. Попробуйте повторить чуть позже.',
        502,
      );
    }
  });

  router.use('/media', mediaRouter);

  // Authenticated cloud routes (NO wildcard CORS)
  router.get('/auth/me', requireAuth, async (req: AuthRequest, res) => {
    if (!ensureCloudDb(res)) return;
    try {
      const user = await resolveAuthenticatedUser(req);
      res.json({
        user: {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          theme: user.theme === 'dark' ? 'dark' : 'light',
        },
      });
    } catch (err) {
      sendError(res, err, 'Не удалось загрузить профиль пользователя.');
    }
  });

  router.get('/library', requireAuth, async (req: AuthRequest, res) => {
    if (!ensureCloudDb(res)) return;
    try {
      const user = await resolveAuthenticatedUser(req);
      const library = await getUserLibrary(user.id);
      res.json(library);
    } catch (err) {
      sendError(res, err, 'Не удалось загрузить облачную библиотеку.');
    }
  });

  // Define static /items/* subroutes BEFORE /items/:clientId
  router.put('/items/reorder', requireAuth, async (req: AuthRequest, res) => {
    if (!ensureCloudDb(res)) return;
    const parsed = reorderQueueSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Некорректный порядок элементов очереди.' });
      return;
    }
    try {
      const user = await resolveAuthenticatedUser(req);
      await reorderMediaQueue(user.id, parsed.data.orderedIds);
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err, 'Не удалось сохранить порядок очереди.');
    }
  });

  router.post('/items/covers/batch', requireAuth, async (req: AuthRequest, res) => {
    if (!ensureCloudDb(res)) return;
    const parsed = batchCoversSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Некорректные данные для обновления обложек.' });
      return;
    }
    try {
      const user = await resolveAuthenticatedUser(req);
      const updated = await batchUpdateCovers(user.id, parsed.data.updates);
      res.json({ ok: true, updated });
    } catch (err) {
      sendError(res, err, 'Не удалось обновить обложки.');
    }
  });

  router.post('/items', requireAuth, async (req: AuthRequest, res) => {
    if (!ensureCloudDb(res)) return;
    const parsed = mediaItemInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Проверьте заполненные поля записи.',
      });
      return;
    }
    try {
      const user = await resolveAuthenticatedUser(req);
      const item = await upsertMediaItem(user.id, parsed.data);
      res.status(201).json({ item });
    } catch (err) {
      sendError(res, err, 'Не удалось сохранить новую запись.');
    }
  });

  router.put('/items/:clientId', requireAuth, async (req: AuthRequest, res) => {
    if (!ensureCloudDb(res)) return;
    const clientId = req.params.clientId?.trim() ?? '';
    if (!clientId || clientId.length > 120) {
      res.status(400).json({ error: 'Некорректный идентификатор записи.' });
      return;
    }
    const parsed = mediaItemInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Проверьте заполненные поля записи.',
      });
      return;
    }
    try {
      const user = await resolveAuthenticatedUser(req);
      const item = await upsertMediaItem(user.id, { ...parsed.data, id: clientId });
      res.json({ item });
    } catch (err) {
      sendError(res, err, 'Не удалось обновить запись.');
    }
  });

  router.patch('/items/:clientId/progress', requireAuth, async (req: AuthRequest, res) => {
    if (!ensureCloudDb(res)) return;
    const clientId = req.params.clientId?.trim() ?? '';
    if (!clientId || clientId.length > 120) {
      res.status(400).json({ error: 'Некорректный идентификатор записи.' });
      return;
    }
    const parsed = patchMediaItemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Некорректные данные обновления прогресса.' });
      return;
    }
    try {
      const user = await resolveAuthenticatedUser(req);
      const item = await patchMediaItem(user.id, clientId, parsed.data);
      if (!item) {
        res.status(404).json({ error: 'Запись не найдена.' });
        return;
      }
      res.json({ item });
    } catch (err) {
      sendError(res, err, 'Не удалось обновить прогресс записи.');
    }
  });

  router.delete('/items/:clientId', requireAuth, async (req: AuthRequest, res) => {
    if (!ensureCloudDb(res)) return;
    const clientId = req.params.clientId?.trim() ?? '';
    if (!clientId || clientId.length > 120) {
      res.status(400).json({ error: 'Некорректный идентификатор записи.' });
      return;
    }
    try {
      const user = await resolveAuthenticatedUser(req);
      const removed = await deleteMediaItem(user.id, clientId);
      if (!removed) {
        res.status(404).json({ error: 'Запись не найдена или уже удалена.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err, 'Не удалось удалить запись.');
    }
  });

  router.post('/categories', requireAuth, async (req: AuthRequest, res) => {
    if (!ensureCloudDb(res)) return;
    const parsed = categoryInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Проверьте параметры категории.',
      });
      return;
    }
    try {
      const user = await resolveAuthenticatedUser(req);
      const category = await addCategory(user.id, { ...parsed.data, isCustom: true });
      res.status(201).json({ category });
    } catch (err) {
      sendError(res, err, 'Не удалось сохранить категорию.');
    }
  });

  router.delete('/categories/:slug', requireAuth, async (req: AuthRequest, res) => {
    if (!ensureCloudDb(res)) return;
    const slug = req.params.slug?.trim() ?? '';
    if (!slug || slug.length > 64) {
      res.status(400).json({ error: 'Некорректный идентификатор категории.' });
      return;
    }
    try {
      const user = await resolveAuthenticatedUser(req);
      const deleted = await deleteCategory(user.id, slug);
      if (!deleted) {
        res.status(404).json({ error: 'Категория не найдена или является встроенной.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err, 'Не удалось удалить категорию.');
    }
  });

  router.post('/sync/import', requireAuth, async (req: AuthRequest, res) => {
    if (!ensureCloudDb(res)) return;
    const parsed = syncImportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Некорректная структура данных для импорта.',
      });
      return;
    }
    try {
      const user = await resolveAuthenticatedUser(req);
      const nowIso = new Date().toISOString();
      const mappedItems: MediaItem[] = parsed.data.items.map((it, idx) => ({
        id: it.id ?? `import-${Date.now().toString(36)}-${idx}`,
        title: it.title,
        categoryId: it.categoryId,
        status: it.status,
        priority: it.priority,
        progress: it.progress,
        total: it.total,
        season: it.season,
        avgEpisodeMinutes: it.avgEpisodeMinutes,
        durationMinutes: it.durationMinutes,
        creator: it.creator,
        year: it.year,
        plannedDate: it.plannedDate,
        queueOrder: it.queueOrder ?? idx + 1,
        rating: it.rating,
        tags: it.tags,
        notes: it.notes,
        sourceRef: it.sourceRef,
        coverUrl: it.coverUrl,
        completedAt: it.completedAt,
        createdAt: it.createdAt ?? nowIso,
        updatedAt: it.updatedAt ?? nowIso,
      }));
      const result = await importDatabaseForUser(
        user.id,
        { categories: parsed.data.categories, items: mappedItems },
        parsed.data.mode,
      );
      res.json(result);
    } catch (err) {
      sendError(res, err, 'Не удалось импортировать данные в облако.');
    }
  });

  router.patch('/settings/theme', requireAuth, async (req: AuthRequest, res) => {
    if (!ensureCloudDb(res)) return;
    const parsed = themeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Некорректное значение темы.' });
      return;
    }
    try {
      const user = await resolveAuthenticatedUser(req);
      const theme = await updateUserTheme(user.id, parsed.data.theme);
      res.json({ theme });
    } catch (err) {
      sendError(res, err, 'Не удалось сохранить тему.');
    }
  });

  return router;
}
