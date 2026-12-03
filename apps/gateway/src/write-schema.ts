/**
 * Composes the running subgraphs once and writes two files to the repository root:
 * `supergraph.graphql` (for a gateway that reads a file, such as a sandbox's) and `schema.graphql`
 * (the schema clients see; the frontend copies it for its code generation).
 */
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { composeSupergraph } from './compose.ts';
import { subgraphsFromEnv } from './subgraphs.ts';

const root = resolve(import.meta.dirname, '../../..');
const { supergraphSdl, publicSdl } = await composeSupergraph(subgraphsFromEnv(), 5);
await writeFile(resolve(root, 'supergraph.graphql'), `${supergraphSdl.trimEnd()}\n`);
await writeFile(resolve(root, 'schema.graphql'), `${publicSdl.trimEnd()}\n`);
console.log(`Wrote supergraph.graphql and schema.graphql to ${root}`);
