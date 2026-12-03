/** The outcome of asking the card to reserve an amount. */
export type AuthorizationResult = { status: 'AUTHORIZED' } | { status: 'FAILED'; reason: string };

/**
 * The demo's card provider: every reservation up to the limit goes through, anything above it is
 * declined, so the demo can show a failed payment by ordering something expensive.
 */
export function authorize(amountCents: number, limitCents: number): AuthorizationResult {
  if (amountCents <= 0) return { status: 'FAILED', reason: 'Nothing to charge' };
  if (amountCents > limitCents) {
    return {
      status: 'FAILED',
      reason: `Declined: above the card limit of ${(limitCents / 100).toFixed(2).replace('.', ',')} kr`,
    };
  }
  return { status: 'AUTHORIZED' };
}

export type PaymentStatus = 'PENDING' | 'AUTHORIZED' | 'COMPLETED' | 'FAILED' | 'RELEASED';

/** Only reserved money can be captured or released. */
export function canCapture(status: PaymentStatus): boolean {
  return status === 'AUTHORIZED';
}

export function canRelease(status: PaymentStatus): boolean {
  return status === 'AUTHORIZED';
}

/** What can still be refunded on a payment. */
export function refundable(amountCents: number, refundedCents: number): number {
  return Math.max(0, amountCents - refundedCents);
}
