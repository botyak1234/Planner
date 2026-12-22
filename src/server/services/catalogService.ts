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
} from '../../utils/mediaLookup.ts';
import type { MediaLookupResult } from '../../types/media.ts';
import { cacheService } from '../cache/cacheService.ts';

const ALLOWED_KINDS = new Set(['all', 'series', 'movies', 'anime', 'books']);
const IMDB_ID_RE = /^tt\d{5,10}$/;

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 6500,
  headers?: Record<string, string>,
): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'KhronikaPlanner/2.0',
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

export async function findCoverUrl(
  rawQuery: string,
  rawKind = 'all',
  year?: string,
): Promise<string | undefined> {
  const query = rawQuery.trim();
  if (query.length < 2) return undefined;
  const kind = ALLOWED_KINDS.has(rawKind) ? rawKind : 'all';
  const cacheKey = `${kind}:${year ?? ''}:${query.toLowerCase()}`;

  const cached = await cacheService.getPersistent<{ coverUrl: string | null }>(
    'cover',
    cacheKey,
  );
  if (cached !== null) {
    return cached.coverUrl ?? undefined;
  }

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

  let found: string | undefined;
  for (const fn of attempts) {
    try {
      const url = await fn();
      if (url) {
        found = url;
        break;
      }
    } catch {
      // try next upstream source
    }
  }

  await cacheService.setPersistent('cover', cacheKey, { coverUrl: found ?? null }, 86400);
  return found;
}

export async function lookupCatalogMedia(
  rawQuery: string,
  rawKind = 'all',
): Promise<{ results: MediaLookupResult[]; message?: string }> {
  const kind = ALLOWED_KINDS.has(rawKind) ? rawKind : 'all';
  const cacheKey = `${kind}:${rawQuery.toLowerCase()}`;

  const cached = await cacheService.getPersistent<{
    results: MediaLookupResult[];
    message?: string;
  }>('lookup', cacheKey);
  if (cached !== null) {
    return cached;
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
          // fallback without Wikidata duration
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
    throw new Error(
      'Не удалось получить данные из внешних справочников (нет сети или сервис перегружен). Вы можете ввести длительность и количество серий вручную.',
    );
  }

  const response = {
    results,
    message:
      results.length === 0
        ? 'По этому названию ничего не найдено. Попробуйте оригинальное английское название или заполните поля вручную.'
        : undefined,
  };

  if (results.length > 0) {
    await cacheService.setPersistent('lookup', cacheKey, response, 21600);
  }

  return response;
}
