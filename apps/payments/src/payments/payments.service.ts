import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { EventBus, type EventEnvelope } from '@webshop/events';
import { envInt } from '@webshop/service-kit';

import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { authorize, canCapture, canRelease, refundable } from './payment-rules.js';

const withRefunds = { refunds: { orderBy: { createdAt: 'asc' } } } satisfies Prisma.PaymentInclude;
export type PaymentRecord = Prisma.PaymentGetPayload<{ include: typeof withRefunds }>;

/**
 * Reserves the amount when the admin accepts an order, captures it once deliveries has booked the
 * parcel, and releases it to the customer when the parcel cannot be booked or the order is
 * cancelled. Refunds pay captured money back. The card provider is simulated: a short wait, then
 * the reservation goes through unless it is above PAYMENT_LIMIT_CENTS.
 */
@Injectable()
export class PaymentsService implements OnModuleInit {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly delayMs = envInt('PAYMENT_DELAY_MS', 1500);
  private readonly limitCents = envInt('PAYMENT_LIMIT_CENTS', 1_000_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventBus,
  ) {}

  onModuleInit(): void {
    this.events.on('OrderAccepted', (event) => this.onOrderAccepted(event));
    this.events.on('DeliveryCreated', (event) => this.capture(event.data.orderId));
    this.events.on('DeliveryFailed', (event) =>
      this.release(event.data.orderId, `Delivery failed: ${event.data.reason}`),
    );
    this.events.on('OrderCancelled', (event) =>
      this.release(
        event.data.orderId,
        event.data.reason ? `Order cancelled: ${event.data.reason}` : 'Order cancelled',
      ),
    );
    this.events.on('RefundRequested', (event) => this.onRefundRequested(event));
  }

  list() {
    return this.prisma.payment.findMany({ include: withRefunds, orderBy: { createdAt: 'desc' } });
  }

  find(id: string) {
    return this.prisma.payment.findUnique({ where: { id }, include: withRefunds });
  }

  forOrder(orderId: string) {
    return this.prisma.payment.findMany({
      where: { orderId },
      include: withRefunds,
      orderBy: { createdAt: 'desc' },
    });
  }

  async onOrderAccepted(event: EventEnvelope<'OrderAccepted'>): Promise<void> {
    const { orderId, orderNumber, customerId, amountCents } = event.data;
    const payment = await this.prisma.payment.create({
      data: { orderId, orderNumber, customerId, amountCents },
    });
    this.logger.log(`Reserving ${amountCents} for ${orderNumber} payment=${payment.id}`);
    await sleep(this.delayMs);

    const result = authorize(amountCents, this.limitCents);
    if (result.status === 'AUTHORIZED') {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'AUTHORIZED', authorizedAt: new Date() },
      });
      await this.events.publish(
        'PaymentAuthorized',
        { orderId, paymentId: payment.id, amountCents },
        orderId,
      );
    } else {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED', failureReason: result.reason },
      });
      await this.events.publish(
        'PaymentFailed',
        { orderId, paymentId: payment.id, reason: result.reason },
        orderId,
      );
    }
  }

  /** The order's reserved payment, if it has one. */
  private reservedPayment(orderId: string) {
    return this.prisma.payment.findFirst({
      where: { orderId, status: 'AUTHORIZED' },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** The parcel is booked: take the reserved money. */
  async capture(orderId: string): Promise<void> {
    const payment = await this.reservedPayment(orderId);
    if (!payment || !canCapture(payment.status)) {
      this.logger.warn(`No reserved payment to capture for order ${orderId}`);
      return;
    }
    await sleep(Math.min(this.delayMs, 1000));
    await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: 'COMPLETED', completedAt: new Date() },
    });
    await this.events.publish(
      'PaymentCompleted',
      { orderId, paymentId: payment.id, amountCents: payment.amountCents },
      orderId,
    );
  }

  /** Gives reserved money back to the customer. Captured money needs a refund instead. */
  async release(orderId: string, reason: string): Promise<void> {
    const payment = await this.reservedPayment(orderId);
    if (!payment || !canRelease(payment.status)) return;
    await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: 'RELEASED', releasedAt: new Date(), releaseReason: reason },
    });
    await this.events.publish(
      'PaymentReleased',
      { orderId, paymentId: payment.id, amountCents: payment.amountCents, reason },
      orderId,
    );
  }

  async onRefundRequested(event: EventEnvelope<'RefundRequested'>): Promise<void> {
    const { orderId, refundId, lines, amountCents } = event.data;
    const payment = await this.prisma.payment.findFirst({
      where: { orderId, status: 'COMPLETED' },
      include: withRefunds,
      orderBy: { createdAt: 'desc' },
    });
    if (!payment) {
      this.logger.warn(`No completed payment for order ${orderId}; refund ${refundId} not paid`);
      return;
    }
    const refunded = payment.refunds.reduce((sum, refund) => sum + refund.amountCents, 0);
    const amount = Math.min(amountCents, refundable(payment.amountCents, refunded));
    await sleep(Math.min(this.delayMs, 1000));
    await this.prisma.refund.upsert({
      where: { id: refundId },
      create: {
        id: refundId,
        paymentId: payment.id,
        orderId,
        amountCents: amount,
        lineIds: lines.map((l) => l.lineId),
      },
      update: {},
    });
    await this.events.publish(
      'RefundCompleted',
      {
        orderId,
        refundId,
        paymentId: payment.id,
        lineIds: lines.map((line) => line.lineId),
        amountCents: amount,
      },
      orderId,
    );
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
