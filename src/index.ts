import { BROKER_TYPES } from './constants/broker';
import { QueueFactory } from './factories/queue.factory';
import logger from './logger';

async function main(): Promise<void> {
  // ─── Memory Strategy ───────────────────────────────────────────────
  logger.info('Testing MemoryStrategy...');
  const memoryStrategy = QueueFactory.create(BROKER_TYPES.MEMORY);
  await memoryStrategy.connect();

  await memoryStrategy.subscribe('memory-queue', async (msg) => {
    logger.info(`Memory received: ${JSON.stringify(msg.content)}`);
  });

  await memoryStrategy.publish('memory-queue', { hello: 'from memory' });
  await memoryStrategy.disconnect();

  // ─── Redis Strategy ────────────────────────────────────────────────
  logger.info('Testing RedisStrategy...');
  const redisStrategy = QueueFactory.create(BROKER_TYPES.REDIS, {
    host: process.env.REDIS_HOST,
    port: Number(process.env.REDIS_PORT),
  });
  await redisStrategy.connect();

  await redisStrategy.subscribe('redis-queue', async (msg) => {
    logger.info(`Redis received: ${JSON.stringify(msg.content)}`);
  });

  await redisStrategy.publish('redis-queue', { hello: 'from redis' });

  await new Promise<void>((resolve) => setTimeout(resolve, 1000));
  await redisStrategy.disconnect();

  // ─── RabbitMQ Strategy ─────────────────────────────────────────────
  logger.info('Testing RabbitMQStrategy...');
  const rabbitStrategy = QueueFactory.create(BROKER_TYPES.RABBITMQ, {
    host: process.env.RABBITMQ_HOST,
    port: process.env.RABBITMQ_PORT,
    username: process.env.RABBITMQ_USER,
    password: process.env.RABBITMQ_PASSWORD,
  });
  await rabbitStrategy.connect();

  await rabbitStrategy.subscribe('rabbitmq-queue', async (msg) => {
    logger.info(`RabbitMQ received: ${JSON.stringify(msg.content)}`);
  });

  await rabbitStrategy.publish('rabbitmq-queue', { hello: 'from rabbitmq' });

  await new Promise<void>((resolve) => setTimeout(resolve, 1000));
  await rabbitStrategy.disconnect();
}

main().catch((error) => {
  logger.error(`Error: ${error}`);
  process.exit(1);
});
