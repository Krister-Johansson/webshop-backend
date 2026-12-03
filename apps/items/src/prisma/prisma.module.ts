import { Global, Module } from '@nestjs/common';
import { HEALTH_CHECK, HealthController } from '@webshop/service-kit';

import { PrismaService } from './prisma.service.js';

/** The database, and /health, which answers once the database does. */
@Global()
@Module({
  controllers: [HealthController],
  providers: [
    PrismaService,
    {
      provide: HEALTH_CHECK,
      useFactory: (prisma: PrismaService) => () => prisma.ping(),
      inject: [PrismaService],
    },
  ],
  exports: [PrismaService],
})
export class PrismaModule {}
