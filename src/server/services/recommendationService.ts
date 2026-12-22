import { GoogleGenAI } from '@google/genai';
import type { MoodRecommendationResponse } from '../../types/media.ts';
import { cacheService } from '../cache/cacheService.ts';
import { findCoverUrl } from './catalogService.ts';

const ALLOWED_RECOMMEND_CATEGORIES = new Set(['movies', 'series', 'anime', 'books']);

let cachedAiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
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

const RECOMMEND_MODELS = ['gemini-3.5-flash-lite', 'gemini-helium'] as const;

async function createInteractionWithModelFallback<T>(
  fn: (model: (typeof RECOMMEND_MODELS)[number]) => Promise<T>,
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < RECOMMEND_MODELS.length; i += 1) {
    const model = RECOMMEND_MODELS[i];
    try {
      return await fn(model);
    } catch (err) {
      lastError = err;
      const status = getHttpStatusFromError(err);
      if (status && status >= 400 && status < 500 && status !== 429) {
        throw err;
      }
      if (i < RECOMMEND_MODELS.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
    }
  }
  throw lastError;
}

export class RecommendationServiceError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function generateMoodRecommendations(
  rawQuery: string,
  excludeTitles: string[] = [],
): Promise<MoodRecommendationResponse> {
  const cacheable = excludeTitles.length === 0;
  const cacheKey = `recommend:${rawQuery.toLowerCase()}`;

  if (cacheable) {
    const cached = await cacheService.get<MoodRecommendationResponse>(cacheKey);
    if (cached && cached.items.length > 0) {
      return cached;
    }
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new RecommendationServiceError(
      503,
      'Сервис умной подборки по описанию пока не настроен: отсутствует ключ GEMINI_API_KEY на сервере.',
    );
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
  if (excludeTitles.length > 0) {
    promptLines.push(
      `Постарайся не повторять уже предложенные или добавленные названия: ${excludeTitles.join(', ')}.`,
    );
  }

  try {
    const interaction = await createInteractionWithModelFallback((model) =>
      ai.interactions.create({
        model,
        input: promptLines.join('\n'),
        system_instruction: systemInstruction,
        store: false,
        generation_config: {
          thinking_level: model === 'gemini-3.5-flash-lite' ? 'minimal' : 'low',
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
                    title: { type: 'string', description: 'Название на русском языке.' },
                    originalTitle: {
                      type: 'string',
                      description: 'Оригинальное название, если отличается.',
                    },
                    categoryId: {
                      type: 'string',
                      enum: ['movies', 'series', 'anime', 'books'],
                    },
                    year: { type: 'string', description: 'Год выхода, 4 цифры.' },
                    creator: { type: 'string', description: 'Режиссёр, шоураннер или автор.' },
                    durationMinutes: { type: 'integer' },
                    episodesCount: { type: 'integer' },
                    avgEpisodeMinutes: { type: 'integer' },
                    whyFits: { type: 'string' },
                    tags: { type: 'array', items: { type: 'string' } },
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

    const response: MoodRecommendationResponse = {
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim()
          : 'Вот подборка по вашему описанию:',
      items: enrichedItems,
    };

    if (cacheable && response.items.length > 0) {
      await cacheService.set(cacheKey, response, 3600);
    }

    return response;
  } catch (err) {
    if (err instanceof RecommendationServiceError) throw err;
    const status = getHttpStatusFromError(err);
    const errMsg = err instanceof Error ? err.message : '';
    if (status === 403 || status === 401 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(errMsg)) {
      throw new RecommendationServiceError(
        502,
        'Не удалось авторизоваться в сервисе подбора: проверьте ключ GEMINI_API_KEY в настройках секретов.',
      );
    }
    if (status === 429 || /RESOURCE_EXHAUSTED/i.test(errMsg)) {
      throw new RecommendationServiceError(
        429,
        'Превышен лимит запросов к сервису подбора. Попробуйте повторить через минуту.',
      );
    }
    if (status === 503 || /high demand|UNAVAILABLE/i.test(errMsg)) {
      throw new RecommendationServiceError(
        503,
        'Сервис подбора временно перегружен из-за высокого спроса. Попробуйте повторить через минуту.',
      );
    }
    throw new RecommendationServiceError(
      502,
      'Не удалось сформировать подборку по описанию. Попробуйте переформулировать запрос или повторить чуть позже.',
    );
  }
}
