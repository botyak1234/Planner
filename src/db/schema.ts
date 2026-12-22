import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  theme: text('theme').notNull().default('light'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    unit: text('unit').notNull(),
    step: integer('step').notNull().default(1),
    hasSeasons: boolean('has_seasons').notNull().default(false),
    defaultUnitMinutes: integer('default_unit_minutes'),
    icon: text('icon').notNull().default('other'),
    isCustom: boolean('is_custom').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('categories_user_slug_idx').on(table.userId, table.slug)],
);

export const mediaItems = pgTable(
  'media_items',
  {
    id: serial('id').primaryKey(),
    clientId: text('client_id').notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    categoryId: text('category_id').notNull(),
    status: text('status').notNull().default('planned'),
    priority: text('priority').notNull().default('normal'),
    progress: integer('progress').notNull().default(0),
    total: integer('total').notNull().default(0),
    season: integer('season'),
    avgEpisodeMinutes: integer('avg_episode_minutes'),
    durationMinutes: integer('duration_minutes'),
    creator: text('creator'),
    year: text('year'),
    plannedDate: text('planned_date'),
    queueOrder: integer('queue_order').notNull().default(0),
    rating: integer('rating'),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    notes: text('notes'),
    sourceRef: text('source_ref'),
    coverUrl: text('cover_url'),
    completedAt: text('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('media_items_user_client_id_idx').on(table.userId, table.clientId),
    index('media_items_user_status_idx').on(table.userId, table.status),
  ],
);

export const domainEvents = pgTable(
  'domain_events',
  {
    id: serial('id').primaryKey(),
    eventId: text('event_id').notNull().unique(),
    topic: text('topic').notNull(),
    aggregateType: text('aggregate_type').notNull(),
    aggregateId: text('aggregate_id').notNull(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    processedAt: timestamp('processed_at'),
  },
  (table) => [
    index('domain_events_status_created_idx').on(table.status, table.createdAt),
    index('domain_events_topic_idx').on(table.topic),
  ],
);

export const mediaCache = pgTable(
  'media_cache',
  {
    cacheKey: text('cache_key').primaryKey(),
    namespace: text('namespace').notNull(),
    value: jsonb('value').$type<unknown>().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('media_cache_namespace_expires_idx').on(table.namespace, table.expiresAt)],
);
