import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  normalizeImdbMovie,
  normalizeItunesMovie,
  normalizeOpenLibraryBook,
  normalizeTvMazeShow,
  optimizeImdbCoverUrl,
  sanitizeCoverUrl,
  type ImdbSuggestionRaw,
  type ItunesMovieRaw,
  type OpenLibraryDocRaw,
  type TvMazeEpisodeRaw,
  type TvMazeShowRaw,
  type WikidataMovieMeta,
} from './src/utils/mediaLookup.ts';
import type { MediaLookupResult } from './src/types/media.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_KINDS = new Set(['all', 'series', 'movies', 'anime', 'books']);
const ALLOWED_RECOMMEND_CATEGORIES = new Set(['movies', 'series', 'anime', 'books']);
const IMDB_ID_RE = /^tt\d{5,10}$/;

let cachedAiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

function getHttpStatusFromError(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const maybe = err as { status?: unknown; statusCode?: unknown; code?: unknown };
  if (typeof maybe.status === 'number') return maybe.status;
  if (typeof maybe.statusCode === 'number') return maybe.statusCode;
  if (typeof maybe.code === 'number') return maybe.code;
  return undefined;
}

async function createInteractionWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status = getHttpStatusFromError(err);
      if (status && status >= 400 && status < 500 && status !== 429) {
        throw err;
      }
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 450 * attempt));
      }
    }
  }
  throw lastError;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 6500,
  headers?: Record<string, string>,
): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'KhronikaPlanner/1.0',
      ...headers,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`Upstream API returned ${response.status}`);
  }
  return (await response.json()) as T;
}

async function fetchWikidataMovieMetadata(
  imdbIds: string[],
): Promise<Map<string, WikidataMovieMeta>> {
  const safeIds = imdbIds.filter((id) => IMDB_ID_RE.test(id)).slice(0, 6);
  const map = new Map<string, WikidataMovieMeta>();
  if (safeIds.length === 0) return map;

  const valuesClause = safeIds.map((id) => `"${id}"`).join(' ');
  const sparql = `
    SELECT ?imdbId ?itemLabel ?duration ?pubDate ?directorLabel WHERE {
      VALUES ?imdbId { ${valuesClause} }
      ?item wdt:P345 ?imdbId .
      OPTIONAL { ?item wdt:P2047 ?duration . }
      OPTIONAL { ?item wdt:P577 ?pubDate . }
      OPTIONAL { ?item wdt:P57 ?director . }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "ru,en". }
    } LIMIT 20
  `;
  const url = `https://query.wikidata.org/sparql?query=${encodeURIComponent(sparql)}`;
  const data = await fetchJsonWithTimeout<{
    results?: {
      bindings?: Array<{
        imdbId?: { value?: string };
        itemLabel?: { value?: string };
        duration?: { value?: string };
        pubDate?: { value?: string };
        directorLabel?: { value?: string };
      }>;
    };
  }>(url, 6000, { Accept: 'application/sparql-results+json' });

  for (const row of data.results?.bindings ?? []) {
    const imdbId = row.imdbId?.value;
    if (!imdbId || map.has(imdbId)) continue;
    const rawDur = row.duration?.value ? Number(row.duration.value) : NaN;
    const rawYear = row.pubDate?.value?.slice(0, 4);
    map.set(imdbId, {
      imdbId,
      labelRu: row.itemLabel?.value,
      durationMinutes:
        Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur) : undefined,
      director: row.directorLabel?.value,
      year: rawYear && /^\d{4}$/.test(rawYear) ? rawYear : undefined,
    });
  }
  return map;
}

async function findCoverUrl(
  rawQuery: string,
  kind = 'all',
  year?: string,
): Promise<string | undefined> {
  const query = rawQuery.trim();
  if (query.length < 2) return undefined;
  const encoded = encodeURIComponent(query);
  const yearNum = year && /^\d{4}$/.test(year.trim()) ? Number(year.trim()) : undefined;

  const tryTvMaze = async (): Promise<string | undefined> => {
    const shows = await fetchJsonWithTimeout<Array<{ show: TvMazeShowRaw }>>(
      `https://api.tvmaze.com/search/shows?q=${encoded}`,
      3500,
    );
    const match =
      (yearNum
        ? shows.find((s) => s.show.premiered?.startsWith(String(yearNum)) && s.show.image?.medium)
        : undefined) ?? shows.find((s) => s.show.image?.medium || s.show.image?.original);
    return sanitizeCoverUrl(
      (match?.show.image?.medium || match?.show.image?.original)?.replace(/^http:\/\//i, 'https://'),
    );
  };

  const tryImdb = async (): Promise<string | undefined> => {
    const firstChar = query.toLowerCase().match(/[a-z0-9]/)?.[0] ?? 'x';
    const data = await fetchJsonWithTimeout<{ d?: ImdbSuggestionRaw[] }>(
      `https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encoded}.json`,
      3500,
    );
    const candidates = (data.d ?? []).filter((d) => Boolean(d.i?.imageUrl));
    if (candidates.length === 0) return undefined;
    const picked =
      (yearNum ? candidates.find((d) => d.y === yearNum) : undefined) ??
      candidates.find((d) => d.qid === 'movie' || d.qid === 'tvMovie' || d.qid === 'tvSeries') ??
      candidates[0];
    return optimizeImdbCoverUrl(picked?.i?.imageUrl);
  };

  const tryItunes = async (): Promise<string | undefined> => {
    const data = await fetchJsonWithTimeout<{ results?: ItunesMovieRaw[] }>(
      `https://itunes.apple.com/search?term=${encoded}&media=movie&entity=movie&limit=4`,
      3500,
    );
    const results = (data.results ?? []).filter((m) => Boolean(m.artworkUrl100));
    const picked =
      (yearNum ? results.find((m) => m.releaseDate?.startsWith(String(yearNum))) : undefined) ??
      results[0];
    return sanitizeCoverUrl(picked?.artworkUrl100?.replace(/\d+x\d+bb/, '600x600bb'));
  };

  const tryOpenLibrary = async (): Promise<string | undefined> => {
    const data = await fetchJsonWithTimeout<{ docs?: OpenLibraryDocRaw[] }>(
      `https://openlibrary.org/search.json?q=${encoded}&limit=4`,
      3500,
    );
    const doc = (data.docs ?? []).find((d) => d.cover_i && d.cover_i > 0);
    return doc?.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : undefined;
  };

  const attempts: Array<() => Promise<string | undefined>> =
    kind === 'books'
      ? [tryOpenLibrary, tryImdb]
      : kind === 'series' || kind === 'anime'
        ? [tryTvMaze, tryImdb]
        : kind === 'movies'
          ? [tryImdb, tryItunes, tryTvMaze]
          : [tryImdb, tryTvMaze, tryItunes, tryOpenLibrary];

  for (const fn of attempts) {
    try {
      const found = await fn();
      if (found) return found;
    } catch {
      // try next upstream source
    }
  }
  return undefined;
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/media', (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (_req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/media/lookup', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawKind = typeof req.query.kind === 'string' ? req.query.kind : 'all';
    const kind = ALLOWED_KINDS.has(rawKind) ? rawKind : 'all';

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

    const encoded = encodeURIComponent(rawQuery);
    const results: MediaLookupResult[] = [];
    let upstreamSuccessCount = 0;

    const tasks: Array<Promise<void>> = [];

    if (kind === 'all' || kind === 'series' || kind === 'anime') {
      tasks.push(
        (async () => {
          const shows = await fetchJsonWithTimeout<Array<{ show: TvMazeShowRaw }>>(
            `https://api.tvmaze.com/search/shows?q=${encoded}`,
          );
          upstreamSuccessCount += 1;
          const topShows = shows.slice(0, 5);
          const enriched = await Promise.all(
            topShows.map(async ({ show }) => {
              const numericId = Number(show.id);
              let episodes: TvMazeEpisodeRaw[] = [];
              if (Number.isInteger(numericId) && numericId > 0) {
                try {
                  episodes = await fetchJsonWithTimeout<TvMazeEpisodeRaw[]>(
                    `https://api.tvmaze.com/shows/${numericId}/episodes`,
                    4500,
                  );
                } catch {
                  episodes = [];
                }
              }
              return normalizeTvMazeShow(show, episodes);
            }),
          );
          for (const item of enriched) {
            if (kind === 'anime' && item.categoryId !== 'anime') continue;
            results.push(item);
          }
        })(),
      );
    }

    if (kind === 'all' || kind === 'movies') {
      tasks.push(
        (async () => {
          const firstChar = rawQuery.toLowerCase().match(/[a-z0-9]/)?.[0] ?? 'x';
          const imdbData = await fetchJsonWithTimeout<{ d?: ImdbSuggestionRaw[] }>(
            `https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encoded}.json`,
          );
          upstreamSuccessCount += 1;
          const movieCandidates = (imdbData.d ?? [])
            .filter(
              (item) =>
                item.qid === 'movie' ||
                item.qid === 'tvMovie' ||
                (!item.qid && item.id && IMDB_ID_RE.test(item.id)),
            )
            .slice(0, 5);

          let metaMap = new Map<string, WikidataMovieMeta>();
          try {
            metaMap = await fetchWikidataMovieMetadata(
              movieCandidates.map((m) => m.id ?? '').filter(Boolean),
            );
          } catch {
            // fallback to IMDb suggestion fields without runtime
          }

          let addedFromImdb = 0;
          for (const candidate of movieCandidates) {
            const normalized = normalizeImdbMovie(
              candidate,
              candidate.id ? metaMap.get(candidate.id) : undefined,
            );
            if (normalized) {
              results.push(normalized);
              addedFromImdb += 1;
            }
          }

          if (addedFromImdb === 0) {
            const itunesData = await fetchJsonWithTimeout<{ results?: ItunesMovieRaw[] }>(
              `https://itunes.apple.com/search?term=${encoded}&media=movie&entity=movie&limit=4`,
            );
            for (const rawMovie of itunesData.results ?? []) {
              const normalized = normalizeItunesMovie(rawMovie);
              if (normalized) results.push(normalized);
            }
          }
        })(),
      );
    }

    if (kind === 'all' || kind === 'books') {
      tasks.push(
        (async () => {
          const data = await fetchJsonWithTimeout<{ docs?: OpenLibraryDocRaw[] }>(
            `https://openlibrary.org/search.json?q=${encoded}&limit=4`,
          );
          upstreamSuccessCount += 1;
          for (const doc of data.docs ?? []) {
            const normalized = normalizeOpenLibraryBook(doc);
            if (normalized) results.push(normalized);
          }
        })(),
      );
    }

    await Promise.allSettled(tasks);

    if (upstreamSuccessCount === 0) {
      res.status(502).json({
        error:
          'Не удалось получить данные из внешних справочников (нет сети или сервис перегружен). Вы можете ввести длительность и количество серий вручную.',
      });
      return;
    }

    res.json({
      results,
      message:
        results.length === 0
          ? 'По этому названию ничего не найдено. Попробуйте оригинальное английское название или заполните поля вручную.'
          : undefined,
    });
  });

  app.get('/api/media/cover', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawKind = typeof req.query.kind === 'string' ? req.query.kind : 'all';
    const rawYear = typeof req.query.year === 'string' ? req.query.year.trim() : undefined;
    if (rawQuery.length < 2) {
      res.status(400).json({ error: 'Введите минимум 2 символа для поиска обложки.' });
      return;
    }
    const kind = ALLOWED_KINDS.has(rawKind) ? rawKind : 'all';
    const coverUrl = await findCoverUrl(rawQuery.slice(0, 120), kind, rawYear);
    res.json({ coverUrl: coverUrl ?? null });
  });

  app.post('/api/media/recommend', async (req, res) => {
    const rawQuery =
      typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const rawExclude = Array.isArray(req.body?.excludeTitles)
      ? req.body.excludeTitles
          .filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0)
          .map((t: string) => t.trim().slice(0, 120))
          .slice(0, 40)
      : [];

    if (rawQuery.length < 3) {
      res.status(400).json({
        error: 'Опишите пожелание чуть подробнее (минимум 3 символа).',
      });
      return;
    }
    if (rawQuery.length > 400) {
      res.status(400).json({
        error: 'Описание слишком длинное (максимум 400 символов).',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Сервис умной подборки по описанию пока не настроен: отсутствует ключ GEMINI_API_KEY на сервере.',
      });
      return;
    }

    const systemInstruction = [
      'Ты — внимательный киновед и куратор медиатеки для планировщика «Хроника».',
      'Пользователь описывает, что хочет посмотреть или почитать, в свободной форме (настроение, атмосфера, эпоха, компания, тема).',
      'Подбери 4–5 реально существующих, точных и хорошо подходящих произведений.',
      'Если пользователь просит фильм — все варианты должны быть с categoryId = "movies". Если сериал — "series". Если аниме — "anime". Если книгу — "books". Если тип не уточнён — выбирай наиболее подходящий формат.',
      'Указывай реальный год выпуска (4 цифры), режиссёра или автора и реалистичную длительность в минутах.',
      'Для фильмов: durationMinutes — длительность фильма в минутах (например 103), episodesCount — 1.',
      'Для сериалов и аниме: episodesCount — количество серий, avgEpisodeMinutes — средняя длительность серии в минутах.',
      'Пиши по-русски, живо и без спойлеров.',
    ].join(' ');

    const promptLines = [`Запрос пользователя: "${rawQuery}"`];
    if (rawExclude.length > 0) {
      promptLines.push(
        `Постарайся не повторять уже предложенные или добавленные названия: ${rawExclude.join(', ')}.`,
      );
    }

    try {
      const interaction = await createInteractionWithRetry(() =>
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: promptLines.join('\n'),
          system_instruction: systemInstruction,
          store: false,
          generation_config: {
            thinking_level: 'low',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                summary: {
                  type: 'string',
                  description:
                    'Краткое доброжелательное резюме подборки на русском (1 предложение).',
                },
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: {
                        type: 'string',
                        description: 'Название на русском языке.',
                      },
                      originalTitle: {
                        type: 'string',
                        description: 'Оригинальное название, если оно отличается от русского.',
                      },
                      categoryId: {
                        type: 'string',
                        enum: ['movies', 'series', 'anime', 'books'],
                      },
                      year: {
                        type: 'string',
                        description: 'Год выхода, 4 цифры.',
                      },
                      creator: {
                        type: 'string',
                        description: 'Режиссёр, шоураннер или автор.',
                      },
                      durationMinutes: {
                        type: 'integer',
                        description: 'Длительность фильма в минутах или общая длительность.',
                      },
                      episodesCount: {
                        type: 'integer',
                        description: 'Количество серий или 1 для фильма.',
                      },
                      avgEpisodeMinutes: {
                        type: 'integer',
                        description: 'Средняя длительность одной серии в минутах.',
                      },
                      whyFits: {
                        type: 'string',
                        description: 'Почему вариант подходит под запрос (1–2 предложения).',
                      },
                      tags: {
                        type: 'array',
                        items: { type: 'string' },
                        description: '2–3 коротких тега настроения или жанра.',
                      },
                    },
                    required: ['title', 'categoryId', 'year', 'creator', 'whyFits', 'tags'],
                  },
                },
              },
              required: ['summary', 'items'],
            },
          },
        }),
      );

      const rawText = interaction.output_text?.trim() ?? '';
      if (!rawText) {
        throw new Error('Empty recommendation output');
      }
      const parsed = JSON.parse(rawText) as {
        summary?: unknown;
        items?: Array<Record<string, unknown>>;
      };

      const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
      const cleanedItems = rawItems
        .filter((it) => it && typeof it.title === 'string' && it.title.trim().length > 0)
        .slice(0, 6)
        .map((it, idx) => {
          const rawCat = typeof it.categoryId === 'string' ? it.categoryId : 'movies';
          const categoryId = ALLOWED_RECOMMEND_CATEGORIES.has(rawCat)
            ? (rawCat as 'movies' | 'series' | 'anime' | 'books')
            : 'movies';
          const dur = Number(it.durationMinutes);
          const eps = Number(it.episodesCount);
          const avgEp = Number(it.avgEpisodeMinutes);
          return {
            id: `rec-${Date.now().toString(36)}-${idx}`,
            title: String(it.title).trim(),
            originalTitle:
              typeof it.originalTitle === 'string' && it.originalTitle.trim()
                ? it.originalTitle.trim()
                : undefined,
            categoryId,
            year:
              typeof it.year === 'string' && /^\d{4}$/.test(it.year.trim())
                ? it.year.trim()
                : typeof it.year === 'number' && Number.isFinite(it.year)
                  ? String(Math.round(it.year))
                  : undefined,
            creator:
              typeof it.creator === 'string' && it.creator.trim()
                ? it.creator.trim()
                : undefined,
            durationMinutes:
              Number.isFinite(dur) && dur > 0 ? Math.round(dur) : undefined,
            episodesCount:
              Number.isFinite(eps) && eps > 0 ? Math.round(eps) : undefined,
            avgEpisodeMinutes:
              Number.isFinite(avgEp) && avgEp > 0 ? Math.round(avgEp) : undefined,
            whyFits:
              typeof it.whyFits === 'string' && it.whyFits.trim()
                ? it.whyFits.trim()
                : 'Подходит под заданное настроение и описание.',
            tags: Array.isArray(it.tags)
              ? it.tags
                  .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
                  .map((t) => t.trim().toLowerCase())
                  .slice(0, 4)
              : [],
          };
        });

      const enrichedItems = await Promise.all(
        cleanedItems.map(async (item) => {
          const searchTitle = item.originalTitle || item.title;
          const coverUrl = await findCoverUrl(searchTitle, item.categoryId, item.year);
          return coverUrl ? { ...item, coverUrl } : item;
        }),
      );

      res.json({
        summary:
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : 'Вот подборка по вашему описанию:',
        items: enrichedItems,
      });
    } catch (err) {
      const status = getHttpStatusFromError(err);
      const errMsg = err instanceof Error ? err.message : '';
      if (status === 403 || status === 401 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(errMsg)) {
        res.status(502).json({
          error:
            'Не удалось авторизоваться в сервисе подбора: проверьте ключ GEMINI_API_KEY в настройках секретов.',
        });
        return;
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(errMsg)) {
        res.status(429).json({
          error: 'Превышен лимит запросов к сервису подбора. Попробуйте повторить через минуту.',
        });
        return;
      }
      res.status(502).json({
        error: 'Не удалось сформировать подборку по описанию. Попробуйте переформулировать запрос или повторить чуть позже.',
      });
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const httpServer = http.createServer(app);
  const port = Number(process.env.PORT) || 3000;
  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Khronika server listening on http://0.0.0.0:${port}`);
  });
}

if (process.env.NODE_ENV !== 'test') {
  startServer();
}
