import amqp, { Channel, ChannelModel } from 'amqplib';
import { Message } from '../interfaces/queue.interface';
import { RabbitMQConfig } from '../interfaces/rabbitmq.config.interface';
import logger from '../logger';
import { BaseQueueStrategy } from './base.strategy';

export class RabbitMQStrategy extends BaseQueueStrategy {
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;
  private readonly config: RabbitMQConfig;
  private readonly exchange: string = 'my_exchange';

  constructor(config: RabbitMQConfig) {
    super();
    this.config = {
      host: config.host,
      port: config.port,
      username: config.username || 'guest',
      password: config.password || 'guest',
    };
  }

  async connect(): Promise<void> {
    try {
      const { host, port, username, password } = this.config;
      const connectionString = `amqp://${username}:${password}@${host}:${port}`;
      this.connection = await amqp.connect(connectionString);

      // Handle connection-level errors
      this.connection.on('error', (error) => {
        logger.error(`RabbitMQStrategy: Connection error - ${error}`);
      });
      this.connection.on('close', () => {
        logger.warn('RabbitMQStrategy: Connection closed');
      });

      this.channel = await this.connection.createChannel();

      // Process one message at a time to avoid overwhelming the consumer
      await this.channel.prefetch(1);

      // Assert exchange once at connection time
      await this.channel.assertExchange(this.exchange, 'direct', {
        durable: true,
      });

      logger.info(
        `RabbitMQStrategy: Connected to RabbitMQ with host ${host} and port ${port}`,
      );
    } catch (error) {
      logger.error(`RabbitMQStrategy: Connection error - ${error}`);
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    try {
      if (this.channel) {
        await this.channel.close();
        this.channel = null;
      }
      if (this.connection) {
        await this.connection.close();
        this.connection = null;
      }
      logger.info('RabbitMQStrategy: Disconnected from RabbitMQ');
    } catch (error) {
      logger.error(`RabbitMQStrategy: Disconnection error - ${error}`);
      throw error;
    }
  }

  async publish(queue: string, content: unknown): Promise<string> {
    if (!this.channel) {
      throw new Error('RabbitMQStrategy: Not connected to RabbitMQ');
    }

    const message: Message = {
      id: `${Date.now()}-${Math.random()}`,
      content,
      timestamp: new Date(),
    };

    const messageBuffer = Buffer.from(JSON.stringify(message));

    this.channel.publish(this.exchange, queue, messageBuffer, {
      persistent: true,
    });

    logger.info(
      `RabbitMQStrategy: Published message to queue "${queue}" with ID ${message.id}`,
    );

    return message.id;
  }

  async subscribe(
    queue: string,
    callback: (msg: Message) => Promise<void>,
  ): Promise<void> {
    if (!this.channel) {
      throw new Error('RabbitMQStrategy: Not connected to RabbitMQ');
    }

    const channel = this.channel;
    const routingKey = queue;

    await channel.assertQueue(queue, { durable: true });

    // Bind the queue to the exchange so messages published with this routing key are delivered here
    await channel.bindQueue(queue, this.exchange, routingKey);

    logger.info(`RabbitMQStrategy: Subscribing to queue "${queue}"`);

    await channel.consume(
      queue,
      async (msg) => {
        if (msg) {
          const content = msg.content.toString();
          logger.info(
            `RabbitMQStrategy: Received message from queue "${queue}" - ${content}`,
          );
          try {
            await callback(JSON.parse(content));
            channel.ack(msg);
          } catch (error) {
            logger.error(
              `RabbitMQStrategy: Error processing message from queue "${queue}" - ${error}`,
            );

            // Reject the message without requeuing — discards it to avoid infinite retry loops
            // If a dead-letter exchange is configured, the message will be routed there instead
            channel.nack(msg, false, false);
          }
        }
      },
      { noAck: false },
    );
  }
}
