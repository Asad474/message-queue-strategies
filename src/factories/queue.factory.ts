import { BROKER_TYPES, BrokerType } from '../constants/broker';
import { IQueueStrategy } from '../interfaces/queue.interface';
import { RabbitMQConfig } from '../interfaces/rabbitmq.config.interface';
import { RedisConfig } from '../interfaces/redis.config.interface';
import { MemoryStrategy } from '../strategies/memory.strategy';
import { RabbitMQStrategy } from '../strategies/rabbitmq.strategy';
import { RedisStrategy } from '../strategies/redis.strategy';

export class QueueFactory {
  static create(type: BrokerType, config?: unknown): IQueueStrategy {
    switch (type) {
      case BROKER_TYPES.MEMORY:
        return new MemoryStrategy();
      case BROKER_TYPES.RABBITMQ:
        return new RabbitMQStrategy(config as RabbitMQConfig);
      case BROKER_TYPES.REDIS:
        return new RedisStrategy(config as RedisConfig);
      default:
        throw new Error(`Unknown broker type: ${type}`);
    }
  }
}
