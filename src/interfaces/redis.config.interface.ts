export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
  db?: number;
  keyPrefix?: string;
  connectionTimeout?: number;
  tls?: boolean;
  maxRetriesPerRequest?: number;
  keepAlive?: boolean;
}
