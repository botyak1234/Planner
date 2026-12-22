import crypto from 'node:crypto';
import amqplib from 'amqplib';
import { asc, eq } from 'drizzle-orm';
import { db, isSqlConfigured } from '../../db/index.ts';
import { domainEvents } from '../../db/schema.ts';

export type DomainEventTopic =
  | 'media.created'
  | 'media.updated'
  | 'media.completed'
  | 'media.deleted'
  | 'media.reordered'
  | 'category.changed'
  | 'cover.requested'
  | 'library.synced';

export interface DomainEventMessage {
  eventId: string;
  topic: DomainEventTopic;
  aggregateType: string;
  aggregateId: string;
  userId?: number | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

type EventHandler = (event: DomainEventMessage) => Promise<void>;

const EXCHANGE_NAME = 'khronika.events';
const MAX_ATTEMPTS = 3;

const handlers = new Map<DomainEventTopic, EventHandler[]>();

let amqpChannel: amqplib.Channel | null = null;
let amqpInitAttempted = false;
let processingBatch = false;

async function ensureAmqpChannel(): Promise<amqplib.Channel | null> {
  const url = process.env['RABBITMQ_URL']?.trim();
  if (!url) return null;
  if (amqpInitAttempted) return amqpChannel;
  amqpInitAttempted = true;

  try {
    const conn = await amqplib.connect(url);
    conn.on('error', (err) => {
      console.error('RabbitMQ connection error:', err.message);
      amqpChannel = null;
    });
    conn.on('close', () => {
      amqpChannel = null;
    });
    const channel = await conn.createChannel();
    await channel.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });
    amqpChannel = channel;
    return channel;
  } catch (err) {
    console.error('RabbitMQ unavailable (using PostgreSQL outbox worker):', err);
    amqpChannel = null;
    return null;
  }
}

export const eventBroker = {
  subscribe(topic: DomainEventTopic, handler: EventHandler): void {
    const list = handlers.get(topic) ?? [];
    list.push(handler);
    handlers.set(topic, list);
  },

  async publish(input: {
    topic: DomainEventTopic;
    aggregateType: string;
    aggregateId: string;
    userId?: number | null;
    payload?: Record<string, unknown>;
  }): Promise<DomainEventMessage> {
    const event: DomainEventMessage = {
      eventId: crypto.randomUUID(),
      topic: input.topic,
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      userId: input.userId ?? null,
      payload: input.payload ?? {},
      createdAt: new Date().toISOString(),
    };

    if (isSqlConfigured()) {
      try {
        await db.insert(domainEvents).values({
          eventId: event.eventId,
          topic: event.topic,
          aggregateType: event.aggregateType,
          aggregateId: event.aggregateId,
          userId: event.userId,
          payload: event.payload,
          status: 'pending',
          attempts: 0,
        });
      } catch (err) {
        console.error('Failed to persist outbox event:', err);
      }
    }

    const channel = await ensureAmqpChannel();
    if (channel) {
      try {
        channel.publish(
          EXCHANGE_NAME,
          event.topic,
          Buffer.from(JSON.stringify(event)),
          { persistent: true, contentType: 'application/json' },
        );
      } catch (err) {
        console.error('RabbitMQ publish error:', err);
      }
    }

    // Trigger asynchronous non-blocking processing of pending outbox batch
    setImmediate(() => {
      void this.processPendingOutboxBatch().catch((err) => {
        console.error('Outbox batch tick failed:', err);
      });
    });

    return event;
  },

  async dispatch(event: DomainEventMessage): Promise<void> {
    const topicHandlers = handlers.get(event.topic) ?? [];
    for (const handler of topicHandlers) {
      await handler(event);
    }
  },

  async processPendingOutboxBatch(limit = 15): Promise<number> {
    if (processingBatch || !isSqlConfigured()) return 0;
    processingBatch = true;
    let processed = 0;

    try {
      const pendingRows = await db
        .select()
        .from(domainEvents)
        .where(eq(domainEvents.status, 'pending'))
        .orderBy(asc(domainEvents.createdAt))
        .limit(limit);

      for (const row of pendingRows) {
        const nextAttempt = row.attempts + 1;
        await db
          .update(domainEvents)
          .set({ status: 'processing', attempts: nextAttempt })
          .where(eq(domainEvents.id, row.id));

        try {
          await this.dispatch({
            eventId: row.eventId,
            topic: row.topic as DomainEventTopic,
            aggregateType: row.aggregateType,
            aggregateId: row.aggregateId,
            userId: row.userId,
            payload: (row.payload ?? {}) as Record<string, unknown>,
            createdAt: row.createdAt.toISOString(),
          });

          await db
            .update(domainEvents)
            .set({
              status: 'processed',
              processedAt: new Date(),
              lastError: null,
            })
            .where(eq(domainEvents.id, row.id));
          processed += 1;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Unknown worker error';
          await db
            .update(domainEvents)
            .set({
              status: nextAttempt >= MAX_ATTEMPTS ? 'failed' : 'pending',
              lastError: message.slice(0, 500),
            })
            .where(eq(domainEvents.id, row.id));
        }
      }
    } finally {
      processingBatch = false;
    }

    return processed;
  },

  async startRabbitConsumer(): Promise<void> {
    const channel = await ensureAmqpChannel();
    if (!channel) return;
    const queue = 'khronika.worker.events';
    await channel.assertQueue(queue, { durable: true });
    await channel.bindQueue(queue, EXCHANGE_NAME, '#');
    await channel.consume(queue, async (msg) => {
      if (!msg) return;
      try {
        const parsed = JSON.parse(msg.content.toString('utf8')) as DomainEventMessage;
        await this.dispatch(parsed);
        channel.ack(msg);
      } catch (err) {
        console.error('RabbitMQ consumer failed:', err);
        channel.nack(msg, false, false);
      }
    });
  },
};
