import { Message } from '../../src/interfaces/queue.interface';
import { RabbitMQStrategy } from '../../src/strategies/rabbitmq.strategy';

// these tests require a running RabbitMQ instance on localhost:5672 with default credentials (guest/guest)

describe('RabbitMQStrategy Integration Tests', () => {
  let strategy: RabbitMQStrategy;

  beforeEach(async () => {
    strategy = new RabbitMQStrategy({
      host: 'localhost',
      port: 5672,
      username: 'guest',
      password: 'guest',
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

    it('should throw error if rabbitmq is unreachable', async () => {
      const badStrategy = new RabbitMQStrategy({
        host: 'invalid_host',
        port: 5672,
        username: 'guest',
        password: 'guest',
      });
      await expect(badStrategy.connect()).rejects.toThrow();
    });
  });

  describe('disconnect', () => {
    it('should disconnect successfully', async () => {
      await expect(strategy.disconnect()).resolves.not.toThrow();
    });

    it('should handle disconnect when not connected', async () => {
      const newStrategy = new RabbitMQStrategy({
        host: 'localhost',
        port: 5672,
        username: 'guest',
        password: 'guest',
      });
      await expect(newStrategy.disconnect()).resolves.not.toThrow();
    });

    it('should handle multiple disconnect calls gracefully', async () => {
      await strategy.disconnect();
      await expect(strategy.disconnect()).resolves.not.toThrow();
    });
  });

  describe('publish and subscribe', () => {
    it('should throw error when publishing without connection', async () => {
      const newStrategy = new RabbitMQStrategy({
        host: 'localhost',
        port: 5672,
        username: 'guest',
        password: 'guest',
      });
      await expect(
        newStrategy.publish('test_queue', { data: 'test' }),
      ).rejects.toThrow('RabbitMQStrategy: Not connected to RabbitMQ');
    });

    it('should throw error when subscribing without connection', async () => {
      const newStrategy = new RabbitMQStrategy({
        host: 'localhost',
        port: 5672,
        username: 'guest',
        password: 'guest',
      });
      await expect(
        newStrategy.subscribe('test_queue', async () => {}),
      ).rejects.toThrow('RabbitMQStrategy: Not connected to RabbitMQ');
    });

    it('should publish and receive a message successfully', async () => {
      const receivedMessage: Message[] = [];

      await strategy.subscribe('test_queue', async (msg) => {
        receivedMessage.push(msg);
      });

      await strategy.publish('test_queue', { data: 'hello world' });

      // Wait a moment for the message to be processed
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      expect(receivedMessage).toHaveLength(1);
      expect(receivedMessage[0].content).toEqual({ data: 'hello world' });
    });

    it('should receive messages in order', async () => {
      const receivedMessages: Message[] = [];

      await strategy.subscribe('test_queue', async (msg) => {
        receivedMessages.push(msg);
      });

      await strategy.publish('test_queue', { data: 'first' });
      await strategy.publish('test_queue', { data: 'second' });
      await strategy.publish('test_queue', { data: 'third' });

      // Wait a moment for the messages to be processed
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      expect(receivedMessages).toHaveLength(3);
      expect(receivedMessages[0].content).toEqual({ data: 'first' });
      expect(receivedMessages[1].content).toEqual({ data: 'second' });
      expect(receivedMessages[2].content).toEqual({ data: 'third' });
    });

    it('should include message metadata', async () => {
      const receivedMessage: Message[] = [];

      await strategy.subscribe('test_queue', async (msg) => {
        receivedMessage.push(msg);
      });

      await strategy.publish('test_queue', { data: 'metadata test' });

      // Wait a moment for the message to be processed
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      expect(receivedMessage).toHaveLength(1);
      expect(receivedMessage[0].content).toEqual({ data: 'metadata test' });
      expect(receivedMessage[0].id).toBeDefined();
      expect(receivedMessage[0].timestamp).toBeDefined();
    });

    it('should generate unique message IDs', async () => {
      const receivedMessages: Message[] = [];

      await strategy.subscribe('test_queue', async (msg) => {
        receivedMessages.push(msg);
      });

      await strategy.publish('test_queue', { data: 'message 1' });
      await strategy.publish('test_queue', { data: 'message 2' });

      // Wait a moment for the messages to be processed
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      expect(receivedMessages).toHaveLength(2);
      expect(receivedMessages[0].id).not.toEqual(receivedMessages[1].id);
    });

    it('should not deliver to subscribers of other queues', async () => {
      const receivedMessages: Message[] = [];

      await strategy.subscribe('test_queue', async (msg) => {
        receivedMessages.push(msg);
      });

      await strategy.publish('other_queue', { data: 'should not be received' });

      // Wait a moment for the message to be processed
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      expect(receivedMessages).toHaveLength(0);
    });

    it('should deliver message to only one subscriber', async () => {
      const subscriber1Messages: Message[] = [];
      const subscriber2Messages: Message[] = [];

      await strategy.subscribe('test_queue', async (msg) => {
        subscriber1Messages.push(msg);
      });

      await strategy.subscribe('test_queue', async (msg) => {
        subscriber2Messages.push(msg);
      });

      await strategy.publish('test_queue', { data: 'exclusive message' });

      // Wait a moment for the message to be processed
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      const totalReceived =
        subscriber1Messages.length + subscriber2Messages.length;
      expect(totalReceived).toBe(1);
    });

    it('should nack and discard messages that fail processing', async () => {
      const receivedMessages: Message[] = [];

      await strategy.subscribe('test_queue', async (msg) => {
        receivedMessages.push(msg);
        throw new Error('Processing failed');
      });

      await strategy.publish('test_queue', { data: 'nack test' });

      // Wait a moment for the message to be processed
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      expect(receivedMessages).toHaveLength(1);
    });
  });
});
