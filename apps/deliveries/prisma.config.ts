import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // The local Postgres from the workspace's docker-compose.yml when DATABASE_URL is not set.
    url: process.env.DATABASE_URL ?? 'postgresql://postgres:docker@localhost:5436/deliveries',
  },
});
