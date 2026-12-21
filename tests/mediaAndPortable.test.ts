import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../src/data/defaults';
import type { MediaItem } from '../src/types/media';
import {
  normalizeImdbMovie,
  normalizeItunesMovie,
  normalizeOpenLibraryBook,
  normalizeTvMazeShow,
  recommendMediaByPrompt,
  recommendationToNewItemPayload,
  sanitizeCoverUrl,
} from '../src/utils/mediaLookup';
import { generatePortableHtml } from '../src/utils/portableHtml';
import { parseImportedDatabase } from '../src/utils/storage';

describe('mediaLookup normalizers', () => {
  it('normalizes TVMaze show with episode count, year, and average episode duration', () => {
    const result = normalizeTvMazeShow(
      {
        id: 42,
        name: 'Severance',
        type: 'Scripted',
        genres: ['Drama', 'Sci-Fi'],
        premiered: '2022-02-18',
        averageRuntime: 50,
        webChannel: { name: 'Apple TV+' },
        summary: '<p>Great <b>series</b>.</p>',
        image: { medium: 'http://static.tvmaze.com/uploads/images/medium_portrait/1/1.jpg' },
      },
      [{ runtime: 57 }, { runtime: 43 }, { runtime: 50 }],
    );

    expect(result.categoryId).toBe('series');
    expect(result.year).toBe('2022');
    expect(result.episodesCount).toBe(3);
    expect(result.avgEpisodeMinutes).toBe(50);
    expect(result.durationMinutes).toBe(150);
    expect(result.creator).toBe('Apple TV+');
    expect(result.summary).toBe('Great series.');
    expect(result.coverUrl).toBe('https://static.tvmaze.com/uploads/images/medium_portrait/1/1.jpg');
  });

  it('normalizes IMDb + Wikidata movie runtime, year, and director', () => {
    const result = normalizeImdbMovie(
      {
        id: 'tt0816692',
        l: 'Interstellar',
        qid: 'movie',
        y: 2014,
        i: { imageUrl: 'https://m.media-amazon.com/images/M/test._V1_.jpg' },
      },
      {
        imdbId: 'tt0816692',
        labelRu: 'Интерстеллар',
        durationMinutes: 169,
        director: 'Кристофер Нолан',
        year: '2014',
      },
    );

    expect(result?.title).toBe('Интерстеллар');
    expect(result?.categoryId).toBe('movies');
    expect(result?.durationMinutes).toBe(169);
    expect(result?.creator).toBe('Кристофер Нолан');
    expect(result?.year).toBe('2014');
    expect(result?.coverUrl).toBe('https://m.media-amazon.com/images/M/test._V1_UX360_.jpg');
  });

  it('normalizes iTunes movie runtime in minutes and release year', () => {
    const result = normalizeItunesMovie({
      trackId: 100,
      trackName: 'Dune: Part Two',
      artistName: 'Denis Villeneuve',
      releaseDate: '2024-03-01T08:00:00Z',
      trackTimeMillis: 166 * 60000,
      artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg',
    });

    expect(result).not.toBeNull();
    expect(result?.categoryId).toBe('movies');
    expect(result?.year).toBe('2024');
    expect(result?.durationMinutes).toBe(166);
    expect(result?.creator).toBe('Denis Villeneuve');
    expect(result?.coverUrl).toBe('https://is1-ssl.mzstatic.com/image/thumb/600x600bb.jpg');
  });

  it('normalizes Open Library book metadata', () => {
    const result = normalizeOpenLibraryBook({
      key: '/works/OL1W',
      title: 'The Martian',
      author_name: ['Andy Weir'],
      first_publish_year: 2011,
      number_of_pages_median: 384,
      cover_i: 11447888,
    });

    expect(result?.categoryId).toBe('books');
    expect(result?.pagesCount).toBe(384);
    expect(result?.year).toBe('2011');
    expect(result?.coverUrl).toBe('https://covers.openlibrary.org/b/id/11447888-M.jpg');
  });

  it('rejects unsafe cover URLs and accepts https and image data URLs', () => {
    expect(sanitizeCoverUrl('javascript:alert(1)')).toBeUndefined();
    expect(sanitizeCoverUrl('data:text/html;base64,PHNjcmlwdD4=')).toBeUndefined();
    expect(sanitizeCoverUrl('https://example.com/poster.jpg')).toBe(
      'https://example.com/poster.jpg',
    );
    expect(sanitizeCoverUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe(
      'data:image/jpeg;base64,/9j/4AAQ',
    );
  });
});

describe('storage import & portable HTML', () => {
  it('throws clear Russian errors on invalid JSON import', () => {
    expect(() => parseImportedDatabase('{bad json')).toThrow(/повреждён/);
    expect(() => parseImportedDatabase('{"foo": 1}')).toThrow(/items/);
  });

  it('generates self-contained portable HTML without type=module and safely escapes script tags', () => {
    const item: MediaItem = {
      id: 'x1',
      title: 'Фильм с </script> в названии',
      categoryId: 'movies',
      status: 'planned',
      priority: 'high',
      progress: 0,
      total: 120,
      durationMinutes: 120,
      queueOrder: 1,
      tags: [],
      coverUrl: 'https://example.com/cover.jpg',
      notes: '<script>alert(1)</script>',
      createdAt: '2026-12-12T00:00:00Z',
      updatedAt: '2026-12-12T00:00:00Z',
    };

    const html = generatePortableHtml(
      DEFAULT_CATEGORIES,
      [item],
      'dark',
      'Данил',
      'https://example.com',
    );

    expect(html).toContain('<!doctype html>');
    expect(html).toContain('class="dark"');
    expect(html).not.toContain('type="module"');
    expect(html).toContain('id="khronika-seed"');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('\\u003c/script\\u003e');
    expect(html).toContain('https://example.com');
    expect(html).toContain('https://example.com/cover.jpg');
    expect(html).toContain('id="mood-query-input"');
    expect(html).toContain('id="btn-mood-search"');
    expect(html).toContain('OFFLINE_CATALOG');
    expect(html).toContain('renderCover');

    const scriptMatch = html.match(/<script id="khronika-app-script">([\s\S]*?)<\/script>/);
    expect(scriptMatch).not.toBeNull();
    expect(() => new Function(scriptMatch![1])).not.toThrow();
  });
});

describe('free-text mood recommendations', () => {
  it('validates minimum query length before network call', async () => {
    await expect(recommendMediaByPrompt('ок')).rejects.toThrow(/минимум 3 символа/);
  });

  it('maps movie and series recommendations into queue items with durations and notes', () => {
    const moviePayload = recommendationToNewItemPayload(
      {
        id: 'r1',
        title: 'Эта замечательная жизнь',
        originalTitle: "It's a Wonderful Life",
        categoryId: 'movies',
        year: '1946',
        creator: 'Фрэнк Капра',
        durationMinutes: 130,
        episodesCount: 1,
        whyFits: 'Классический добрый новогодний фильм для всей семьи.',
        tags: ['новогодний', 'семейный', 'классика'],
        coverUrl: 'https://example.com/wonderful.jpg',
      },
      DEFAULT_CATEGORIES,
      'planned',
    );

    expect(moviePayload.categoryId).toBe('movies');
    expect(moviePayload.durationMinutes).toBe(130);
    expect(moviePayload.total).toBe(130);
    expect(moviePayload.status).toBe('planned');
    expect(moviePayload.notes).toContain('Классический добрый новогодний фильм');
    expect(moviePayload.notes).toContain("It's a Wonderful Life");
    expect(moviePayload.coverUrl).toBe('https://example.com/wonderful.jpg');

    const seriesPayload = recommendationToNewItemPayload(
      {
        id: 'r2',
        title: 'Ход королевы',
        categoryId: 'series',
        year: '2020',
        creator: 'Скотт Фрэнк',
        episodesCount: 7,
        avgEpisodeMinutes: 55,
        whyFits: 'Захватывающий мини-сериал на выходные.',
        tags: ['драма', 'мини-сериал'],
      },
      DEFAULT_CATEGORIES,
      'in_progress',
    );

    expect(seriesPayload.categoryId).toBe('series');
    expect(seriesPayload.status).toBe('in_progress');
    expect(seriesPayload.total).toBe(7);
    expect(seriesPayload.avgEpisodeMinutes).toBe(55);
    expect(seriesPayload.durationMinutes).toBe(385);
    expect(seriesPayload.season).toBe(1);
  });
});

