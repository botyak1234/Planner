import { DEFAULT_CATEGORIES, createSeedItems } from '../data/defaults';
import type { MediaCategory, MediaItem, PlannerDatabase } from '../types/media';

const LEGACY_STORAGE_KEY = 'khronika_planner_v1';
const THEME_KEY = 'khronika_theme_v1';

export function getPlannerStorageKey(userId?: string): string {
  if (!userId || userId === 'guest') return LEGACY_STORAGE_KEY;
  return `khronika_planner_v1_${userId}`;
}

export function todayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function offsetDateISO(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatRussianDate(iso?: string): string {
  if (!iso) return 'Без даты';
  const today = todayISO();
  if (iso === today) return 'Сегодня';
  if (iso === offsetDateISO(1)) return 'Завтра';
  if (iso === offsetDateISO(-1)) return 'Вчера';

  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(date.getTime())) return iso;

  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  }).format(date);
}

export function isOverdue(iso?: string): boolean {
  if (!iso) return false;
  return iso < todayISO();
}

export function isWithinDays(iso: string | undefined, maxDays: number): boolean {
  if (!iso) return false;
  const today = todayISO();
  const limit = offsetDateISO(maxDays);
  return iso >= today && iso <= limit;
}

export function generateId(prefix = 'item'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function loadInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore storage errors
  }
}

export function loadPlannerState(userId?: string): {
  categories: MediaCategory[];
  items: MediaItem[];
  isFreshSeed: boolean;
} {
  const storageKey = getPlannerStorageKey(userId);
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlannerDatabase>;
      if (Array.isArray(parsed.items)) {
        const categories =
          Array.isArray(parsed.categories) && parsed.categories.length > 0
            ? parsed.categories
            : DEFAULT_CATEGORIES;
        return {
          categories,
          items: parsed.items,
          isFreshSeed: false,
        };
      }
    }
  } catch {
    // fallback to seed
  }

  const seeded: PlannerDatabase = {
    version: 1,
    appName: 'Khronika',
    exportedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    theme: loadInitialTheme(),
    categories: DEFAULT_CATEGORIES,
    items: createSeedItems(),
  };
  savePlannerState(seeded.categories, seeded.items, seeded.theme, userId);
  return {
    categories: seeded.categories,
    items: seeded.items,
    isFreshSeed: true,
  };
}

export function savePlannerState(
  categories: MediaCategory[],
  items: MediaItem[],
  theme: 'light' | 'dark',
  userId?: string,
): { ok: boolean; error?: string } {
  const storageKey = getPlannerStorageKey(userId);
  try {
    const payload: PlannerDatabase = {
      version: 1,
      appName: 'Khronika',
      exportedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      theme,
      categories,
      items,
    };
    localStorage.setItem(storageKey, JSON.stringify(payload));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        'Не удалось сохранить данные в память браузера (закончилось место или включён строгий режим инкогнито). Сделайте резервную копию в JSON или HTML.',
    };
  }
}

export function buildExportPayload(
  categories: MediaCategory[],
  items: MediaItem[],
  theme: 'light' | 'dark',
  ownerUsername?: string,
): PlannerDatabase {
  const now = new Date().toISOString();
  return {
    version: 1,
    appName: 'Khronika',
    exportedAt: now,
    updatedAt: now,
    theme,
    ownerUsername,
    categories,
    items,
  };
}

export function parseImportedDatabase(rawText: string): {
  categories: MediaCategory[];
  items: MediaItem[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error(
      'Файл повреждён или не является корректным JSON. Проверьте выбранный файл.',
    );
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Файл не содержит корректной структуры базы.');
  }
  const obj = parsed as Partial<PlannerDatabase>;
  if (!Array.isArray(obj.items)) {
    throw new Error('В файле отсутствует список записей (items).');
  }

  const validItems: MediaItem[] = obj.items
    .filter(
      (it): it is MediaItem =>
        Boolean(it && typeof it === 'object' && typeof it.title === 'string' && it.title.trim()),
    )
    .map((it, idx) => ({
      id: typeof it.id === 'string' && it.id ? it.id : generateId('imp'),
      title: it.title.trim(),
      categoryId: typeof it.categoryId === 'string' && it.categoryId ? it.categoryId : 'other',
      status:
        it.status === 'in_progress' ||
        it.status === 'planned' ||
        it.status === 'on_hold' ||
        it.status === 'completed' ||
        it.status === 'dropped'
          ? it.status
          : 'planned',
      priority:
        it.priority === 'high' || it.priority === 'normal' || it.priority === 'low'
          ? it.priority
          : 'normal',
      progress: Number.isFinite(Number(it.progress)) ? Math.max(0, Number(it.progress)) : 0,
      total: Number.isFinite(Number(it.total)) ? Math.max(0, Number(it.total)) : 0,
      season:
        it.season !== undefined && Number.isFinite(Number(it.season))
          ? Number(it.season)
          : undefined,
      avgEpisodeMinutes:
        it.avgEpisodeMinutes !== undefined && Number.isFinite(Number(it.avgEpisodeMinutes))
          ? Math.max(1, Number(it.avgEpisodeMinutes))
          : undefined,
      durationMinutes:
        it.durationMinutes !== undefined && Number.isFinite(Number(it.durationMinutes))
          ? Math.max(1, Number(it.durationMinutes))
          : undefined,
      creator: typeof it.creator === 'string' ? it.creator : undefined,
      year: typeof it.year === 'string' ? it.year : undefined,
      plannedDate: typeof it.plannedDate === 'string' ? it.plannedDate : undefined,
      queueOrder: Number.isFinite(Number(it.queueOrder)) ? Number(it.queueOrder) : idx + 1,
      rating:
        it.rating !== undefined && Number.isFinite(Number(it.rating))
          ? Math.min(10, Math.max(1, Number(it.rating)))
          : undefined,
      tags: Array.isArray(it.tags) ? it.tags.filter((t): t is string => typeof t === 'string') : [],
      notes: typeof it.notes === 'string' ? it.notes : undefined,
      sourceRef: typeof it.sourceRef === 'string' ? it.sourceRef : undefined,
      completedAt: typeof it.completedAt === 'string' ? it.completedAt : undefined,
      createdAt: typeof it.createdAt === 'string' ? it.createdAt : new Date().toISOString(),
      updatedAt: typeof it.updatedAt === 'string' ? it.updatedAt : new Date().toISOString(),
    }));

  const categories: MediaCategory[] =
    Array.isArray(obj.categories) && obj.categories.length > 0
      ? obj.categories.filter(
          (c): c is MediaCategory =>
            Boolean(c && typeof c === 'object' && typeof c.id === 'string' && typeof c.name === 'string'),
        )
      : DEFAULT_CATEGORIES;

  return { categories, items: validItems };
}
