import { z } from 'zod';

/** The event hubs. Each service publishes to the hub of its own name and nowhere else. */
export const HUBS = ['items', 'orders', 'payments', 'deliveries'] as const;
export type HubName = (typeof HUBS)[number];

const id = z.string().min(1);
const cents = z.number().int().nonnegative();

export const addressSchema = z.object({
  name: z.string(),
  street: z.string(),
  postalCode: z.string(),
  city: z.string(),
  country: z.string(),
});
export type Address = z.infer<typeof addressSchema>;

/** Every event: its payload schema and the hub it goes to. */
export const EVENTS = {
  /** An item was created or changed. Orders keeps a copy of name and price. */
  ItemUpserted: {
    hub: 'items',
    schema: z.object({
      itemId: id,
      sku: z.string(),
      name: z.string(),
      priceCents: cents,
      active: z.boolean(),
    }),
  },
  /** A customer checked out. Items reserves stock; deliveries keeps the address. */
  OrderPlaced: {
    hub: 'orders',
    schema: z.object({
      orderId: id,
      orderNumber: z.string(),
      customerId: id,
      lines: z.array(z.object({ lineId: id, itemId: id, quantity: z.number().int().positive() })),
      shippingAddress: addressSchema,
    }),
  },
  /** The admin accepted the order. Payments reserves the amount on the card. */
  OrderAccepted: {
    hub: 'orders',
    schema: z.object({ orderId: id, orderNumber: z.string(), customerId: id, amountCents: cents }),
  },
  /** The admin cancelled the order. Items releases stock, payments releases reserved money, deliveries cancels a parcel. */
  OrderCancelled: {
    hub: 'orders',
    schema: z.object({ orderId: id, reason: z.string().nullable() }),
  },
  /** The admin marked a line out of stock. Items sets the item's stock to 0. */
  OrderLineOutOfStock: {
    hub: 'orders',
    schema: z.object({ orderId: id, lineId: id, itemId: id }),
  },
  /** The admin refunded lines of a paid order. Payments pays the money back. */
  RefundRequested: {
    hub: 'orders',
    schema: z.object({
      orderId: id,
      refundId: id,
      lines: z.array(z.object({ lineId: id, amountCents: cents })),
      amountCents: cents,
    }),
  },
  /** Payments reserved the amount on the customer's card. Deliveries books the parcel. */
  PaymentAuthorized: {
    hub: 'payments',
    schema: z.object({ orderId: id, paymentId: id, amountCents: cents }),
  },
  /** The card declined the reservation. */
  PaymentFailed: {
    hub: 'payments',
    schema: z.object({ orderId: id, paymentId: id, reason: z.string() }),
  },
  /** The parcel is booked, so payments took the reserved money and marked the payment completed. */
  PaymentCompleted: {
    hub: 'payments',
    schema: z.object({ orderId: id, paymentId: id, amountCents: cents }),
  },
  /** The reserved money went back to the customer: the delivery failed or the order was cancelled. */
  PaymentReleased: {
    hub: 'payments',
    schema: z.object({ orderId: id, paymentId: id, amountCents: cents, reason: z.string() }),
  },
  /** Payments paid a refund back. Items returns the refunded lines to stock. */
  RefundCompleted: {
    hub: 'payments',
    schema: z.object({
      orderId: id,
      refundId: id,
      paymentId: id,
      lineIds: z.array(id),
      amountCents: cents,
    }),
  },
  /** Deliveries booked the parcel. Orders stores the tracking number; payments captures. */
  DeliveryCreated: {
    hub: 'deliveries',
    schema: z.object({
      orderId: id,
      deliveryId: id,
      trackingNumber: z.string(),
      carrier: z.string(),
    }),
  },
  /** The parcel could not be booked. Payments releases the reserved money. */
  DeliveryFailed: {
    hub: 'deliveries',
    schema: z.object({ orderId: id, deliveryId: id, reason: z.string() }),
  },
  /** The parcel reached the customer. */
  DeliveryDelivered: {
    hub: 'deliveries',
    schema: z.object({ orderId: id, deliveryId: id }),
  },
} as const satisfies Record<string, { hub: HubName; schema: z.ZodType }>;

export type EventType = keyof typeof EVENTS;
export type EventData<T extends EventType> = z.infer<(typeof EVENTS)[T]['schema']>;

/** What goes on the wire. `correlationId` is the order (or item) the event is about. */
export interface EventEnvelope<T extends EventType = EventType> {
  id: string;
  type: T;
  source: HubName;
  correlationId: string;
  occurredAt: string;
  data: EventData<T>;
}

export function isEventType(value: unknown): value is EventType {
  return typeof value === 'string' && Object.hasOwn(EVENTS, value);
}

/**
 * Reads an event body. Returns null for anything that is not one of ours, so a stray message on a
 * hub is skipped instead of failing the batch.
 */
export function parseEnvelope(body: unknown): EventEnvelope | null {
  if (typeof body !== 'object' || body === null) return null;
  const raw = body as Record<string, unknown>;
  if (!isEventType(raw.type)) return null;
  const data = EVENTS[raw.type].schema.safeParse(raw.data);
  if (!data.success) return null;
  if (typeof raw.id !== 'string' || typeof raw.correlationId !== 'string') return null;
  return {
    id: raw.id,
    type: raw.type,
    source: EVENTS[raw.type].hub,
    correlationId: raw.correlationId,
    occurredAt: typeof raw.occurredAt === 'string' ? raw.occurredAt : new Date().toISOString(),
    data: data.data,
  } as EventEnvelope;
}
