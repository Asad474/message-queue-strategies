import { RedisConfig } from '../interfaces/redis.config.interface';

export const DEFAULT_REDIS_CONFIG: Partial<RedisConfig> = {
  host: 'localhost',
  port: 6379,
  password: undefined,
  db: 0,
  keyPrefix: '',
  connectionTimeout: 10000,
  tls: false,
  maxRetriesPerRequest: 5,
  keepAlive: true,
};
