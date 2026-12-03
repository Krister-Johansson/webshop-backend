import { Module } from '@nestjs/common';
import { EventsModule } from '@webshop/events';
import { subgraphModule } from '@webshop/service-kit';

import { ItemsModule } from './items/items.module.js';
import { PrismaInbox } from './prisma/inbox.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { StockModule } from './stock/stock.module.js';

@Module({
  imports: [
    PrismaModule,
    EventsModule.forRoot({
      publishTo: 'items',
      consumerGroup: 'items',
      subscribeTo: ['orders', 'payments'],
      inbox: PrismaInbox,
    }),
    subgraphModule(),
    ItemsModule,
    StockModule,
  ],
})
export class AppModule {}
