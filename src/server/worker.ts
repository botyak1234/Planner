import 'dotenv/config';
import { eventBroker } from './broker/eventBroker.ts';
import {
  registerWorkerHandlers,
  runWorkerMaintenanceTick,
} from './services/workerService.ts';

const TICK_INTERVAL_MS = 15_000;

async function startWorker() {
  registerWorkerHandlers();
  await eventBroker.startRabbitConsumer();

  console.log('Khronika background worker started');

  const timer = setInterval(() => {
    void runWorkerMaintenanceTick().catch((err) => {
      console.error('Worker maintenance tick error:', err);
    });
  }, TICK_INTERVAL_MS);

  const shutdown = () => {
    clearInterval(timer);
    console.log('Khronika background worker shutting down');
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

void startWorker();
