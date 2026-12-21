import type {
  MediaCategory,
  MediaItem,
  MediaLookupResult,
  MediaStatus,
  MoodRecommendationItem,
  MoodRecommendationResponse,
} from '../types/media';

export function stripHtmlTags(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeCoverUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(trimmed)) return trimmed;
  return undefined;
}

export function optimizeImdbCoverUrl(raw?: string | null): string | undefined {
  const safe = sanitizeCoverUrl(raw);
  if (!safe) return undefined;
  if (/m\.media-amazon\.com|ssl-images-amazon\.com/i.test(safe)) {
    return safe.replace(/\._V1_\.(jpg|jpeg|png)$/i, '._V1_UX360_.$1');
  }
  return safe;
}

export interface TvMazeShowRaw {
  id: number;
  name?: string;
  type?: string;
  language?: string;
  genres?: string[];
  premiered?: string;
  averageRuntime?: number | null;
  runtime?: number | null;
  summary?: string | null;
  image?: { medium?: string | null; original?: string | null } | null;
  network?: { name?: string } | null;
  webChannel?: { name?: string } | null;
}

export interface TvMazeEpisodeRaw {
  runtime?: number | null;
}

export function normalizeTvMazeShow(
  show: TvMazeShowRaw,
  episodes?: TvMazeEpisodeRaw[],
): MediaLookupResult {
  const isAnime =
    (show.genres ?? []).some((g) => g.toLowerCase() === 'anime') ||
    show.type?.toLowerCase() === 'animation';

  const episodeRuntimes = (episodes ?? [])
    .map((e) => Number(e.runtime))
    .filter((n) => Number.isFinite(n) && n > 0);

  const episodesCount = episodes && episodes.length > 0 ? episodes.length : undefined;

  let avgEpisodeMinutes: number | undefined;
  if (episodeRuntimes.length > 0) {
    const sum = episodeRuntimes.reduce((a, b) => a + b, 0);
    avgEpisodeMinutes = Math.round(sum / episodeRuntimes.length);
  } else if (show.averageRuntime && show.averageRuntime > 0) {
    avgEpisodeMinutes = Math.round(show.averageRuntime);
  } else if (show.runtime && show.runtime > 0) {
    avgEpisodeMinutes = Math.round(show.runtime);
  }

  const totalDurationMinutes =
    episodesCount && avgEpisodeMinutes ? episodesCount * avgEpisodeMinutes : undefined;

  const year =
    show.premiered && /^\d{4}/.test(show.premiered)
      ? show.premiered.slice(0, 4)
      : undefined;

  const creator = show.network?.name || show.webChannel?.name || undefined;

  const coverUrl = sanitizeCoverUrl(
    (show.image?.medium || show.image?.original)?.replace(/^http:\/\//i, 'https://'),
  );

  return {
    externalId: `tvmaze-${show.id}`,
    title: (show.name ?? 'Без названия').trim(),
    categoryId: isAnime ? 'anime' : 'series',
    year,
    creator,
    episodesCount,
    avgEpisodeMinutes,
    durationMinutes: totalDurationMinutes,
    sourceName: 'TVMaze',
    summary: stripHtmlTags(show.summary).slice(0, 220) || undefined,
    coverUrl,
  };
}

export interface ItunesMovieRaw {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  releaseDate?: string;
  trackTimeMillis?: number;
  primaryGenreName?: string;
  shortDescription?: string;
  longDescription?: string;
  artworkUrl100?: string;
}

export function normalizeItunesMovie(movie: ItunesMovieRaw): MediaLookupResult | null {
  if (!movie.trackName) return null;
  const durationMinutes =
    movie.trackTimeMillis && movie.trackTimeMillis > 0
      ? Math.round(movie.trackTimeMillis / 60000)
      : undefined;
  const year =
    movie.releaseDate && /^\d{4}/.test(movie.releaseDate)
      ? movie.releaseDate.slice(0, 4)
      : undefined;
  const coverUrl = sanitizeCoverUrl(
    movie.artworkUrl100?.replace(/\d+x\d+bb/, '600x600bb'),
  );

  return {
    externalId: `itunes-${movie.trackId ?? movie.trackName}`,
    title: movie.trackName.trim(),
    categoryId: 'movies',
    year,
    creator: movie.artistName?.trim() || undefined,
    durationMinutes,
    sourceName: 'iTunes Catalog',
    summary: (movie.shortDescription || movie.longDescription || '').slice(0, 220) || undefined,
    coverUrl,
  };
}

export interface ImdbSuggestionRaw {
  id?: string;
  l?: string;
  qid?: string;
  y?: number;
  s?: string;
  i?: { imageUrl?: string; width?: number; height?: number };
}

export interface WikidataMovieMeta {
  imdbId: string;
  labelRu?: string;
  durationMinutes?: number;
  director?: string;
  year?: string;
}

export function normalizeImdbMovie(
  item: ImdbSuggestionRaw,
  meta?: WikidataMovieMeta,
): MediaLookupResult | null {
  if (!item.l || !item.id || !/^tt\d{5,10}$/.test(item.id)) return null;
  return {
    externalId: `imdb-${item.id}`,
    title: (meta?.labelRu || item.l).trim(),
    categoryId: 'movies',
    year: meta?.year || (item.y ? String(item.y) : undefined),
    creator: meta?.director || item.s?.trim() || undefined,
    durationMinutes: meta?.durationMinutes,
    sourceName: meta?.durationMinutes ? 'IMDb + Wikidata' : 'IMDb',
    coverUrl: optimizeImdbCoverUrl(item.i?.imageUrl),
  };
}

export interface OpenLibraryDocRaw {
  key?: string;
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  number_of_pages_median?: number;
  cover_i?: number;
}

export function normalizeOpenLibraryBook(doc: OpenLibraryDocRaw): MediaLookupResult | null {
  if (!doc.title) return null;
  const pagesCount =
    doc.number_of_pages_median && doc.number_of_pages_median > 0
      ? Math.round(doc.number_of_pages_median)
      : undefined;
  const coverUrl =
    doc.cover_i && doc.cover_i > 0
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
      : undefined;
  return {
    externalId: `openlib-${doc.key ?? doc.title}`,
    title: doc.title.trim(),
    categoryId: 'books',
    year: doc.first_publish_year ? String(doc.first_publish_year) : undefined,
    creator: doc.author_name?.[0]?.trim() || undefined,
    pagesCount,
    sourceName: 'Open Library',
    coverUrl,
  };
}

export async function searchMediaInfo(
  query: string,
  kind: 'all' | 'series' | 'movies' | 'anime' | 'books' = 'all',
): Promise<{ results: MediaLookupResult[]; message?: string }> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    throw new Error('Введите минимум 2 символа для поиска по справочнику.');
  }

  const isFileOrigin =
    typeof window !== 'undefined' && window.location.protocol === 'file:';

  if (!isFileOrigin) {
    try {
      const params = new URLSearchParams({ q: trimmed, kind });
      const res = await fetch(`/api/media/lookup?${params.toString()}`, {
        signal: AbortSignal.timeout(10000),
      });
      const data = (await res.json()) as {
        results?: MediaLookupResult[];
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        throw new Error(
          data.error || 'Сервис справочника временно недоступен. Попробуйте чуть позже.',
        );
      }
      return {
        results: Array.isArray(data.results) ? data.results : [],
        message: data.message,
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'TimeoutError') {
        throw new Error(
          'Превышено время ожидания ответа от справочника. Проверьте подключение к интернету.',
        );
      }
      if (err instanceof TypeError) {
        throw new Error(
          'Нет связи с сервером справочника. Вы можете указать длительность и серии вручную.',
        );
      }
      throw err;
    }
  }

  // Fallback for portable HTML opened via file:// when internet is available
  try {
    const results: MediaLookupResult[] = [];
    if (kind === 'all' || kind === 'series' || kind === 'anime') {
      const tvRes = await fetch(
        `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(trimmed)}`,
        { signal: AbortSignal.timeout(8000) },
      );
      if (tvRes.ok) {
        const shows = (await tvRes.json()) as Array<{ show: TvMazeShowRaw }>;
        for (const entry of shows.slice(0, 4)) {
          let eps: TvMazeEpisodeRaw[] = [];
          try {
            const epRes = await fetch(
              `https://api.tvmaze.com/shows/${Number(entry.show.id)}/episodes`,
              { signal: AbortSignal.timeout(5000) },
            );
            if (epRes.ok) eps = (await epRes.json()) as TvMazeEpisodeRaw[];
          } catch {
            // fallback to show runtime
          }
          results.push(normalizeTvMazeShow(entry.show, eps));
        }
      }
    }
    return {
      results,
      message:
        results.length === 0
          ? 'Ничего не найдено. Попробуйте английское название или заполните поля вручную.'
          : undefined,
    };
  } catch {
    throw new Error(
      'Справочник недоступен в автономном режиме без интернета. Заполните длительность и серии вручную.',
    );
  }
}

export function applyLookupToDraft(
  res: MediaLookupResult,
  categories: MediaCategory[],
): Partial<MediaItem> {
  const hasCat = categories.some((c) => c.id === res.categoryId);
  const categoryId = hasCat ? res.categoryId : categories[0]?.id ?? 'other';

  if (res.categoryId === 'movies') {
    const runtime = res.durationMinutes ?? 120;
    return {
      title: res.title,
      categoryId,
      year: res.year,
      creator: res.creator,
      total: runtime,
      durationMinutes: runtime,
      notes: res.summary,
      coverUrl: res.coverUrl,
    };
  }

  if (res.categoryId === 'books') {
    return {
      title: res.title,
      categoryId,
      year: res.year,
      creator: res.creator,
      total: res.pagesCount ?? 0,
      avgEpisodeMinutes: 2,
      coverUrl: res.coverUrl,
    };
  }

  return {
    title: res.title,
    categoryId,
    year: res.year,
    creator: res.creator,
    total: res.episodesCount ?? 0,
    avgEpisodeMinutes: res.avgEpisodeMinutes ?? 45,
    durationMinutes: res.durationMinutes,
    season: 1,
    notes: res.summary,
    coverUrl: res.coverUrl,
  };
}

export async function recommendMediaByPrompt(
  query: string,
  excludeTitles: string[] = [],
): Promise<MoodRecommendationResponse> {
  const trimmed = query.trim();
  if (trimmed.length < 3) {
    throw new Error('Опишите, что хочется посмотреть или почитать (минимум 3 символа).');
  }

  const isFileOrigin =
    typeof window !== 'undefined' && window.location.protocol === 'file:';
  if (isFileOrigin) {
    throw new Error(
      'Умная подборка по описанию работает при подключении к серверу. В автономном файле с флешки используйте случайный подбор из вашей очереди.',
    );
  }

  try {
    const res = await fetch('/api/media/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: trimmed,
        excludeTitles: excludeTitles.slice(0, 40),
      }),
      signal: AbortSignal.timeout(35000),
    });

    const data = (await res.json()) as {
      summary?: string;
      items?: MoodRecommendationItem[];
      error?: string;
    };

    if (!res.ok) {
      throw new Error(
        data.error || 'Не удалось собрать подборку по описанию. Попробуйте чуть позже.',
      );
    }

    return {
      summary: data.summary || 'Вот подборка по вашему описанию:',
      items: Array.isArray(data.items) ? data.items : [],
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new Error(
        'Подбор занял слишком много времени. Попробуйте сформулировать запрос короче.',
      );
    }
    if (err instanceof TypeError) {
      throw new Error(
        'Нет связи с сервером подбора. Проверьте подключение к интернету.',
      );
    }
    throw err;
  }
}

export function recommendationToNewItemPayload(
  rec: MoodRecommendationItem,
  categories: MediaCategory[],
  targetStatus: MediaStatus = 'planned',
): Omit<MediaItem, 'id' | 'createdAt' | 'updatedAt' | 'queueOrder'> {
  const hasCat = categories.some((c) => c.id === rec.categoryId);
  const categoryId = hasCat ? rec.categoryId : categories[0]?.id ?? 'other';
  const notesParts = [rec.whyFits];
  if (rec.originalTitle && rec.originalTitle.toLowerCase() !== rec.title.toLowerCase()) {
    notesParts.push(`Оригинальное название: ${rec.originalTitle}`);
  }

  if (rec.categoryId === 'movies') {
    const runtime = rec.durationMinutes && rec.durationMinutes > 0 ? rec.durationMinutes : 110;
    return {
      title: rec.title,
      categoryId,
      status: targetStatus,
      priority: 'normal',
      progress: 0,
      total: runtime,
      durationMinutes: runtime,
      creator: rec.creator,
      year: rec.year,
      tags: rec.tags.slice(0, 4),
      notes: notesParts.join(' · '),
      coverUrl: sanitizeCoverUrl(rec.coverUrl),
    };
  }

  if (rec.categoryId === 'books') {
    return {
      title: rec.title,
      categoryId,
      status: targetStatus,
      priority: 'normal',
      progress: 0,
      total: 320,
      avgEpisodeMinutes: 2,
      creator: rec.creator,
      year: rec.year,
      tags: rec.tags.slice(0, 4),
      notes: notesParts.join(' · '),
      coverUrl: sanitizeCoverUrl(rec.coverUrl),
    };
  }

  const episodes = rec.episodesCount && rec.episodesCount > 0 ? rec.episodesCount : 10;
  const avgMin =
    rec.avgEpisodeMinutes && rec.avgEpisodeMinutes > 0
      ? rec.avgEpisodeMinutes
      : rec.categoryId === 'anime'
        ? 24
        : 45;

  return {
    title: rec.title,
    categoryId,
    status: targetStatus,
    priority: 'normal',
    progress: 0,
    total: episodes,
    season: 1,
    avgEpisodeMinutes: avgMin,
    durationMinutes: episodes * avgMin,
    creator: rec.creator,
    year: rec.year,
    tags: rec.tags.slice(0, 4),
    notes: notesParts.join(' · '),
    coverUrl: sanitizeCoverUrl(rec.coverUrl),
  };
}

export async function fetchCoverByTitle(
  title: string,
  categoryId: string = 'all',
  year?: string,
): Promise<string | null> {
  const trimmed = title.trim();
  if (trimmed.length < 2) return null;
  const isFileOrigin =
    typeof window !== 'undefined' && window.location.protocol === 'file:';

  if (!isFileOrigin) {
    try {
      const params = new URLSearchParams({ q: trimmed, kind: categoryId });
      if (year && /^\d{4}$/.test(year.trim())) params.set('year', year.trim());
      const res = await fetch(`/api/media/cover?${params.toString()}`, {
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { coverUrl?: string | null };
      return sanitizeCoverUrl(data.coverUrl) ?? null;
    } catch {
      return null;
    }
  }

  if (categoryId === 'series' || categoryId === 'anime') {
    try {
      const res = await fetch(
        `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(trimmed)}`,
        { signal: AbortSignal.timeout(6000) },
      );
      if (!res.ok) return null;
      const show = (await res.json()) as TvMazeShowRaw;
      return (
        sanitizeCoverUrl(
          (show.image?.medium || show.image?.original)?.replace(/^http:\/\//i, 'https://'),
        ) ?? null
      );
    } catch {
      return null;
    }
  }
  return null;
}

export async function resizeImageFileToDataUrl(
  file: File,
  maxWidth = 300,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Выберите файл изображения (JPG, PNG, WebP или GIF).');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Файл слишком большой (максимум 8 МБ).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл изображения.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Файл повреждён или не поддерживается браузером.'));
    el.src = rawDataUrl;
  });

  const ratio = img.width > 0 ? Math.min(1, maxWidth / img.width) : 1;
  const targetW = Math.max(1, Math.round(img.width * ratio));
  const targetH = Math.max(1, Math.round(img.height * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', 0.8);
}
