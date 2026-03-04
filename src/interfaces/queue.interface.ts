/**
 * Message envelope that wraps the actual content with metadata
 */
export interface Message {
  id: string;
  content: unknown;
  timestamp: Date;
}

/**
 * Strategy interface that all queue implementations must follow
 */
export interface IQueueStrategy {
  /**
   * Establish connection to the message queue
   */
  connect(): Promise<void>;

  /**
   * Close connection to the message queue
   */
  disconnect(): Promise<void>;

  /**
   * Publish a message to a queue
   * @param queue - Name of the queue
   * @param content - Business data to send
   * @returns Promise resolving to message ID
   */
  publish(queue: string, content: unknown): Promise<string>;

  /**
   * Subscribe to a queue to receive messages
   * @param queue - Name of the queue
   * @param callback - Function to call when message arrives
   */
  subscribe(
    queue: string,
    callback: (msg: Message) => Promise<void>,
  ): Promise<void>;
}
