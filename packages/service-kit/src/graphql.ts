import { ApolloFederationDriver, type ApolloFederationDriverConfig } from '@nestjs/apollo';
import type { DynamicModule } from '@nestjs/common';
import { GraphQLModule } from '@nestjs/graphql';

import { env } from './env.js';

/**
 * Apollo Federation 2 subgraph, code first. The gateway reads the SDL through `_service { sdl }`.
 * `SCHEMA_FILE` writes the subgraph's schema to a file as well, which is handy when reading it.
 */
export function subgraphModule(): DynamicModule {
  const schemaFile = env('SCHEMA_FILE', '');
  return GraphQLModule.forRoot<ApolloFederationDriverConfig>({
    driver: ApolloFederationDriver,
    introspection: true,
    graphiql: true,
    playground: false,
    includeStacktraceInErrorResponses: env('STAGE', 'localhost') === 'localhost',
    sortSchema: true,
    autoSchemaFile: {
      path: schemaFile || undefined,
      federation: {
        version: 2,
        importUrl: 'https://specs.apollo.dev/federation/v2.3',
        directives: ['@key', '@shareable', '@external', '@requires', '@provides'],
      },
    },
  });
}
