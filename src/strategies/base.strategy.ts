import { IQueueStrategy, Message } from '../interfaces/queue.interface';

/**
 * Base class with common functionality for all queue strategies
 */
export abstract class BaseQueueStrategy implements IQueueStrategy {
  abstract connect(): Promise<void>;
  abstract disconnect(): Promise<void>;
  abstract publish(queue: string, content: unknown): Promise<string>;
  abstract subscribe(
    queue: string,
    callback: (msg: Message) => Promise<void>,
  ): Promise<void>;
}
