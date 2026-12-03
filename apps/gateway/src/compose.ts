import { composeServices } from '@theguild/federation-composition';
import { parse } from 'graphql';

import type { Subgraph } from './subgraphs.ts';

export interface Composed {
  /** The supergraph with its join directives, for the gateway. */
  supergraphSdl: string;
  /** The schema clients see, for the frontends' code generation. */
  publicSdl: string;
}

/** Asks a subgraph for its SDL, trying again while it starts. */
export async function fetchSdl(subgraph: Subgraph, attempts = 60, waitMs = 2000): Promise<string> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(subgraph.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: '{ _service { sdl } }' }),
        signal: AbortSignal.timeout(5000),
      });
      const body = (await response.json()) as { data?: { _service?: { sdl?: string } } };
      const sdl = body.data?._service?.sdl;
      if (sdl) return sdl;
      lastError = new Error(`no SDL in the answer (HTTP ${response.status})`);
    } catch (error) {
      lastError = error;
    }
    if (attempt < attempts) {
      if (attempt === 1 || attempt % 10 === 0) {
        console.log(`Waiting for subgraph ${subgraph.name} at ${subgraph.url}`);
      }
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  throw new Error(
    `Subgraph ${subgraph.name} at ${subgraph.url} did not answer: ${String(lastError)}`,
  );
}

export async function composeSupergraph(
  subgraphs: Subgraph[],
  attempts?: number,
): Promise<Composed> {
  const services = await Promise.all(
    subgraphs.map(async (subgraph) => ({
      name: subgraph.name,
      url: subgraph.url,
      typeDefs: parse(await fetchSdl(subgraph, attempts)),
    })),
  );
  const result = composeServices(services);
  if (result.errors) {
    throw new Error(
      `The subgraphs do not compose:\n${result.errors.map((error) => `- ${error.message}`).join('\n')}`,
    );
  }
  return { supergraphSdl: result.supergraphSdl, publicSdl: result.publicSdl };
}
