import { type DynamicModule, Global, Module, type Provider } from '@nestjs/common';

import { EventBus } from './event-bus.js';
import { EVENTS_OPTIONS, type EventsOptions, INBOX, type Inbox } from './options.js';

@Global()
@Module({})
// biome-ignore lint/complexity/noStaticOnlyClass: Nest dynamic modules are classes with static factories.
export class EventsModule {
  /**
   * `inbox` is a provider class that implements `Inbox` with the service's own database. The
   * connection strings default to the local emulator and Azurite; the environment overrides them.
   */
  static forRoot(
    options: EventsOptions & { inbox?: new (...args: never[]) => Inbox },
  ): DynamicModule {
    const { inbox, ...rest } = options;
    const resolved: EventsOptions = {
      ...rest,
      eventHubsConnectionString:
        rest.eventHubsConnectionString ?? process.env.EVENTHUBS_CONNECTION_STRING,
      storageConnectionString:
        rest.storageConnectionString ?? process.env.STORAGE_CONNECTION_STRING,
      checkpointContainer: rest.checkpointContainer ?? process.env.CHECKPOINT_CONTAINER,
    };
    const providers: Provider[] = [{ provide: EVENTS_OPTIONS, useValue: resolved }, EventBus];
    if (inbox) providers.push({ provide: INBOX, useClass: inbox });
    return { module: EventsModule, providers, exports: [EventBus] };
  }
}
