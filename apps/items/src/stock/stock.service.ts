import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { EventBus, type EventEnvelope } from '@webshop/events';

import { PrismaService } from '../prisma/prisma.service.js';
import { nextReservationStatus, type ReservationStatus, stockChange } from './stock-rules.js';

type ReservationEvent =
  | 'PaymentCompleted'
  | 'OrderCancelled'
  | 'OrderLineOutOfStock'
  | 'RefundCompleted';

/** Keeps stock and reservations in step with the orders and payments events. */
@Injectable()
export class StockService implements OnModuleInit {
  private readonly logger = new Logger(StockService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventBus,
  ) {}

  onModuleInit(): void {
    this.events.on('OrderPlaced', (event) => this.reserve(event));
    this.events.on('PaymentCompleted', (event) =>
      this.move('PaymentCompleted', { orderId: event.data.orderId }),
    );
    this.events.on('OrderCancelled', (event) =>
      this.move('OrderCancelled', { orderId: event.data.orderId }),
    );
    this.events.on('RefundCompleted', (event) =>
      this.move('RefundCompleted', {
        orderId: event.data.orderId,
        lineId: { in: event.data.lineIds },
      }),
    );
    this.events.on('OrderLineOutOfStock', (event) => this.outOfStock(event));
  }

  async reserve(event: EventEnvelope<'OrderPlaced'>): Promise<void> {
    const { orderId, lines } = event.data;
    await this.prisma.$transaction(async (tx) => {
      for (const line of lines) {
        await tx.reservation.upsert({
          where: { lineId: line.lineId },
          create: { orderId, lineId: line.lineId, itemId: line.itemId, quantity: line.quantity },
          update: {},
        });
      }
    });
    this.logger.log(`Reserved ${lines.length} lines for order ${orderId}`);
  }

  async outOfStock(event: EventEnvelope<'OrderLineOutOfStock'>): Promise<void> {
    const { orderId, lineId, itemId } = event.data;
    await this.move('OrderLineOutOfStock', { orderId, lineId });
    await this.prisma.item.update({ where: { id: itemId }, data: { stock: 0 } });
    this.logger.log(`Item ${itemId} is out of stock (order ${orderId})`);
  }

  private async move(
    event: ReservationEvent,
    where: { orderId: string; lineId?: string | { in: string[] } },
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const reservations = await tx.reservation.findMany({ where });
      for (const reservation of reservations) {
        const from = reservation.status as ReservationStatus;
        const to = nextReservationStatus(from, event);
        if (!to) continue;
        await tx.reservation.update({ where: { id: reservation.id }, data: { status: to } });
        const change = stockChange(from, to, reservation.quantity);
        if (change !== 0) {
          const item = await tx.item.findUniqueOrThrow({ where: { id: reservation.itemId } });
          await tx.item.update({
            where: { id: item.id },
            data: { stock: Math.max(0, item.stock + change) },
          });
        }
      }
    });
  }
}
