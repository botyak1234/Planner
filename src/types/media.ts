export type MediaStatus =
  | 'in_progress'
  | 'planned'
  | 'on_hold'
  | 'completed'
  | 'dropped';

export type MediaPriority = 'high' | 'normal' | 'low';

export type CategoryIconKind =
  | 'series'
  | 'movie'
  | 'book'
  | 'anime'
  | 'game'
  | 'course'
  | 'other';

export interface MediaCategory {
  id: string;
  name: string;
  unit: string;
  step: number;
  hasSeasons?: boolean;
  defaultUnitMinutes?: number;
  icon: CategoryIconKind;
  isCustom?: boolean;
}

export interface MediaItem {
  id: string;
  title: string;
  categoryId: string;
  status: MediaStatus;
  priority: MediaPriority;
  progress: number;
  total: number;
  season?: number;
  avgEpisodeMinutes?: number;
  durationMinutes?: number;
  creator?: string;
  year?: string;
  plannedDate?: string;
  queueOrder: number;
  rating?: number;
  tags: string[];
  notes?: string;
  sourceRef?: string;
  coverUrl?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LocalUserAccount {
  id: string;
  username: string;
  displayName: string;
  passwordHash: string;
  salt: string;
  isGuest?: boolean;
  createdAt: string;
}

export interface MediaLookupResult {
  externalId: string;
  title: string;
  categoryId: 'series' | 'movies' | 'anime' | 'books';
  year?: string;
  creator?: string;
  episodesCount?: number;
  avgEpisodeMinutes?: number;
  durationMinutes?: number;
  pagesCount?: number;
  sourceName: string;
  summary?: string;
  coverUrl?: string;
}

export interface MoodRecommendationItem {
  id: string;
  title: string;
  originalTitle?: string;
  categoryId: 'series' | 'movies' | 'anime' | 'books';
  year?: string;
  creator?: string;
  episodesCount?: number;
  avgEpisodeMinutes?: number;
  durationMinutes?: number;
  whyFits: string;
  tags: string[];
  coverUrl?: string;
}

export interface MoodRecommendationResponse {
  summary: string;
  items: MoodRecommendationItem[];
}

export type AppView = 'active' | 'planner' | 'library' | 'completed' | 'portable';

export type LibraryLayout = 'table' | 'cards';

export type SortOption =
  | 'queueOrder'
  | 'priority'
  | 'plannedDate'
  | 'updatedAt'
  | 'progress'
  | 'rating'
  | 'title';

export interface PlannerDatabase {
  version: 1;
  appName: 'Khronika';
  exportedAt: string;
  updatedAt: string;
  theme: 'light' | 'dark';
  ownerUsername?: string;
  categories: MediaCategory[];
  items: MediaItem[];
}
