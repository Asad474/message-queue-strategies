import { Message } from '../interfaces/queue.interface';

export class MessageUtils {
  static generateMessageId(): string {
    return `${Date.now()}-${Math.random()}`;
  }

  static createMessage(content: unknown): Message {
    return {
      id: this.generateMessageId(),
      content,
      timestamp: new Date(),
    };
  }
}
