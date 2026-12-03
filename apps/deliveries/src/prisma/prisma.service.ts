import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '@webshop/service-kit';

import { PrismaClient } from '../generated/prisma/client.js';

export const DEFAULT_DATABASE_URL = 'postgresql://postgres:docker@localhost:5436/deliveries';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      adapter: new PrismaPg({ connectionString: env('DATABASE_URL', DEFAULT_DATABASE_URL) }),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /** For /health. */
  async ping(): Promise<void> {
    await this.$queryRaw`SELECT 1`;
  }
}
