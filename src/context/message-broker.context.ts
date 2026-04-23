import { Message } from '../interfaces/queue.interface';
import { BaseQueueStrategy } from '../strategies/base.strategy';

/**
 * Context class - This is what uses the strategy
 * Client code interacts with THIS class, not the strategies directly
 */
export class MessageBrokerContext {
  private strategy: BaseQueueStrategy;

  constructor(strategy: BaseQueueStrategy) {
    this.strategy = strategy;
  }

  // Allow runtime strategy swapping (optional but powerful)
  setStrategy(strategy: BaseQueueStrategy): void {
    this.strategy = strategy;
  }

  // Delegate operations to the current strategy
  async connect(): Promise<void> {
    return this.strategy.connect();
  }

  async disconnect(): Promise<void> {
    return this.strategy.disconnect();
  }

  async publish(queue: string, content: unknown): Promise<string> {
    return this.strategy.publish(queue, content);
  }

  async subscribe(
    queue: string,
    callback: (msg: Message) => Promise<void>,
  ): Promise<void> {
    return this.strategy.subscribe(queue, callback);
  }
}
