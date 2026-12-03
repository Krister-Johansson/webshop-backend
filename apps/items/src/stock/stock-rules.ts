/** The reservation states, as in the Prisma schema. */
export type ReservationStatus = 'RESERVED' | 'COMMITTED' | 'RELEASED' | 'RETURNED';

/** What happens to a reservation on each event, or null when the event leaves it as it is. */
export function nextReservationStatus(
  current: ReservationStatus,
  event: 'PaymentCompleted' | 'OrderCancelled' | 'OrderLineOutOfStock' | 'RefundCompleted',
): ReservationStatus | null {
  switch (event) {
    case 'PaymentCompleted':
      return current === 'RESERVED' ? 'COMMITTED' : null;
    case 'OrderCancelled':
      return current === 'RESERVED' ? 'RELEASED' : null;
    case 'OrderLineOutOfStock':
      // A paid line that went out of stock is refunded, but there is nothing to put back.
      return current === 'RESERVED' || current === 'COMMITTED' ? 'RELEASED' : null;
    case 'RefundCompleted':
      return current === 'COMMITTED' ? 'RETURNED' : null;
  }
}

/** How a reservation's move changes the shelf: committing takes units off, returning puts them back. */
export function stockChange(
  from: ReservationStatus,
  to: ReservationStatus,
  quantity: number,
): number {
  if (from === 'RESERVED' && to === 'COMMITTED') return -quantity;
  if (from === 'COMMITTED' && to === 'RETURNED') return quantity;
  return 0;
}
