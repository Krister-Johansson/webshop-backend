import { Module } from '@nestjs/common';
import { EventsModule } from '@webshop/events';
import { subgraphModule } from '@webshop/service-kit';

import { DeliveriesModule } from './deliveries/deliveries.module.js';
import { PrismaInbox } from './prisma/inbox.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    PrismaModule,
    EventsModule.forRoot({
      publishTo: 'deliveries',
      consumerGroup: 'deliveries',
      subscribeTo: ['orders', 'payments'],
      inbox: PrismaInbox,
    }),
    subgraphModule(),
    DeliveriesModule,
  ],
})
export class AppModule {}
