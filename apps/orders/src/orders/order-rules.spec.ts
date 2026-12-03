import {
  activeTotal,
  formatOrderNumber,
  formatSek,
  type LineLike,
  lineActions,
  orderActions,
  statusAfterRefund,
} from './order-rules.js';

const line = (
  id: string,
  status: LineLike['status'],
  unitPriceCents = 1000,
  quantity = 1,
): LineLike => ({ id, status, unitPriceCents, quantity });

const active = [line('a', 'ACTIVE')];

describe('order rules', () => {
  it('charges only active lines', () => {
    expect(activeTotal([line('a', 'ACTIVE', 1000, 2), line('b', 'OUT_OF_STOCK', 500)])).toBe(2000);
  });

  it('lets the admin accept or cancel a placed order', () => {
    expect(orderActions('PLACED', active, false)).toEqual(['ACCEPT', 'CANCEL']);
  });

  it('does not accept an order whose every line is out of stock', () => {
    expect(orderActions('PLACED', [line('a', 'OUT_OF_STOCK')], false)).toEqual(['CANCEL']);
  });

  it('accepts again after a failed payment or a failed delivery', () => {
    expect(orderActions('PAYMENT_FAILED', active, false)).toEqual(['ACCEPT', 'CANCEL']);
    expect(orderActions('DELIVERY_FAILED', active, false)).toEqual(['ACCEPT', 'CANCEL']);
  });

  it('cancels while the money is only reserved', () => {
    expect(orderActions('ACCEPTED', active, false)).toEqual(['CANCEL']);
    expect(orderActions('PAYMENT_RESERVED', active, false)).toEqual(['CANCEL']);
  });

  it('refunds a shipped order once the money is captured, and never cancels it', () => {
    expect(orderActions('SHIPPED', active, false)).toEqual([]);
    expect(orderActions('SHIPPED', active, true)).toEqual(['REFUND']);
    expect(orderActions('DELIVERED', active, true)).toEqual(['REFUND']);
    expect(orderActions('CANCELLED', active, true)).toEqual([]);
  });

  it('marks lines out of stock only while no money is reserved', () => {
    expect(lineActions('PLACED', line('a', 'ACTIVE'), false)).toEqual(['MARK_OUT_OF_STOCK']);
    expect(lineActions('DELIVERY_FAILED', line('a', 'ACTIVE'), false)).toEqual([
      'MARK_OUT_OF_STOCK',
    ]);
    expect(lineActions('PAYMENT_RESERVED', line('a', 'ACTIVE'), false)).toEqual([]);
  });

  it('refunds captured lines', () => {
    expect(lineActions('SHIPPED', line('a', 'ACTIVE'), true)).toEqual(['REFUND']);
    expect(lineActions('SHIPPED', line('a', 'REFUNDED'), true)).toEqual([]);
  });

  it('becomes refunded when nothing is left to deliver', () => {
    expect(statusAfterRefund('SHIPPED', [line('a', 'REFUNDED'), line('b', 'OUT_OF_STOCK')])).toBe(
      'REFUNDED',
    );
    expect(statusAfterRefund('SHIPPED', [line('a', 'REFUNDED'), line('b', 'ACTIVE')])).toBe(
      'SHIPPED',
    );
    expect(statusAfterRefund('CANCELLED', [line('a', 'REFUNDED')])).toBe('CANCELLED');
  });

  it('formats numbers and money', () => {
    expect(formatOrderNumber(1)).toBe('WS-1001');
    expect(formatSek(14900)).toBe('149,00 kr');
  });
});
