import { v4 as uuidv4 } from 'uuid';

export abstract class DomainEvent {
  public readonly eventId: string;
  public readonly occurredOn: Date;
  public readonly schemaVersion: number;

  protected constructor(schemaVersion = 1) {
    this.eventId = uuidv4();
    this.occurredOn = new Date();
    this.schemaVersion = schemaVersion;
  }

  abstract getEventName(): string;
}
