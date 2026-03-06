import amqp from 'amqplib';
import { RabbitMQStrategy } from '../../src/strategies/rabbitmq.strategy';

// mock the logger to prevent actual logging during tests
jest.mock('../../src/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

// mock the amqplib to prevent actual RabbitMQ connections during tests
jest.mock('amqplib');

describe('RabbitMQStrategy', () => {
  let strategy: RabbitMQStrategy;
  let mockConnection: jest.Mocked<any>;
  let mockChannel: jest.Mocked<any>;

  beforeEach(async () => {
    mockChannel = {
      assertExchange: jest.fn().mockResolvedValue(undefined),
      assertQueue: jest.fn().mockResolvedValue(undefined),
      bindQueue: jest.fn().mockResolvedValue(undefined),
      publish: jest.fn().mockResolvedValue(undefined),
      consume: jest.fn().mockResolvedValue(undefined),
      ack: jest.fn().mockResolvedValue(undefined),
      nack: jest.fn().mockResolvedValue(undefined),
      prefetch: jest.fn().mockResolvedValue(undefined),
      close: jest.fn().mockResolvedValue(undefined),
    };

    mockConnection = {
      createChannel: jest.fn().mockResolvedValue(mockChannel),
      on: jest.fn(),
      close: jest.fn().mockResolvedValue(undefined),
    };

    (amqp.connect as jest.Mock).mockResolvedValue(mockConnection);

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
    jest.clearAllMocks();
  });

  describe('connect', () => {
    it('should connect successfully', async () => {
      await expect(strategy.connect()).resolves.not.toThrow();
    });

    it('should create a channel on connect', async () => {
      expect(mockConnection.createChannel).toHaveBeenCalled();
    });

    it('should set prefetch to 1 on the channel', async () => {
      expect(mockChannel.prefetch).toHaveBeenCalledWith(1);
    });

    it('should assert the exchange on connect', async () => {
      expect(mockChannel.assertExchange).toHaveBeenCalledWith(
        'my_exchange',
        'direct',
        { durable: true },
      );
    });

    it('should register error and close handlers on the connection', async () => {
      expect(mockConnection.on).toHaveBeenCalledWith(
        'error',
        expect.any(Function),
      );
      expect(mockConnection.on).toHaveBeenCalledWith(
        'close',
        expect.any(Function),
      );
    });

    it('should use default username and password if not provided', async () => {
      const strategyWithDefaults = new RabbitMQStrategy({
        host: 'localhost',
        port: 5672,
      });
      await strategyWithDefaults.connect();

      expect(amqp.connect).toHaveBeenCalledWith(
        'amqp://guest:guest@localhost:5672',
      );
    });

    it('should throw an error if connection fails', async () => {
      (amqp.connect as jest.Mock).mockRejectedValue(
        new Error('Connection failed'),
      );

      const failingStrategy = new RabbitMQStrategy({
        host: 'localhost',
        port: 5672,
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

    it('should close the channel and connection on disconnect', async () => {
      await strategy.disconnect();

      expect(mockChannel.close).toHaveBeenCalled();
      expect(mockConnection.close).toHaveBeenCalled();
    });

    it('should handle disconnect when already disconnected', async () => {
      await strategy.disconnect();
      await expect(strategy.disconnect()).resolves.not.toThrow();
    });

    it('should throw an error if disconnection fails', async () => {
      mockChannel.close.mockRejectedValueOnce(
        new Error('Channel close failed'),
      );

      await expect(strategy.disconnect()).rejects.toThrow(
        'Channel close failed',
      );
    });
  });

  describe('publish', () => {
    it('should throw an error if not connected', async () => {
      await strategy.disconnect();
      await expect(
        strategy.publish('test-queue', { data: 'hello' }),
      ).rejects.toThrow('Not connected to RabbitMQ');
    });

    it('should publish a message to the exchange', async () => {
      await strategy.publish('test-queue', { data: 'hello' });

      expect(mockChannel.publish).toHaveBeenCalledWith(
        'my_exchange',
        'test-queue',
        expect.any(Buffer),
        { persistent: true },
      );
    });

    it('should publish a message as valid JSON string', async () => {
      const content = { data: 'hello' };
      await strategy.publish('test-queue', content);

      const publishedBuffer = mockChannel.publish.mock.calls[0][2];
      const publishedMessage = JSON.parse(publishedBuffer.toString());

      expect(publishedMessage).toMatchObject({
        content,
        id: expect.any(String),
        timestamp: expect.any(String),
      });
    });

    it('should return the message ID after publishing', async () => {
      const messageId = await strategy.publish('test-queue', { data: 'hello' });

      expect(messageId).toBeDefined();
      expect(typeof messageId).toBe('string');
    });
  });

  describe('subscribe', () => {
    it('should throw an error if not connected', async () => {
      await strategy.disconnect();
      await expect(
        strategy.subscribe('test-queue', async (msg) => {}),
      ).rejects.toThrow('Not connected to RabbitMQ');
    });

    it('should assert the queue and bind it to the exchange', async () => {
      const callback = jest.fn();
      await strategy.subscribe('test-queue', callback);

      expect(mockChannel.assertQueue).toHaveBeenCalledWith('test-queue', {
        durable: true,
      });
      expect(mockChannel.bindQueue).toHaveBeenCalledWith(
        'test-queue',
        'my_exchange',
        'test-queue',
      );
    });

    it('should consume messages from the queue', async () => {
      const callback = jest.fn();
      await strategy.subscribe('test-queue', callback);

      expect(mockChannel.consume).toHaveBeenCalledWith(
        'test-queue',
        expect.any(Function),
        { noAck: false },
      );
    });

    it('should acknowledge messages after successful processing', async () => {
      const callback = jest.fn().mockResolvedValue(undefined);
      await strategy.subscribe('test-queue', callback);

      const consumeCallback = mockChannel.consume.mock.calls[0][1];
      const mockMsg = {
        content: Buffer.from(JSON.stringify({ data: 'hello' })),
      };

      await consumeCallback(mockMsg);

      expect(callback).toHaveBeenCalledWith({ data: 'hello' });
      expect(mockChannel.ack).toHaveBeenCalledWith(mockMsg);
    });

    it('should nack messages if processing fails', async () => {
      const callback = jest
        .fn()
        .mockRejectedValue(new Error('Processing failed'));
      await strategy.subscribe('test-queue', callback);

      const consumeCallback = mockChannel.consume.mock.calls[0][1];
      const mockMsg = {
        content: Buffer.from(JSON.stringify({ data: 'hello' })),
      };

      await consumeCallback(mockMsg);

      expect(callback).toHaveBeenCalledWith({ data: 'hello' });
      expect(mockChannel.nack).toHaveBeenCalledWith(mockMsg, false, false);
    });

    it('should not call the callback if message content is invalid JSON', async () => {
      const callback = jest.fn();
      await strategy.subscribe('test-queue', callback);

      const consumeCallback = mockChannel.consume.mock.calls[0][1];
      const mockMsg = {
        content: Buffer.from('invalid json'),
      };

      await consumeCallback(mockMsg);

      expect(callback).not.toHaveBeenCalled();
      expect(mockChannel.nack).toHaveBeenCalledWith(mockMsg, false, false);
    });
  });
});
