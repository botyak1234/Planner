import { z } from 'zod';

export const mediaStatusSchema = z.enum([
  'in_progress',
  'planned',
  'on_hold',
  'completed',
  'dropped',
]);

export const mediaPrioritySchema = z.enum(['high', 'normal', 'low']);

export const categoryIconSchema = z.enum([
  'series',
  'movie',
  'book',
  'anime',
  'game',
  'course',
  'other',
]);

export const recommendRequestSchema = z.object({
  query: z
    .string()
    .trim()
    .min(3, 'Опишите пожелание чуть подробнее (минимум 3 символа).')
    .max(400, 'Описание слишком длинное (максимум 400 символов).'),
  excludeTitles: z
    .array(z.string().trim().min(1).max(120))
    .max(40)
    .optional()
    .default([]),
});

export const mediaItemInputSchema = z.object({
  id: z.string().trim().min(1).max(120).optional(),
  title: z.string().trim().min(1, 'Укажите название.').max(200),
  categoryId: z.string().trim().min(1).max(64),
  status: mediaStatusSchema.default('planned'),
  priority: mediaPrioritySchema.default('normal'),
  progress: z.number().finite().min(0).max(1_000_000).default(0),
  total: z.number().finite().min(0).max(1_000_000).default(0),
  season: z.number().finite().int().min(1).max(500).optional(),
  avgEpisodeMinutes: z.number().finite().min(1).max(1440).optional(),
  durationMinutes: z.number().finite().min(1).max(100_000).optional(),
  creator: z.string().trim().max(200).optional(),
  year: z.string().trim().max(20).optional(),
  plannedDate: z.string().trim().max(32).optional(),
  rating: z.number().finite().min(1).max(10).optional(),
  tags: z.array(z.string().trim().min(1).max(64)).max(30).default([]),
  notes: z.string().trim().max(5000).optional(),
  sourceRef: z.string().trim().max(500).optional(),
  coverUrl: z.string().trim().max(400_000).optional(),
  completedAt: z.string().trim().max(32).optional(),
});

export const patchMediaItemSchema = z.object({
  progress: z.number().finite().min(0).max(1_000_000).optional(),
  status: mediaStatusSchema.optional(),
  plannedDate: z.string().trim().max(32).nullable().optional(),
  completedAt: z.string().trim().max(32).nullable().optional(),
});

export const reorderQueueSchema = z.object({
  orderedIds: z.array(z.string().trim().min(1).max(120)).min(1).max(1000),
});

export const batchCoversSchema = z.object({
  updates: z.record(z.string().min(1).max(120), z.string().max(400_000)),
});

export const categoryInputSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9_-]+$/i, 'Идентификатор категории может содержать только латинские буквы, цифры, _ и -.'),
  name: z.string().trim().min(1, 'Укажите название категории.').max(64),
  unit: z.string().trim().min(1, 'Укажите единицу измерения.').max(32),
  step: z.number().finite().positive().max(1000).default(1),
  hasSeasons: z.boolean().optional(),
  defaultUnitMinutes: z.number().finite().min(1).max(1440).optional(),
  icon: categoryIconSchema.default('other'),
  isCustom: z.boolean().optional(),
});

export const syncImportSchema = z.object({
  mode: z.enum(['merge', 'replace']).default('merge'),
  categories: z.array(categoryInputSchema).max(100).default([]),
  items: z
    .array(
      mediaItemInputSchema.extend({
        id: z.string().trim().min(1).max(120).optional(),
        queueOrder: z.number().finite().int().min(0).max(100_000).optional(),
        createdAt: z.string().optional(),
        updatedAt: z.string().optional(),
      }),
    )
    .max(1000)
    .default([]),
});

export const themeSchema = z.object({
  theme: z.enum(['light', 'dark']),
});
