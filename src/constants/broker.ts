export const BROKER_TYPES = {
  MEMORY: 'memory',
  RABBITMQ: 'rabbitmq',
  KAFKA: 'kafka',
  REDIS: 'redis',
} as const;

export type BrokerType = (typeof BROKER_TYPES)[keyof typeof BROKER_TYPES];
