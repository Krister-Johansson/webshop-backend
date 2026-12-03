/** A subgraph the gateway composes: its name and where its GraphQL endpoint is. */
export interface Subgraph {
  name: string;
  url: string;
}

export const DEFAULT_SUBGRAPHS =
  'items=http://localhost:4001/graphql,orders=http://localhost:4002/graphql,customers=http://localhost:4003/graphql,payments=http://localhost:4004/graphql,deliveries=http://localhost:4005/graphql';

/** Reads `name=url,name=url`, as SUBGRAPHS holds it. */
export function parseSubgraphs(value: string): Subgraph[] {
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const at = entry.indexOf('=');
      if (at <= 0) throw new Error(`SUBGRAPHS entry "${entry}" is not name=url`);
      return { name: entry.slice(0, at).trim(), url: entry.slice(at + 1).trim() };
    });
}

export function subgraphsFromEnv(): Subgraph[] {
  return parseSubgraphs(process.env.SUBGRAPHS || DEFAULT_SUBGRAPHS);
}
