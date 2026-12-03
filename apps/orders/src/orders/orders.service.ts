import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { EventBus, type EventEnvelope } from '@webshop/events';

import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { OrderStatus, PlaceOrderInput } from './order.model.js';
import {
  activeTotal,
  formatOrderNumber,
  formatSek,
  lineActions,
  lineTotal,
  orderActions,
  statusAfterRefund,
} from './order-rules.js';

const withDetails = {
  lines: { orderBy: { position: 'asc' } },
  history: { orderBy: { at: 'asc' } },
  refunds: true,
} satisfies Prisma.OrderInclude;

export type OrderRecord = Prisma.OrderGetPayload<{ include: typeof withDetails }>;
type Tx = Prisma.TransactionClient;

const captured = (order: { paymentCapturedAt: Date | null }) => order.paymentCapturedAt !== null;

/**
 * Orders: checkout, the admin's actions and the events that move an order along. Every change
 * writes a history entry. Events go out after the change is committed.
 */
@Injectable()
export class OrdersService implements OnModuleInit {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventBus,
  ) {}

  onModuleInit(): void {
    this.events.on('PaymentAuthorized', (event) => this.onPaymentAuthorized(event));
    this.events.on('PaymentFailed', (event) => this.onPaymentFailed(event));
    this.events.on('PaymentCompleted', (event) => this.onPaymentCompleted(event));
    this.events.on('PaymentReleased', (event) => this.onPaymentReleased(event));
    this.events.on('RefundCompleted', (event) => this.onRefundCompleted(event));
    this.events.on('DeliveryCreated', (event) => this.onDeliveryCreated(event));
    this.events.on('DeliveryFailed', (event) => this.onDeliveryFailed(event));
    this.events.on('DeliveryDelivered', (event) => this.onDeliveryDelivered(event));
  }

  list(filter: { status?: OrderStatus; customerId?: string }) {
    return this.prisma.order.findMany({
      where: { status: filter.status, customerId: filter.customerId },
      include: withDetails,
      orderBy: { createdAt: 'desc' },
    });
  }

  find(id: string) {
    return this.prisma.order.findUnique({ where: { id }, include: withDetails });
  }

  async get(id: string): Promise<OrderRecord> {
    const order = await this.find(id);
    if (!order) throw new NotFoundException(`No order with ID ${id}`);
    return order;
  }

  // ---- Checkout --------------------------------------------------------------------------------

  async place(input: PlaceOrderInput): Promise<OrderRecord> {
    const quantities = new Map<string, number>();
    for (const line of input.lines) {
      quantities.set(line.itemId, (quantities.get(line.itemId) ?? 0) + line.quantity);
    }
    const catalog = await this.prisma.catalogItem.findMany({
      where: { id: { in: [...quantities.keys()] } },
    });
    const byId = new Map(catalog.map((item) => [item.id, item]));
    const lines = [...quantities].map(([itemId, quantity], position) => {
      const item = byId.get(itemId);
      if (!item?.active) throw new BadRequestException(`Item ${itemId} is not for sale`);
      return {
        position,
        itemId,
        sku: item.sku,
        name: item.name,
        unitPriceCents: item.priceCents,
        quantity,
      };
    });

    const { shippingAddress: address } = input;
    const created = await this.prisma.order.create({
      data: {
        customerId: input.customerId,
        shippingName: address.name,
        shippingStreet: address.street,
        shippingPostalCode: address.postalCode,
        shippingCity: address.city,
        shippingCountry: address.country.toUpperCase(),
        lines: { create: lines },
      },
      include: withDetails,
    });
    const number = formatOrderNumber(created.number);
    await this.note(
      this.prisma,
      created.id,
      'OrderPlaced',
      `Placed with ${created.lines.length} lines, ${formatSek(activeTotal(created.lines))}`,
    );

    await this.events.publish(
      'OrderPlaced',
      {
        orderId: created.id,
        orderNumber: number,
        customerId: created.customerId,
        lines: created.lines.map((line) => ({
          lineId: line.id,
          itemId: line.itemId,
          quantity: line.quantity,
        })),
        shippingAddress: {
          name: created.shippingName,
          street: created.shippingStreet,
          postalCode: created.shippingPostalCode,
          city: created.shippingCity,
          country: created.shippingCountry,
        },
      },
      created.id,
    );
    return this.get(created.id);
  }

  // ---- Admin actions ---------------------------------------------------------------------------

  async accept(id: string): Promise<OrderRecord> {
    const order = await this.get(id);
    this.require(
      orderActions(order.status, order.lines, captured(order)).includes('ACCEPT'),
      order,
      'accepted',
    );
    const amountCents = activeTotal(order.lines);
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id }, data: { status: 'ACCEPTED', failureReason: null } });
      await this.note(
        tx,
        id,
        'OrderAccepted',
        `Accepted; asked payments to reserve ${formatSek(amountCents)}`,
      );
    });
    await this.events.publish(
      'OrderAccepted',
      {
        orderId: id,
        orderNumber: formatOrderNumber(order.number),
        customerId: order.customerId,
        amountCents,
      },
      id,
    );
    return this.get(id);
  }

  async cancel(id: string, reason: string | null): Promise<OrderRecord> {
    const order = await this.get(id);
    this.require(
      orderActions(order.status, order.lines, captured(order)).includes('CANCEL'),
      order,
      'cancelled',
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id }, data: { status: 'CANCELLED' } });
      await this.note(tx, id, 'OrderCancelled', reason ? `Cancelled: ${reason}` : 'Cancelled');
    });
    await this.events.publish('OrderCancelled', { orderId: id, reason }, id);
    // Payments releases money it has reserved: nothing is captured before the parcel is booked.
    return this.get(id);
  }

  async markOutOfStock(lineId: string): Promise<OrderRecord> {
    const line = await this.prisma.orderLine.findUnique({
      where: { id: lineId },
      include: { order: true },
    });
    if (!line) throw new NotFoundException(`No order line with ID ${lineId}`);
    if (!lineActions(line.order.status, line, captured(line.order)).includes('MARK_OUT_OF_STOCK')) {
      throw new BadRequestException(
        `${line.name} cannot be marked out of stock on a ${line.order.status} order`,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.orderLine.update({ where: { id: lineId }, data: { status: 'OUT_OF_STOCK' } });
      await this.note(tx, line.orderId, 'OrderLineOutOfStock', `${line.name} is out of stock`);
    });
    await this.events.publish(
      'OrderLineOutOfStock',
      { orderId: line.orderId, lineId, itemId: line.itemId },
      line.orderId,
    );
    return this.get(line.orderId);
  }

  async refundOrder(id: string): Promise<OrderRecord> {
    const order = await this.get(id);
    this.require(
      orderActions(order.status, order.lines, captured(order)).includes('REFUND'),
      order,
      'refunded',
    );
    await this.requestRefund(
      id,
      order.lines.filter((line) => line.status === 'ACTIVE').map((line) => line.id),
    );
    return this.get(id);
  }

  async refundLine(lineId: string): Promise<OrderRecord> {
    const line = await this.prisma.orderLine.findUnique({
      where: { id: lineId },
      include: { order: true },
    });
    if (!line) throw new NotFoundException(`No order line with ID ${lineId}`);
    if (!lineActions(line.order.status, line, captured(line.order)).includes('REFUND')) {
      throw new BadRequestException(
        `${line.name} cannot be refunded on a ${line.order.status} order`,
      );
    }
    await this.requestRefund(line.orderId, [lineId]);
    return this.get(line.orderId);
  }

  /** Asks payments to pay captured lines back. They wait as REFUND_PENDING until RefundCompleted. */
  private async requestRefund(orderId: string, lineIds: string[]) {
    if (lineIds.length === 0) return;
    const lines = await this.prisma.orderLine.findMany({ where: { id: { in: lineIds } } });
    const amountCents = lines.reduce((sum, line) => sum + lineTotal(line), 0);
    const refund = await this.prisma.$transaction(async (tx) => {
      await tx.orderLine.updateMany({
        where: { id: { in: lineIds } },
        data: { status: 'REFUND_PENDING' },
      });
      const created = await tx.refund.create({ data: { orderId, lineIds, amountCents } });
      const what = lines.length === 1 ? lines[0].name : `${lines.length} lines`;
      await this.note(
        tx,
        orderId,
        'RefundRequested',
        `Asked payments to refund ${what}, ${formatSek(amountCents)}`,
      );
      return created;
    });
    await this.events.publish(
      'RefundRequested',
      {
        orderId,
        refundId: refund.id,
        lines: lines.map((line) => ({ lineId: line.id, amountCents: lineTotal(line) })),
        amountCents,
      },
      orderId,
    );
  }

  private require(allowed: boolean, order: OrderRecord, what: string): void {
    if (!allowed) {
      throw new BadRequestException(
        `Order ${formatOrderNumber(order.number)} is ${order.status} and cannot be ${what}`,
      );
    }
  }

  // ---- Events ----------------------------------------------------------------------------------

  async onPaymentAuthorized(event: EventEnvelope<'PaymentAuthorized'>): Promise<void> {
    const { orderId, paymentId, amountCents } = event.data;
    const order = await this.find(orderId);
    if (!order) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          paymentId,
          ...(order.status === 'ACCEPTED' ? { status: 'PAYMENT_RESERVED' } : {}),
        },
      });
      await this.note(
        tx,
        orderId,
        'PaymentAuthorized',
        `Reserved ${formatSek(amountCents)} on the card; waiting for a parcel`,
      );
    });
  }

  async onPaymentFailed(event: EventEnvelope<'PaymentFailed'>): Promise<void> {
    const { orderId, paymentId, reason } = event.data;
    const order = await this.find(orderId);
    if (!order) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          paymentId,
          failureReason: reason,
          ...(order.status === 'ACCEPTED' ? { status: 'PAYMENT_FAILED' } : {}),
        },
      });
      await this.note(tx, orderId, 'PaymentFailed', `Payment failed: ${reason}`);
    });
  }

  /** Payments captured the reserved money after the parcel was booked. */
  async onPaymentCompleted(event: EventEnvelope<'PaymentCompleted'>): Promise<void> {
    const { orderId, paymentId, amountCents } = event.data;
    const order = await this.find(orderId);
    if (!order) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: { paymentId, paymentCapturedAt: new Date() },
      });
      await this.note(
        tx,
        orderId,
        'PaymentCompleted',
        `Payment of ${formatSek(amountCents)} completed`,
      );
    });
    if (order.status === 'CANCELLED') {
      // Cancelled while the capture was on its way: pay it all back.
      await this.requestRefund(
        orderId,
        order.lines.filter((line) => line.status === 'ACTIVE').map((line) => line.id),
      );
    }
  }

  async onPaymentReleased(event: EventEnvelope<'PaymentReleased'>): Promise<void> {
    const { orderId, amountCents, reason } = event.data;
    if (!(await this.find(orderId))) return;
    await this.note(
      this.prisma,
      orderId,
      'PaymentReleased',
      `Released the reserved ${formatSek(amountCents)} to the customer (${reason})`,
    );
  }

  async onRefundCompleted(event: EventEnvelope<'RefundCompleted'>): Promise<void> {
    const { orderId, refundId, lineIds, amountCents } = event.data;
    const order = await this.find(orderId);
    if (!order) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.refund.updateMany({
        where: { id: refundId },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });
      await tx.orderLine.updateMany({
        where: { id: { in: lineIds }, status: 'REFUND_PENDING' },
        data: { status: 'REFUNDED' },
      });
      const lines = await tx.orderLine.findMany({ where: { orderId } });
      const status = statusAfterRefund(order.status, lines);
      if (status !== order.status)
        await tx.order.update({ where: { id: orderId }, data: { status } });
      await this.note(tx, orderId, 'RefundCompleted', `Refunded ${formatSek(amountCents)}`);
    });
  }

  async onDeliveryCreated(event: EventEnvelope<'DeliveryCreated'>): Promise<void> {
    const { orderId, trackingNumber, carrier } = event.data;
    const order = await this.find(orderId);
    if (!order) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          trackingNumber,
          carrier,
          failureReason: null,
          ...(order.status === 'PAYMENT_RESERVED' ? { status: 'SHIPPED' } : {}),
        },
      });
      await this.note(
        tx,
        orderId,
        'DeliveryCreated',
        `Shipped with ${carrier}, tracking number ${trackingNumber}`,
      );
    });
  }

  async onDeliveryFailed(event: EventEnvelope<'DeliveryFailed'>): Promise<void> {
    const { orderId, reason } = event.data;
    const order = await this.find(orderId);
    if (!order) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          failureReason: reason,
          ...(order.status === 'PAYMENT_RESERVED' ? { status: 'DELIVERY_FAILED' } : {}),
        },
      });
      await this.note(tx, orderId, 'DeliveryFailed', `Delivery failed: ${reason}`);
    });
  }

  async onDeliveryDelivered(event: EventEnvelope<'DeliveryDelivered'>): Promise<void> {
    const { orderId } = event.data;
    const order = await this.find(orderId);
    if (!order) return;
    await this.prisma.$transaction(async (tx) => {
      if (order.status === 'SHIPPED')
        await tx.order.update({ where: { id: orderId }, data: { status: 'DELIVERED' } });
      await this.note(tx, orderId, 'DeliveryDelivered', 'Delivered to the customer');
    });
  }

  private async note(
    tx: Tx | PrismaService,
    orderId: string,
    type: string,
    note: string,
  ): Promise<void> {
    await tx.orderHistory.create({ data: { orderId, type, note } });
    this.logger.log(`${type} order=${orderId}: ${note}`);
  }
}
