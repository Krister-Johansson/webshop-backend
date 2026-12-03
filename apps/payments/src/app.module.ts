import { Module } from '@nestjs/common';
import { EventsModule } from '@webshop/events';
import { subgraphModule } from '@webshop/service-kit';

import { PaymentsModule } from './payments/payments.module.js';
import { PrismaInbox } from './prisma/inbox.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    PrismaModule,
    EventsModule.forRoot({
      publishTo: 'payments',
      consumerGroup: 'payments',
      subscribeTo: ['orders', 'deliveries'],
      inbox: PrismaInbox,
    }),
    subgraphModule(),
    PaymentsModule,
  ],
})
export class AppModule {}
