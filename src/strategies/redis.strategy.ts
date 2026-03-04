import { RedisClientType } from '@redis/client';
import { createClient } from 'redis';
import { Message } from '../interfaces/queue.interface';
import { RedisConfig } from '../interfaces/redis.config.interface';
import logger from '../logger';
import { BaseQueueStrategy } from './base.strategy';

export class RedisStrategy extends BaseQueueStrategy {
  private publishClient: RedisClientType | null = null;
  private subscribeClient: RedisClientType | null = null;
  private readonly config: RedisConfig;
  private isRunning: boolean = false;

  constructor(config: RedisConfig) {
    super();
    this.config = {
      host: config.host,
      port: config.port,
      password: config.password,
      db: config.db,
      keyPrefix: config.keyPrefix,
      connectionTimeout: config.connectionTimeout,
      tls: config.tls,
      maxRetriesPerRequest: config.maxRetriesPerRequest,
      keepAlive: config.keepAlive,
    };
  }

  private createRedisClient(): RedisClientType {
    const client = createClient({
      url: `redis://${this.config.host}:${this.config.port}`,
      password: this.config.password,
      database: this.config.db,
      socket: {
        connectTimeout: this.config.connectionTimeout,
        keepAlive: this.config.keepAlive,
        reconnectStrategy: (retries) => {
          if (retries > (this.config.maxRetriesPerRequest ?? 5)) {
            logger.error('RedisStrategy: Max retries exceeded');
            return new Error('RedisStrategy: Max retries exceeded');
          }
          return Math.min(retries * 100, 3000);
        },
      },
    }) as RedisClientType;

    // Register error handler BEFORE connecting
    client.on('error', (error) => {
      logger.error(`RedisStrategy: Client error - ${error}`);
    });

    return client;
  }

  async connect(): Promise<void> {
    try {
      // Separate clients: one for publish, one for blocking subscribe
      this.publishClient = this.createRedisClient();
      this.subscribeClient = this.createRedisClient();

      await this.publishClient.connect();
      await this.subscribeClient.connect();

      this.isRunning = true;

      logger.info(
        `RedisStrategy: Connected to Redis with host ${this.config.host} and port ${this.config.port}`,
      );
    } catch (error) {
      logger.error(`RedisStrategy: Connection error - ${error}`);
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    try {
      this.isRunning = false;

      if (this.publishClient) {
        await this.publishClient.quit();
        this.publishClient = null;
      }

      if (this.subscribeClient) {
        await this.subscribeClient.quit();
        this.subscribeClient = null;
      }

      logger.info('RedisStrategy: Disconnected from Redis');
    } catch (error) {
      logger.error(`RedisStrategy: Disconnection error - ${error}`);
      throw error;
    }
  }

  async publish(queue: string, content: unknown): Promise<string> {
    if (!this.publishClient) {
      throw new Error('RedisStrategy: Not connected to Redis');
    }

    const message: Message = {
      id: `${Date.now()}-${Math.random()}`,
      content,
      timestamp: new Date(),
    };

    // Store message as JSON string in Redis list
    await this.publishClient.rPush(queue, JSON.stringify(message));

    logger.info(
      `RedisStrategy: Published message to queue "${queue}" with ID ${message.id}`,
    );

    return message.id;
  }

  async subscribe(
    queue: string,
    callback: (message: Message) => Promise<void>,
  ): Promise<void> {
    if (!this.subscribeClient) {
      throw new Error('RedisStrategy: Not connected to Redis');
    }

    logger.info(`RedisStrategy: Subscribing to queue "${queue}"`);

    // Runs in background — .catch() handles any unexpected errors that escape the loop
    (async (): Promise<void> => {
      while (this.isRunning) {
        const client = this.subscribeClient;
        if (!client) break;

        try {
          // Use a timeout of 2s so the loop can check isRunning and exit cleanly
          const result = await client.blPop(queue, 2);

          if (result) {
            const parsedMessage: Message = JSON.parse(result.element);

            logger.info(
              `RedisStrategy: Processing message from queue "${queue}" with ID ${parsedMessage.id}`,
            );

            try {
              await callback(parsedMessage);
            } catch (callbackError) {
              logger.error(
                `RedisStrategy: Error in callback for message ${parsedMessage.id} - ${callbackError}`,
              );
            }
          }
        } catch (error) {
          if (!this.isRunning) break;
          logger.error(
            `RedisStrategy: Error processing queue "${queue}" - ${error}`,
          );

          // 1 second delay before retrying to avoid error storms
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
      }

      logger.info(`RedisStrategy: Stopped listening to queue "${queue}"`);
    })().catch((error) => {
      // Catches any unexpected errors that bubble out of the loop
      logger.error(
        `RedisStrategy: Unhandled background error in queue "${queue}" - ${error}`,
      );
    });

    logger.info(`RedisStrategy: Successfully subscribed to queue "${queue}"`);
  }
}
