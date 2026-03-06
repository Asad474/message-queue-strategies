import { createClient } from 'redis';
import { Message } from '../../src/interfaces/queue.interface';
import { RedisStrategy } from '../../src/strategies/redis.strategy';

// mock logger
jest.mock('../../src/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

// mock redis
jest.mock('redis');

describe('RedisStrategy', () => {
  let strategy: RedisStrategy;
  let redisMockClient: jest.Mocked<any>;

  beforeEach(async () => {
    redisMockClient = {
      connect: jest.fn().mockResolvedValue(undefined),
      quit: jest.fn().mockResolvedValue(undefined),
      rPush: jest.fn().mockResolvedValue(undefined),
      blPop: jest.fn().mockResolvedValue(null),
      on: jest.fn(),
    };

    (createClient as jest.Mock).mockReturnValue(redisMockClient);

    strategy = new RedisStrategy({
      host: 'localhost',
      port: 6379,
    });

    await strategy.connect();
  });

  afterEach(async () => {
    await strategy.disconnect();
    jest.clearAllMocks();
  });

  describe('connect', () => {
    it('should connect successfully', async () => {
      await expect(strategy.connect()).resolves.not.toThrow();
    });

    it('should create two separate Redis clients for publishing and subscribing', async () => {
      expect(createClient).toHaveBeenCalledTimes(2);
    });

    it('should connect both clients', async () => {
      expect(redisMockClient.connect).toHaveBeenCalledTimes(2);
    });

    it('should register error handlers for both clients', async () => {
      expect(redisMockClient.on).toHaveBeenCalledWith(
        'error',
        expect.any(Function),
      );
    });

    it('should throw if connection fails', async () => {
      redisMockClient.connect.mockRejectedValueOnce(
        new Error('Connection failed'),
      );

      const failingStrategy = new RedisStrategy({
        host: 'localhost',
        port: 6379,
      });

      await expect(failingStrategy.connect()).rejects.toThrow(
        'Connection failed',
      );
    });
  });

  describe('disconnect', () => {
    it('should disconnect successfully', async () => {
      await expect(strategy.disconnect()).resolves.not.toThrow();
    });

    it('should quit both clients on disconnect', async () => {
      await strategy.disconnect();

      expect(redisMockClient.quit).toHaveBeenCalledTimes(2);
    });

    it('should handle multiple disconnect calls gracefully', async () => {
      await strategy.disconnect();
      await expect(strategy.disconnect()).resolves.not.toThrow();
    });

    it('should throw if disconnection fails', async () => {
      redisMockClient.quit.mockRejectedValueOnce(
        new Error('Disconnection failed'),
      );

      await expect(strategy.disconnect()).rejects.toThrow(
        'Disconnection failed',
      );
    });
  });

  describe('publish', () => {
    it('should return a message ID when publishing', async () => {
      const messageId = await strategy.publish('test-queue', { data: 'hello' });

      expect(messageId).toBeDefined();
      expect(typeof messageId).toBe('string');
    });

    it('should store messages in Redis list', async () => {
      await strategy.publish('test_queue', { data: 'hello' });

      expect(redisMockClient.rPush).toHaveBeenCalledWith(
        'test_queue',
        expect.stringContaining('"content":{"data":"hello"}'),
      );
    });

    it('should push valid JSON string to Redis', async () => {
      const content = { data: 'hello' };
      await strategy.publish('test_queue', content);

      expect(redisMockClient.rPush).toHaveBeenCalledWith(
        'test_queue',
        expect.stringContaining('"content":{"data":"hello"}'),
      );
    });

    it('should generate unique message IDs', async () => {
      const id1 = await strategy.publish('test_queue', { data: 'hello' });
      const id2 = await strategy.publish('test_queue', { data: 'world' });

      expect(id1).not.toEqual(id2);
    });

    it('should throw if not connected', async () => {
      await strategy.disconnect();

      await expect(
        strategy.publish('test_queue', { data: 'hello' }),
      ).rejects.toThrow('Not connected to Redis');
    });
  });

  describe('subscribe', () => {
    it('should subscribe without errors', async () => {
      await expect(
        strategy.subscribe('test_queue', jest.fn()),
      ).resolves.not.toThrow();
    });

    it('should throw if not connected', async () => {
      await strategy.disconnect();

      await expect(strategy.subscribe('test_queue', jest.fn())).rejects.toThrow(
        'Not connected to Redis',
      );
    });

    it('should call the callback when message arrives', async () => {
      const callback = jest.fn().mockResolvedValue(undefined);
      const mockMessage: Message = {
        id: '123',
        content: { data: 'hello' },
        timestamp: new Date(),
      };

      redisMockClient.blPop
        .mockResolvedValueOnce({
          key: 'test_queue',
          element: JSON.stringify(mockMessage),
        })
        .mockImplementation(() => {
          // simulate blPop blocking — resolves only when disconnect is called
          return new Promise((resolve) =>
            setTimeout(() => resolve(null), 3000),
          );
        });

      await strategy.subscribe('test_queue', callback);

      // wait for background loop to process
      await new Promise<void>((resolve) => setTimeout(resolve, 100));

      expect(callback).toHaveBeenCalledWith(
        expect.objectContaining({
          id: '123',
          content: { data: 'hello' },
          timestamp: expect.any(String),
        }),
      );
    });

    it('should handle invalid JSON messages gracefully', async () => {
      const callback = jest.fn().mockResolvedValue(undefined);

      redisMockClient.blPop.mockResolvedValueOnce({
        key: 'test_queue',
        element: 'invalid json',
      });

      await strategy.subscribe('test_queue', callback);

      // wait for background loop to process
      await new Promise<void>((resolve) => setTimeout(resolve, 100));

      expect(callback).not.toHaveBeenCalled();
    });

    it('should stop looping when disconnect is called', async () => {
      const callback = jest.fn().mockResolvedValue(undefined);
      const mockMessage: Message = {
        id: '123',
        content: { data: 'hello' },
        timestamp: new Date(),
      };

      redisMockClient.blPop
        .mockResolvedValueOnce({
          key: 'test_queue',
          element: JSON.stringify(mockMessage),
        })
        .mockImplementation(() => {
          // simulate blPop blocking — resolves only when disconnect is called
          return new Promise((resolve) =>
            setTimeout(() => resolve(null), 3000),
          );
        });

      await strategy.subscribe('test_queue', callback);

      // wait for background loop to process
      await new Promise<void>((resolve) => setTimeout(resolve, 100));

      await strategy.disconnect();

      expect(callback).toHaveBeenCalledTimes(1);
    });
  });
});
