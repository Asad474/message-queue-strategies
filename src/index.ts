import { BROKER_TYPES } from './constants/broker';
import { MessageBrokerContext } from './context/message-broker.context';
import { QueueFactory } from './factories/queue.factory';
import logger from './logger';

async function main(): Promise<void> {
  // ─── Memory Strategy ───────────────────────────────────────────────
  logger.info('Testing MemoryStrategy...');
  const memoryStrategy = QueueFactory.create(BROKER_TYPES.MEMORY);
  const context = new MessageBrokerContext(memoryStrategy); // ← Context with strategy

  await context.connect();
  await context.subscribe('memory-queue', async (msg) => {
    logger.info(`Memory received: ${JSON.stringify(msg.content)}`);
  });
  await context.publish('memory-queue', { hello: 'from memory' });
  await context.disconnect();

  // ─── Redis Strategy (swap at runtime!) ────────────────────────────
  logger.info('Testing RedisStrategy...');
  const redisStrategy = QueueFactory.create(BROKER_TYPES.REDIS, {
    host: process.env.REDIS_HOST,
    port: Number(process.env.REDIS_PORT),
  });

  context.setStrategy(redisStrategy); // ← Runtime strategy swap!

  await context.connect();
  await context.subscribe('redis-queue', async (msg) => {
    logger.info(`Redis received: ${JSON.stringify(msg.content)}`);
  });
  await context.publish('redis-queue', { hello: 'from redis' });
  await new Promise<void>((resolve) => setTimeout(resolve, 1000));
  await context.disconnect();

  // ─── RabbitMQ Strategy ─────────────────────────────────────────────
  logger.info('Testing RabbitMQStrategy...');
  const rabbitStrategy = QueueFactory.create(BROKER_TYPES.RABBITMQ, {
    host: process.env.RABBITMQ_HOST,
    port: process.env.RABBITMQ_PORT,
    username: process.env.RABBITMQ_USER,
    password: process.env.RABBITMQ_PASSWORD,
  });

  context.setStrategy(rabbitStrategy); // ← Another runtime swap!

  await context.connect();
  await context.subscribe('rabbitmq-queue', async (msg) => {
    logger.info(`RabbitMQ received: ${JSON.stringify(msg.content)}`);
  });
  await context.publish('rabbitmq-queue', { hello: 'from rabbitmq' });
  await new Promise<void>((resolve) => setTimeout(resolve, 1000));
  await context.disconnect();
}

main().catch((error) => {
  logger.error(`Error: ${error}`);
  process.exit(1);
});
