import type { HubName } from './contracts.js';

export interface EventsOptions {
  /** The hub this service publishes to. Its own name. */
  publishTo?: HubName;
  /** The consumer group this service reads with, on every hub it subscribes to. */
  consumerGroup: string;
  /** The hubs this service reads. */
  subscribeTo: HubName[];
  eventHubsConnectionString?: string;
  storageConnectionString?: string;
  /** Blob container for checkpoints and partition ownership. */
  checkpointContainer?: string;
}

export const EVENTS_OPTIONS = Symbol('EVENTS_OPTIONS');

/** Records which events a service has handled, so a redelivered event is handled once. */
export interface Inbox {
  /** True when this call claimed the event; false when it was handled before. */
  claim(eventId: string, type: string): Promise<boolean>;
  /** Gives the claim back after the handler failed, so a later delivery can try again. */
  release(eventId: string): Promise<void>;
}

export const INBOX = Symbol('INBOX');

/** The emulator's fixed connection string, from the host. */
export const EMULATOR_CONNECTION_STRING =
  'Endpoint=sb://localhost;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=SAS_KEY_VALUE;UseDevelopmentEmulator=true;';
