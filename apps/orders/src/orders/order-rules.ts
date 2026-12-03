/**
 * The admin's rules for an order, as plain functions so the resolver, the service and the tests
 * agree on them. The states mirror the Prisma enums.
 */
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PAYMENT_RESERVED'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'PAYMENT_FAILED'
  | 'DELIVERY_FAILED'
  | 'CANCELLED'
  | 'REFUNDED';

export type LineStatus = 'ACTIVE' | 'OUT_OF_STOCK' | 'REFUND_PENDING' | 'REFUNDED';

export type OrderAction = 'ACCEPT' | 'CANCEL' | 'REFUND';
export type LineAction = 'MARK_OUT_OF_STOCK' | 'REFUND';

export interface LineLike {
  id: string;
  status: LineStatus;
  unitPriceCents: number;
  quantity: number;
}

/** Statuses where the parcel is on its way or arrived. Refunds also need the money captured. */
const SHIPPED_STATUSES: OrderStatus[] = ['SHIPPED', 'DELIVERED'];

/** Statuses the admin can accept from: new, or after the payment or the delivery failed. */
const ACCEPTABLE_STATUSES: OrderStatus[] = ['PLACED', 'PAYMENT_FAILED', 'DELIVERY_FAILED'];

/** Before the parcel is booked an order can still be cancelled; reserved money is released. */
const CANCELLABLE_STATUSES: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PAYMENT_RESERVED',
  'PAYMENT_FAILED',
  'DELIVERY_FAILED',
];

export function lineTotal(line: LineLike): number {
  return line.unitPriceCents * line.quantity;
}

/** What the customer pays: the lines that are still active. */
export function activeTotal(lines: LineLike[]): number {
  return lines
    .filter((line) => line.status === 'ACTIVE')
    .reduce((sum, line) => sum + lineTotal(line), 0);
}

/** `captured`: payments has taken the reserved money, so there is something to refund. */
export function orderActions(
  status: OrderStatus,
  lines: LineLike[],
  captured: boolean,
): OrderAction[] {
  const actions: OrderAction[] = [];
  const hasActive = lines.some((line) => line.status === 'ACTIVE');
  if (ACCEPTABLE_STATUSES.includes(status) && hasActive) actions.push('ACCEPT');
  if (CANCELLABLE_STATUSES.includes(status)) actions.push('CANCEL');
  if (SHIPPED_STATUSES.includes(status) && captured && hasActive) actions.push('REFUND');
  return actions;
}

export function lineActions(status: OrderStatus, line: LineLike, captured: boolean): LineAction[] {
  if (line.status !== 'ACTIVE') return [];
  const actions: LineAction[] = [];
  // While no money is reserved, a line can go out of stock and the order is accepted without it.
  if (ACCEPTABLE_STATUSES.includes(status)) actions.push('MARK_OUT_OF_STOCK');
  if (SHIPPED_STATUSES.includes(status) && captured) actions.push('REFUND');
  return actions;
}

/**
 * The order's status once a refund has completed: REFUNDED when no line is left to deliver and
 * something was refunded, else as it was. A cancelled order stays cancelled.
 */
export function statusAfterRefund(status: OrderStatus, lines: LineLike[]): OrderStatus {
  if (status === 'CANCELLED') return status;
  const open = lines.some((line) => line.status === 'ACTIVE' || line.status === 'REFUND_PENDING');
  const refunded = lines.some((line) => line.status === 'REFUNDED');
  return !open && refunded ? 'REFUNDED' : status;
}

export function formatOrderNumber(number: number): string {
  return `WS-${1000 + number}`;
}

/** 14900 -> "149,00 kr", as the shop shows prices. */
export function formatSek(cents: number): string {
  return `${(cents / 100).toFixed(2).replace('.', ',')} kr`;
}
