import { Injectable, type OnModuleInit } from '@nestjs/common';
import { EventBus } from '@webshop/events';

import { PrismaService } from '../prisma/prisma.service.js';

/** Keeps the copy of item names and prices that checkout reads. */
@Injectable()
export class CatalogService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventBus,
  ) {}

  onModuleInit(): void {
    this.events.on('ItemUpserted', async ({ data }) => {
      const item = {
        sku: data.sku,
        name: data.name,
        priceCents: data.priceCents,
        active: data.active,
      };
      await this.prisma.catalogItem.upsert({
        where: { id: data.itemId },
        create: { id: data.itemId, ...item },
        update: item,
      });
    });
  }
}
