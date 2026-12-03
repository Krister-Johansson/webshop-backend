import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { EventBus } from '@webshop/events';

import type { Item } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateItemInput, UpdateItemInput } from './item.model.js';

@Injectable()
export class ItemsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ItemsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventBus,
  ) {}

  list(includeInactive: boolean) {
    return this.prisma.item.findMany({
      where: includeInactive ? {} : { active: true },
      orderBy: { name: 'asc' },
    });
  }

  find(id: string) {
    return this.prisma.item.findUnique({ where: { id } });
  }

  /** Units held by orders that are not paid yet. */
  async reserved(itemId: string): Promise<number> {
    const sum = await this.prisma.reservation.aggregate({
      where: { itemId, status: 'RESERVED' },
      _sum: { quantity: true },
    });
    return sum._sum.quantity ?? 0;
  }

  async create(input: CreateItemInput) {
    if (await this.prisma.item.findUnique({ where: { sku: input.sku } })) {
      throw new ConflictException(`An item with the SKU ${input.sku} already exists`);
    }
    const item = await this.prisma.item.create({ data: input });
    await this.announce(item);
    return item;
  }

  async update(id: string, input: UpdateItemInput) {
    await this.get(id);
    const item = await this.prisma.item.update({ where: { id }, data: input });
    await this.announce(item);
    return item;
  }

  async setStock(id: string, stock: number) {
    await this.get(id);
    return this.prisma.item.update({ where: { id }, data: { stock } });
  }

  private async get(id: string): Promise<Item> {
    const item = await this.find(id);
    if (!item) throw new NotFoundException(`No item with ID ${id}`);
    return item;
  }

  /** Tells the other services an item's name, price or state. */
  announce(item: Item) {
    return this.events.publish(
      'ItemUpserted',
      {
        itemId: item.id,
        sku: item.sku,
        name: item.name,
        priceCents: item.priceCents,
        active: item.active,
      },
      item.id,
    );
  }

  /**
   * At start every item is announced again, so a service that missed events (or a fresh orders
   * database after the seed) has the whole catalog. Orders upserts its copy, so repeats are harmless.
   */
  async onApplicationBootstrap(): Promise<void> {
    void this.announceAll();
  }

  private async announceAll(): Promise<void> {
    for (let attempt = 1; attempt <= 20; attempt++) {
      try {
        const items = await this.prisma.item.findMany();
        for (const item of items) await this.announce(item);
        this.logger.log(`Announced ${items.length} items`);
        return;
      } catch (error) {
        this.logger.warn(`Could not announce the catalog (${(error as Error).message}), retrying`);
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
  }
}
