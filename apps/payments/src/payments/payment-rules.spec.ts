import { authorize, canCapture, canRelease, refundable } from './payment-rules.js';

describe('authorize', () => {
  it('reserves an amount up to the limit', () => {
    expect(authorize(100_000, 100_000)).toEqual({ status: 'AUTHORIZED' });
  });

  it('declines above the limit and says why', () => {
    expect(authorize(100_001, 100_000)).toEqual({
      status: 'FAILED',
      reason: 'Declined: above the card limit of 1000,00 kr',
    });
  });

  it('declines an empty amount', () => {
    expect(authorize(0, 100_000).status).toBe('FAILED');
  });
});

describe('capture and release', () => {
  it('only touch reserved money', () => {
    expect(canCapture('AUTHORIZED')).toBe(true);
    expect(canRelease('AUTHORIZED')).toBe(true);
    for (const status of ['PENDING', 'COMPLETED', 'FAILED', 'RELEASED'] as const) {
      expect(canCapture(status)).toBe(false);
      expect(canRelease(status)).toBe(false);
    }
  });
});

describe('refundable', () => {
  it('never goes below zero', () => {
    expect(refundable(1000, 400)).toBe(600);
    expect(refundable(1000, 1400)).toBe(0);
  });
});
