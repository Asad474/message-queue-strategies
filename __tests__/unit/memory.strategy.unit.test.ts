import { Message } from '../../src/interfaces/queue.interface';
import { MemoryStrategy } from '../../src/strategies/memory.strategy';

// mock the logger to prevent actual logging during tests
jest.mock('../../src/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

describe('MemoryStrategy', () => {
  let strategy: MemoryStrategy;

  beforeEach(async () => {
    strategy = new MemoryStrategy();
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
  });

  describe('disconnect', () => {
    it('should disconnect without errors', async () => {
      await expect(strategy.disconnect()).resolves.not.toThrow();
    });

    it('should clear queues and subscribers on disconnect', async () => {
      const receivedMessages: Message[] = [];

      await strategy.subscribe('test-queue', async (msg) => {
        receivedMessages.push(msg);
      });

      await strategy.disconnect();
      await strategy.connect();

      await strategy.publish('test-queue', { data: 'test' });

      expect(receivedMessages).toEqual([]);
    });
  });

  describe('publish', () => {
    it('should publish a message and return its ID', async () => {
      const messageId = await strategy.publish('test-queue', { data: 'hello' });

      expect(messageId).toBeDefined();
      expect(typeof messageId).toBe('string');
    });

    it('shlould deliver messages to subscribers immediately', async () => {
      const receivedMessages: Message[] = [];

      await strategy.subscribe('test-queue', async (msg) => {
        receivedMessages.push(msg);
      });

      await strategy.publish('test-queue', { data: 'hello' });

      expect(receivedMessages).toHaveLength(1);
      expect(receivedMessages[0].content).toEqual({ data: 'hello' });
    });

    it('should store messages if no subscribers exist', async () => {
      await strategy.publish('test-queue', { data: 'hello' });

      const receivedMessages: Message[] = [];

      await strategy.subscribe('test-queue', async (msg) => {
        receivedMessages.push(msg);
      });

      expect(receivedMessages).toHaveLength(1);
      expect(receivedMessages[0].content).toEqual({ data: 'hello' });
    });

    it('should deliver messages to multiple subscribers', async () => {
      const subscriber1Messages: Message[] = [];
      const subscriber2Messages: Message[] = [];

      await strategy.subscribe('test-queue', async (msg) => {
        subscriber1Messages.push(msg);
      });

      await strategy.subscribe('test-queue', async (msg) => {
        subscriber2Messages.push(msg);
      });

      await strategy.publish('test-queue', { data: 'hello' });

      expect(subscriber1Messages).toHaveLength(1);
      expect(subscriber1Messages[0].content).toEqual({ data: 'hello' });

      expect(subscriber2Messages).toHaveLength(1);
      expect(subscriber2Messages[0].content).toEqual({ data: 'hello' });
    });

    it('should not deliver messages to subscribers of other queues', async () => {
      const otherQueueMessages: Message[] = [];

      await strategy.subscribe('other-queue', async (msg) => {
        otherQueueMessages.push(msg);
      });

      await strategy.publish('test-queue', { data: 'hello' });

      expect(otherQueueMessages).toHaveLength(0);
    });

    it('should handle errors in subscriber callbacks gracefully', async () => {
      await strategy.subscribe('test-queue', async () => {
        throw new Error('Subscriber error');
      });

      await expect(
        strategy.publish('test-queue', { data: 'hello' }),
      ).resolves.not.toThrow();
    });

    it('should publish messages in order they were received', async () => {
      const receivedMessages: Message[] = [];

      await strategy.subscribe('test-queue', async (msg) => {
        receivedMessages.push(msg);
      });

      await strategy.publish('test-queue', { data: 'first' });
      await strategy.publish('test-queue', { data: 'second' });
      await strategy.publish('test-queue', { data: 'third' });

      expect(receivedMessages).toHaveLength(3);
      expect(receivedMessages[0].content).toEqual({ data: 'first' });
      expect(receivedMessages[1].content).toEqual({ data: 'second' });
      expect(receivedMessages[2].content).toEqual({ data: 'third' });
    });
  });

  describe('subscribe', () => {
    it('should process pending messages when a new subscriber registers', async () => {
      const receivedMessages: Message[] = [];

      await strategy.publish('test-queue', { data: 'hello' });
      await strategy.publish('test-queue', { data: 'world' });

      await strategy.subscribe('test-queue', async (msg) => {
        receivedMessages.push(msg);
      });

      expect(receivedMessages).toHaveLength(2);
      expect(receivedMessages[0].content).toEqual({ data: 'hello' });
      expect(receivedMessages[1].content).toEqual({ data: 'world' });
    });

    it('should clear pending messages after first subscriber registers', async () => {
      await strategy.publish('test-queue', { data: 'hello' });

      const receivedMessages1: Message[] = [];
      const receivedMessages2: Message[] = [];

      await strategy.subscribe('test-queue', async (msg) => {
        receivedMessages1.push(msg);
      });

      await strategy.subscribe('test-queue', async (msg) => {
        receivedMessages2.push(msg);
      });

      expect(receivedMessages1).toHaveLength(1);
      expect(receivedMessages2).toHaveLength(0);
    });

    it('should allow multiple subscribers to the same queue', async () => {
      const subscriber1Messages: Message[] = [];
      const subscriber2Messages: Message[] = [];

      await strategy.subscribe('test-queue', async (msg) => {
        subscriber1Messages.push(msg);
      });

      await strategy.subscribe('test-queue', async (msg) => {
        subscriber2Messages.push(msg);
      });

      await strategy.publish('test-queue', { data: 'hello' });

      expect(subscriber1Messages).toHaveLength(1);
      expect(subscriber1Messages[0].content).toEqual({ data: 'hello' });

      expect(subscriber2Messages).toHaveLength(1);
      expect(subscriber2Messages[0].content).toEqual({ data: 'hello' });
    });

    it('should handle pending message callbacks that throw errors gracefully', async () => {
      await strategy.publish('test-queue', { data: 'hello' });

      await expect(
        strategy.subscribe('test-queue', async () => {
          throw new Error('Subscriber error');
        }),
      ).resolves.not.toThrow();
    });
  });

  describe('message structure', () => {
    it('should include an ID, content, and timestamp in published messages', async () => {
      const receivedMessages: Message[] = [];

      await strategy.subscribe('test-queue', async (msg) => {
        receivedMessages.push(msg);
      });

      await strategy.publish('test-queue', { data: 'hello' });

      expect(receivedMessages).toHaveLength(1);
      const message = receivedMessages[0];
      expect(message.id).toBeDefined();
      expect(message.content).toEqual({ data: 'hello' });
      expect(message.timestamp).toBeInstanceOf(Date);
    });

    it('should generate unique IDs for each published message', async () => {
      const receivedMessages: Message[] = [];

      await strategy.subscribe('test-queue', async (msg) => {
        receivedMessages.push(msg);
      });

      await strategy.publish('test-queue', { data: 'first' });
      await strategy.publish('test-queue', { data: 'second' });

      expect(receivedMessages).toHaveLength(2);
      expect(receivedMessages[0].id).not.toEqual(receivedMessages[1].id);
    });
  });
});
