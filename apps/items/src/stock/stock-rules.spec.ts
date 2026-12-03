import { nextReservationStatus, stockChange } from './stock-rules.js';

describe('nextReservationStatus', () => {
  it('commits a reservation when the order is paid', () => {
    expect(nextReservationStatus('RESERVED', 'PaymentCompleted')).toBe('COMMITTED');
    expect(nextReservationStatus('RELEASED', 'PaymentCompleted')).toBeNull();
  });

  it('releases only what is not paid when the order is cancelled', () => {
    expect(nextReservationStatus('RESERVED', 'OrderCancelled')).toBe('RELEASED');
    expect(nextReservationStatus('COMMITTED', 'OrderCancelled')).toBeNull();
  });

  it('releases a paid line that went out of stock, so its refund puts nothing back', () => {
    expect(nextReservationStatus('COMMITTED', 'OrderLineOutOfStock')).toBe('RELEASED');
    expect(nextReservationStatus('RELEASED', 'RefundCompleted')).toBeNull();
  });

  it('returns a refunded paid line to the shelf', () => {
    expect(nextReservationStatus('COMMITTED', 'RefundCompleted')).toBe('RETURNED');
  });
});

describe('stockChange', () => {
  it('takes units off on commit and puts them back on return', () => {
    expect(stockChange('RESERVED', 'COMMITTED', 3)).toBe(-3);
    expect(stockChange('COMMITTED', 'RETURNED', 3)).toBe(3);
    expect(stockChange('RESERVED', 'RELEASED', 3)).toBe(0);
  });
});
