# message-queue-strategies

A TypeScript implementation of the **Strategy** and **Factory** design patterns for message queues, with support for **Redis**, **RabbitMQ**, and **In-Memory** brokers.

---

## Table of Contents

- [Overview](#overview)
- [Design Patterns](#design-patterns)
  - [Strategy Pattern](#strategy-pattern)
  - [Factory Pattern](#factory-pattern)
- [Supported Strategies](#supported-strategies)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Usage](#usage)
- [Running the Scripts](#running-the-scripts)

---

## Overview

This project demonstrates how to decouple message queue implementations from business logic using the **Strategy** and **Factory** patterns. You can switch between Redis, RabbitMQ, or an in-memory queue without changing any application code — only the configuration changes.

---

## Design Patterns

### Strategy Pattern

The **Strategy Pattern** defines a family of algorithms (in this case, queue implementations), encapsulates each one, and makes them interchangeable.

```
                    ┌─────────────────────┐
                    │  BaseQueueStrategy  │  ← Abstract base class
                    │─────────────────────│
                    │ + connect()         │
                    │ + disconnect()      │
                    │ + publish()         │
                    │ + subscribe()       │
                    └─────────────────────┘
                               ▲
               ┌───────────────┼───────────────┐
               │               │               │
  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐
  │ MemoryStrategy │  │ RedisStrategy  │  │RabbitMQStrategy│
  └────────────────┘  └────────────────┘  └────────────────┘
```

Every strategy extends `BaseQueueStrategy` which implements `IQueueStrategy`:

```typescript
export abstract class BaseQueueStrategy implements IQueueStrategy {
  abstract connect(): Promise<void>;
  abstract disconnect(): Promise<void>;
  abstract publish(queue: string, content: unknown): Promise<string>;
  abstract subscribe(
    queue: string,
    callback: (msg: Message) => Promise<void>,
  ): Promise<void>;
}
```

This means the rest of your application only ever talks to `IQueueStrategy` — it never cares whether Redis or RabbitMQ is running underneath.

---

### Factory Pattern

The **Factory Pattern** centralises the creation of strategy instances. Instead of manually instantiating strategies, you ask the factory for one by name.

```
QueueFactory.create('redis', config)     → RedisStrategy
QueueFactory.create('rabbitmq', config)  → RabbitMQStrategy
QueueFactory.create('memory')            → MemoryStrategy
```

```typescript
export class QueueFactory {
  static create(type: BrokerType, config?: any): IQueueStrategy {
    switch (type) {
      case BROKER_TYPES.MEMORY:
        return new MemoryStrategy();
      case BROKER_TYPES.RABBITMQ:
        return new RabbitMQStrategy(config);
      case BROKER_TYPES.REDIS:
        return new RedisStrategy(config);
      default:
        throw new Error(`Unknown broker type: ${type}`);
    }
  }
}
```

Broker types are defined as constants in `BROKER_TYPES` to avoid magic strings:

```typescript
// constants/broker.ts
export const BROKER_TYPES = {
  MEMORY: 'memory',
  REDIS: 'redis',
  RABBITMQ: 'rabbitmq',
} as const;

export type BrokerType = (typeof BROKER_TYPES)[keyof typeof BROKER_TYPES];
```

This means switching brokers is a one-line change in your config — no refactoring required.

---

## Supported Strategies

| Strategy           | Broker    | Use Case                      |
| ------------------ | --------- | ----------------------------- |
| `MemoryStrategy`   | In-Memory | Local development, testing    |
| `RedisStrategy`    | Redis     | Lightweight, fast queues      |
| `RabbitMQStrategy` | RabbitMQ  | Production, reliable delivery |

### MemoryStrategy

- No infrastructure required
- Messages are stored in a `Map` in process memory
- Supports multiple subscribers per queue
- Messages published before a subscriber registers are held and delivered on subscribe
- Data is lost on process restart

### RedisStrategy

- Uses Redis Lists (`rPush` / `blPop`) as a FIFO queue
- Uses **two separate clients** — one for publishing, one for blocking subscribe — to avoid blocking conflicts
- Supports reconnection with exponential backoff
- Messages survive process restarts (persisted in Redis)

### RabbitMQStrategy

- Uses a `direct` exchange with queue name as routing key
- Supports message acknowledgement (`ack`) and rejection (`nack`)
- Uses `prefetch(1)` to process one message at a time
- Failed messages are discarded (not requeued) to avoid infinite retry loops
- Messages survive process restarts (durable queues and exchanges)
