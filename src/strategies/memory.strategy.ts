import { Message } from '../interfaces/queue.interface';
import logger from '../logger';
import { BaseQueueStrategy } from './base.strategy';

export class MemoryStrategy extends BaseQueueStrategy {
  private readonly queues: Map<string, Message[]> = new Map();
  private readonly subscribers: Map<
    string,
    ((msg: Message) => Promise<void>)[]
  > = new Map();

  async connect(): Promise<void> {
    logger.info('MemoryStrategy: Connected (in-memory)');
  }

  async disconnect(): Promise<void> {
    this.queues.clear();
    this.subscribers.clear();
    logger.info('MemoryStrategy: Disconnected and cleared queues');
  }

  async publish(queue: string, content: unknown): Promise<string> {
    const message: Message = {
      id: `${Date.now()}-${Math.random()}`,
      content,
      timestamp: new Date(),
    };

    logger.info(
      `MemoryStrategy: Published message to queue "${queue}" with ID ${message.id}`,
    );

    const subscribers = this.subscribers.get(queue);

    if (subscribers && subscribers.length > 0) {
      // Subscribers exist — deliver the message directly without storing it
      for (const subscriber of subscribers) {
        try {
          await subscriber(message);
        } catch (err) {
          logger.error(`MemoryStrategy: Error in subscriber - ${err}`);
        }
      }
    } else {
      // No subscribers yet — store the message until one registers
      let queueMessages = this.queues.get(queue);
      if (!queueMessages) {
        queueMessages = [];
        this.queues.set(queue, queueMessages);
      }
      queueMessages.push(message);
      logger.warn(
        `MemoryStrategy: No subscribers for queue "${queue}", message stored`,
      );
    }

    return message.id;
  }

  async subscribe(
    queue: string,
    callback: (msg: Message) => Promise<void>,
  ): Promise<void> {
    // Register the subscriber
    let queueSubscribers = this.subscribers.get(queue);
    if (!queueSubscribers) {
      queueSubscribers = [];
      this.subscribers.set(queue, queueSubscribers);
    }
    queueSubscribers.push(callback);

    logger.info(`MemoryStrategy: Subscribed to queue "${queue}"`);

    // Process any messages that arrived before this subscriber registered
    const pendingMessages = this.queues.get(queue) || [];
    if (pendingMessages.length > 0) {
      this.queues.set(queue, []); // Clear pending messages
      logger.info(
        `MemoryStrategy: Processing ${pendingMessages.length} pending messages for queue "${queue}"`,
      );
      for (const message of pendingMessages) {
        try {
          await callback(message);
        } catch (err) {
          logger.error(
            `MemoryStrategy: Error processing pending message ${message.id} - ${err}`,
          );
        }
      }
    }
  }
}
