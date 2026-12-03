import { randomUUID } from 'node:crypto';
import {
  EventHubConsumerClient,
  EventHubProducerClient,
  earliestEventPosition,
  type PartitionContext,
  type ReceivedEventData,
  type Subscription,
} from '@azure/event-hubs';
import { BlobCheckpointStore } from '@azure/eventhubs-checkpointstore-blob';
import { ContainerClient } from '@azure/storage-blob';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
  Optional,
} from '@nestjs/common';

import {
  EVENTS,
  type EventData,
  type EventEnvelope,
  type EventType,
  type HubName,
  parseEnvelope,
} from './contracts.js';
import {
  EMULATOR_CONNECTION_STRING,
  EVENTS_OPTIONS,
  type EventsOptions,
  INBOX,
  type Inbox,
} from './options.js';

type Handler<T extends EventType> = (event: EventEnvelope<T>) => Promise<void>;

/** How often a failing handler runs before the event is logged as dropped. */
const ATTEMPTS = 3;

/**
 * Publishes this service's events to its hub and hands events from the hubs it subscribes to the
 * handlers registered with `on`. Consumers start once every module has registered its handlers.
 * Partitions are shared between instances through the blob checkpoint store, so two replicas of a
 * service each get every event once between them.
 */
@Injectable()
export class EventBus implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('EventBus');
  private readonly handlers = new Map<EventType, Handler<EventType>[]>();
  private producer?: EventHubProducerClient;
  private readonly consumers: { client: EventHubConsumerClient; subscription: Subscription }[] = [];

  constructor(
    @Inject(EVENTS_OPTIONS) private readonly options: EventsOptions,
    @Optional() @Inject(INBOX) private readonly inbox?: Inbox,
  ) {}

  private get connectionString(): string {
    return this.options.eventHubsConnectionString ?? EMULATOR_CONNECTION_STRING;
  }

  on<T extends EventType>(type: T, handler: Handler<T>): void {
    const hub = EVENTS[type].hub;
    if (!this.options.subscribeTo.includes(hub)) {
      throw new Error(`${type} comes on the ${hub} hub, which this service does not subscribe to`);
    }
    const list = this.handlers.get(type) ?? [];
    list.push(handler as Handler<EventType>);
    this.handlers.set(type, list);
  }

  async publish<T extends EventType>(
    type: T,
    data: EventData<T>,
    correlationId: string,
  ): Promise<EventEnvelope<T>> {
    const hub = EVENTS[type].hub;
    if (hub !== this.options.publishTo) {
      throw new Error(
        `${type} goes to the ${hub} hub; this service publishes to ${this.options.publishTo ?? 'none'}`,
      );
    }
    const envelope: EventEnvelope<T> = {
      id: randomUUID(),
      type,
      source: hub,
      correlationId,
      occurredAt: new Date().toISOString(),
      data: EVENTS[type].schema.parse(data) as EventData<T>,
    };
    this.producer ??= new EventHubProducerClient(this.connectionString, hub);
    // The partition key keeps every event about one order in one partition, in order.
    await this.producer.sendBatch(
      [{ body: envelope, correlationId, messageId: envelope.id, properties: { type } }],
      { partitionKey: correlationId },
    );
    this.logger.log(
      `Published ${type} to ${hub} correlationId=${correlationId} eventId=${envelope.id}`,
    );
    return envelope;
  }

  async onApplicationBootstrap(): Promise<void> {
    if (this.options.subscribeTo.length === 0) return;
    const container = new ContainerClient(
      this.options.storageConnectionString ?? 'UseDevelopmentStorage=true',
      this.options.checkpointContainer ?? 'checkpoints',
    );
    await this.createContainer(container);
    const store = new BlobCheckpointStore(container);

    for (const hub of this.options.subscribeTo) {
      const client = new EventHubConsumerClient(
        this.options.consumerGroup,
        this.connectionString,
        hub,
        store,
      );
      const subscription = client.subscribe(
        {
          processEvents: (events, context) => this.processEvents(hub, events, context),
          processError: async (error, context) => {
            this.logger.warn(
              `Consumer error on ${hub}/${context.partitionId || '-'}: ${error.message}`,
            );
          },
        },
        { startPosition: earliestEventPosition, maxBatchSize: 20, maxWaitTimeInSeconds: 1 },
      );
      this.consumers.push({ client, subscription });
      this.logger.log(`Subscribed to ${hub} as consumer group ${this.options.consumerGroup}`);
    }
  }

  async onApplicationShutdown(): Promise<void> {
    for (const { client, subscription } of this.consumers) {
      await subscription.close();
      await client.close();
    }
    await this.producer?.close();
  }

  /** Azurite may still be starting when the service starts; try for a while. */
  private async createContainer(container: ContainerClient): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        await container.createIfNotExists();
        return;
      } catch (error) {
        if (attempt >= 30) throw error;
        this.logger.warn(`Checkpoint store not ready (${(error as Error).message}), retrying`);
        await sleep(2000);
      }
    }
  }

  private async processEvents(
    hub: HubName,
    events: ReceivedEventData[],
    context: PartitionContext,
  ): Promise<void> {
    if (events.length === 0) return;
    for (const received of events) {
      const event = parseEnvelope(received.body);
      if (!event) continue;
      const handlers = this.handlers.get(event.type);
      if (!handlers?.length) continue;
      await this.handle(hub, event, handlers);
    }
    await context.updateCheckpoint(events[events.length - 1]);
  }

  private async handle(
    hub: HubName,
    event: EventEnvelope,
    handlers: Handler<EventType>[],
  ): Promise<void> {
    const label = `${event.type} from ${hub} correlationId=${event.correlationId} eventId=${event.id}`;
    if (this.inbox && !(await this.inbox.claim(event.id, event.type))) {
      this.logger.debug?.(`Skipped ${label}: handled before`);
      return;
    }
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      try {
        this.logger.log(`Received ${label}`);
        for (const handler of handlers) await handler(event);
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (attempt === ATTEMPTS) {
          await this.inbox?.release(event.id);
          this.logger.error(`Dropped ${label} after ${ATTEMPTS} attempts: ${message}`);
          return;
        }
        this.logger.warn(`Handler failed for ${label} (attempt ${attempt}): ${message}`);
        await sleep(500 * attempt);
      }
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
