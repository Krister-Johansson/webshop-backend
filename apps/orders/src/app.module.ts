import { Module } from '@nestjs/common';
import { EventsModule } from '@webshop/events';
import { subgraphModule } from '@webshop/service-kit';

import { CatalogModule } from './catalog/catalog.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { PrismaInbox } from './prisma/inbox.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    PrismaModule,
    EventsModule.forRoot({
      publishTo: 'orders',
      consumerGroup: 'orders',
      subscribeTo: ['items', 'payments', 'deliveries'],
      inbox: PrismaInbox,
    }),
    subgraphModule(),
    CatalogModule,
    OrdersModule,
  ],
})
export class AppModule {}
