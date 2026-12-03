import assert from 'node:assert/strict';
import { test } from 'node:test';

import { EVENTS, parseEnvelope } from './contracts.ts';

const placed = {
  id: 'e1',
  type: 'OrderPlaced',
  correlationId: 'o1',
  occurredAt: '2026-12-03T10:00:00.000Z',
  data: {
    orderId: 'o1',
    orderNumber: 'WS-1001',
    customerId: 'c1',
    lines: [{ lineId: 'l1', itemId: 'i1', quantity: 2 }],
    shippingAddress: { name: 'A', street: 'B', postalCode: '1', city: 'C', country: 'SE' },
  },
};

test('parseEnvelope reads a valid event and sets its source from the contract', () => {
  const event = parseEnvelope(placed);
  assert.equal(event?.type, 'OrderPlaced');
  assert.equal(event?.source, 'orders');
});

test('parseEnvelope skips unknown types and bad payloads', () => {
  assert.equal(parseEnvelope({ ...placed, type: 'Nope' }), null);
  assert.equal(parseEnvelope({ ...placed, data: { orderId: 'o1' } }), null);
  assert.equal(parseEnvelope('text'), null);
});

test('every event goes to a known hub', () => {
  for (const [type, { hub }] of Object.entries(EVENTS)) {
    assert.ok(['items', 'orders', 'payments', 'deliveries'].includes(hub), type);
  }
});
