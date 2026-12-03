import { createServer } from 'node:http';
import { createGatewayRuntime } from '@graphql-hive/gateway-runtime';

import { composeSupergraph } from './compose.ts';
import { subgraphsFromEnv } from './subgraphs.ts';

const port = Number(process.env.PORT || 4000);
const subgraphs = subgraphsFromEnv();
let lastSupergraph: string | undefined;

/**
 * The gateway composes the supergraph itself from the subgraphs' SDL, at start and then every
 * POLL_INTERVAL_MS, so a subgraph that changes its schema is picked up without a restart. A
 * composition that fails keeps the last good supergraph.
 */
const gateway = createGatewayRuntime({
  supergraph: async () => {
    try {
      const { supergraphSdl } = await composeSupergraph(subgraphs, lastSupergraph ? 1 : undefined);
      if (supergraphSdl !== lastSupergraph) {
        console.log(`Composed the supergraph from ${subgraphs.map((s) => s.name).join(', ')}`);
      }
      lastSupergraph = supergraphSdl;
      return supergraphSdl;
    } catch (error) {
      if (!lastSupergraph) throw error;
      console.warn(`Kept the last supergraph: ${(error as Error).message}`);
      return lastSupergraph;
    }
  },
  pollingInterval: Number(process.env.POLL_INTERVAL_MS || 30_000),
  graphqlEndpoint: '/graphql',
  landingPage: false,
  graphiql: { title: 'Webshop supergraph' },
});

createServer(gateway).listen(port, '0.0.0.0', () => {
  console.log(`Gateway listens on http://localhost:${port}/graphql`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await gateway.dispose();
    process.exit(0);
  });
}
