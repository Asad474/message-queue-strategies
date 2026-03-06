import { Message } from '../../src/interfaces/queue.interface';
import { RedisStrategy } from '../../src/strategies/redis.strategy';

// these tests require a running Redis instance. You can use Docker to run Redis locally for testing purposes.

jest.setTimeout(30000); // increase timeout for integration tests

describe('RedisStrategy Integration Tests', () => {
  let strategy: RedisStrategy;

  beforeEach(async () => {
    strategy = new RedisStrategy({
      host: 'localhost',
      port: 6379,
    });
    await strategy.connect();
  });

  afterEach(async () => {
    await strategy.disconnect();
  });

  describe('connect', () => {
    it('should connect successfully', async () => {
      await expect(strategy.connect()).resolves.not.toThrow();
    });

    it('should throw an error if connection fails', async () => {
      const badStrategy = new RedisStrategy({
        host: 'invalid-host',
        port: 6379,
      });

      await expect(badStrategy.connect()).rejects.toThrow();
    });
  });

  describe('disconnect', () => {
    it('should disconnect successfully', async () => {
      await expect(strategy.disconnect()).resolves.not.toThrow();
    });

    it('should handle multiple disconnect calls gracefully', async () => {
      await strategy.disconnect();
      await expect(strategy.disconnect()).resolves.not.toThrow();
    });
  });

  describe('publish and subscribe', () => {
    it('should publish a message and receive it via subscription', async () => {
      const testQueue = 'test_queue';
      const testMessage = { data: 'hello world' };

      const receivedMessages: any[] = [];

      await strategy.subscribe(testQueue, async (msg) => {
        receivedMessages.push(msg);
      });

      await strategy.publish(testQueue, testMessage);

      // wait a bit for the message to be processed
      await new Promise((resolve) => setTimeout(resolve, 1000));

      expect(receivedMessages.length).toBe(1);
      expect(receivedMessages[0].content).toEqual(testMessage);
    });

    it('should receive messages in order', async () => {
      const testQueue = 'test_queue';

      const receivedMessages: Message[] = [];

      await strategy.subscribe(testQueue, async (msg) => {
        receivedMessages.push(msg);
      });

      await strategy.publish(testQueue, { order: 1 });
      await strategy.publish(testQueue, { order: 2 });
      await strategy.publish(testQueue, { order: 3 });

      // wait a bit for the messages to be processed
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      expect(receivedMessages).toHaveLength(3);
      expect(receivedMessages[0].content).toEqual({ order: 1 });
      expect(receivedMessages[1].content).toEqual({ order: 2 });
      expect(receivedMessages[2].content).toEqual({ order: 3 });
    });

    it('should include id, content, and timestamp in received messages', async () => {
      const testQueue = 'test_queue';
      const testMessage = { data: 'metadata test' };

      let receivedMessage: Message | null = null;

      await strategy.subscribe(testQueue, async (msg) => {
        receivedMessage = msg;
      });

      await strategy.publish(testQueue, testMessage);

      // wait a bit for the message to be processed
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      expect(receivedMessage).toBeDefined();
      expect((receivedMessage as unknown as Message).content).toEqual(
        testMessage,
      );
      expect((receivedMessage as unknown as Message).id).toBeDefined();
      expect((receivedMessage as unknown as Message).timestamp).toBeDefined();
    });

    it('should generate unique message IDs', async () => {
      const testQueue = 'test_queue';

      const receivedMessages: Message[] = [];

      await strategy.subscribe(testQueue, async (msg) => {
        receivedMessages.push(msg);
      });

      await strategy.publish(testQueue, { data: 'first' });
      await strategy.publish(testQueue, { data: 'second' });

      // wait a bit for the messages to be processed
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      expect(receivedMessages).toHaveLength(2);
      expect(receivedMessages[0].id).not.toEqual(receivedMessages[1].id);
    });

    it('should not deliver to subscribers of other queues', async () => {
      const testQueue = 'test_queue';
      const otherQueue = 'other_queue';

      const receivedMessages: Message[] = [];

      await strategy.subscribe(testQueue, async (msg) => {
        receivedMessages.push(msg);
      });

      await strategy.publish(otherQueue, { data: 'should not be received' });

      // wait a bit for the message to be processed
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      expect(receivedMessages).toHaveLength(0);
    });

    it('should deliver message to only one subscriber of the same queue', async () => {
      const testQueue = 'test_queue';

      const subscriber1Messages: Message[] = [];
      const subscriber2Messages: Message[] = [];

      await strategy.subscribe(testQueue, async (msg) => {
        subscriber1Messages.push(msg);
      });

      await strategy.subscribe(testQueue, async (msg) => {
        subscriber2Messages.push(msg);
      });

      await strategy.publish(testQueue, { data: 'hello' });

      // wait a bit for the message to be processed
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      // In Redis, messages are delivered to only one subscriber of the same queue
      const totalReceived =
        subscriber1Messages.length + subscriber2Messages.length;
      expect(totalReceived).toBe(1);
    });

    it('should handle callback errors gracefully', async () => {
      const testQueue = 'test_queue';

      await strategy.subscribe(testQueue, async () => {
        throw new Error('Subscriber error');
      });

      await expect(
        strategy.publish(testQueue, { data: 'hello' }),
      ).resolves.not.toThrow();
    });

    it('should throw if publish is called when not connected', async () => {
      await strategy.disconnect();
      await expect(
        strategy.publish('test_queue', { data: 'hello' }),
      ).rejects.toThrow('Not connected to Redis');
    });

    it('should throw if subscribe is called when not connected', async () => {
      await strategy.disconnect();
      await expect(
        strategy.subscribe('test_queue', async (msg) => {}),
      ).rejects.toThrow('Not connected to Redis');
    });
  });
});
