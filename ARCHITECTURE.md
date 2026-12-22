# Архитектура сервиса «Хроника»

«Хроника» объединяет два режима работы в единой модульной системе:
- **Облачный клиент-серверный режим** (вход через Google, база PostgreSQL, кеширование Redis + L2 PostgreSQL, событийный брокер Outbox / RabbitMQ, фоновый воркер).
- **Автономный режим** (локальный профиль / гость в `localStorage` и переносимый один `.html`-файл для флешки без установки дополнительного ПО).

## Схема потоков данных

```text
[React SPA / Мобильный клиент / Портативный HTML]
                    │
                    ▼
          [API Gateway — Express]
    (src/server/gateway/routes.ts + Zod)
     ├── Публичный /api/media/* (CORS)
     │     ├── Catalog Service       ──► L1 Redis/Memory ──► L2 PG media_cache ──► TVMaze / IMDb / Wikidata / iTunes / OpenLibrary
     │     └── Recommendation Service ──► L1 Redis/Memory ──► Gemini API
     │
     └── Защищённые маршруты (Bearer ID Token — Firebase Auth)
           ├── User Service          ──► PostgreSQL (users, начальное заполнение категорий)
           └── Library Service       ──► L1 Redis/Memory (cache-aside)
                                     ├── PostgreSQL (categories, media_items)
                                     └── Event Broker (Transactional Outbox + RabbitMQ)
                                                 │
                                                 ▼
                                      [Background Worker]
                                     (src/server/worker.ts)
                                     ├── Догрузка обложек (cover.requested)
                                     ├── Инвалидация кеша библиотеки
                                     └── Очистка просроченного L2-кеша
```

## Слои и модули

- `server.ts` — точка входа API Gateway и раздача Vite/статического фронтенда.
- `src/server/gateway/routes.ts` — маршрутизация, авторизация, валидация запросов через Zod (`validation.ts`) и единый формат понятных ошибок.
- `src/server/cache/cacheService.ts` — двухуровневый кеш: **L1 Redis** (через `ioredis` при заданном `REDIS_URL`, с автоматическим безопасным откатом в bounded in-memory LRU) и **L2 PostgreSQL** (`media_cache`).
- `src/server/broker/eventBroker.ts` — публикация доменных событий (`media.created`, `media.updated`, `media.completed`, `media.deleted`, `media.reordered`, `category.changed`, `cover.requested`, `library.synced`) в таблицу **domain_events** (Transactional Outbox) и опционально в **RabbitMQ** (topic exchange `khronika.events`).
- `src/server/services/userService.ts` — атомарный upsert пользователя и одноразовое создание стартовых категорий и примеров.
- `src/server/services/libraryService.ts` — CRUD записей и категорий, перестановка очереди, пакетное обновление обложек, импорт/миграция с локального устройства.
- `src/server/services/catalogService.ts` — поиск длительности, серий, года и обложек во внешних справочниках с кешированием.
- `src/server/services/recommendationService.ts` — подборки по свободному описанию настроения с обогащением обложками.
- `src/server/services/workerService.ts` и `src/server/worker.ts` — обработчики событий и отдельный процесс воркера с периодическим обслуживанием outbox и кеша.
- `src/db/schema.ts` — схема PostgreSQL (Drizzle ORM): `users`, `categories`, `media_items`, `domain_events`, `media_cache`.
- `src/middleware/auth.ts` — криптографическая проверка Firebase ID Token (Bearer).

## Переменные окружения

Полный шаблон без секретов находится в `.env.example`:
- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD` (и `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` для миграций)
- `REDIS_URL` (опционально; без него используется встроенный in-memory кеш)
- `RABBITMQ_URL` (опционально; без него события обрабатываются через PostgreSQL Outbox)
- `GEMINI_API_KEY` (только на сервере для подборок по описанию)

## Запуск полного стека через Docker Compose

```bash
docker compose up --build
```

Стек поднимает контейнеры: `postgres` (PostgreSQL 16), `redis` (Redis 7), `rabbitmq` (RabbitMQ 3 с панелью управления на порту 15672), `api-gateway` (порт 3000) и `worker`.
