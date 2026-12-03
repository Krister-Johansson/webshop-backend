import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_SUBGRAPHS, parseSubgraphs } from './subgraphs.ts';

test('the defaults name the five services', () => {
  assert.deepEqual(
    parseSubgraphs(DEFAULT_SUBGRAPHS).map((s) => s.name),
    ['items', 'orders', 'customers', 'payments', 'deliveries'],
  );
});

test('parseSubgraphs reads name=url pairs and refuses anything else', () => {
  assert.deepEqual(parseSubgraphs(' a=http://a:1/graphql , b=http://b/graphql '), [
    { name: 'a', url: 'http://a:1/graphql' },
    { name: 'b', url: 'http://b/graphql' },
  ]);
  assert.throws(() => parseSubgraphs('nonsense'));
});
