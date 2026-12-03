import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { EventBus, type EventEnvelope } from '@webshop/events';
import { env, envInt } from '@webshop/service-kit';

import type { DeliveryStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { bookingProblem, parseCountries, trackingNumber } from './tracking.js';

/**
 * Books a parcel once an order's payment is reserved and tells orders the tracking number, which
 * makes payments capture the money. When the carrier does not serve the address, it says so with
 * DeliveryFailed, and payments releases the reserved money.
 */
@Injectable()
export class DeliveriesService implements OnModuleInit {
  private readonly logger = new Logger(DeliveriesService.name);
  private readonly carrier = env('CARRIER', 'Demo Post');
  private readonly delayMs = envInt('DELIVERY_DELAY_MS', 1000);
  private readonly countries = parseCountries(env('DELIVERY_COUNTRIES', 'SE,NO,DK,FI'));

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventBus,
  ) {}

  onModuleInit(): void {
    this.events.on('OrderPlaced', (event) => this.onOrderPlaced(event));
    this.events.on('PaymentAuthorized', (event) => this.onPaymentAuthorized(event));
    this.events.on('OrderCancelled', (event) => this.onOrderCancelled(event));
  }

  list(status?: DeliveryStatus) {
    return this.prisma.delivery.findMany({ where: { status }, orderBy: { createdAt: 'desc' } });
  }

  find(id: string) {
    return this.prisma.delivery.findUnique({ where: { id } });
  }

  findByTracking(trackingNumber: string) {
    return this.prisma.delivery.findUnique({ where: { trackingNumber } });
  }

  /** The order's latest parcel. */
  forOrder(orderId: string) {
    return this.prisma.delivery.findFirst({ where: { orderId }, orderBy: { createdAt: 'desc' } });
  }

  async markDelivered(id: string) {
    const delivery = await this.find(id);
    if (!delivery) throw new NotFoundException(`No delivery with ID ${id}`);
    if (delivery.status !== 'SHIPPED') {
      throw new BadRequestException(
        `Delivery ${delivery.trackingNumber ?? delivery.id} is ${delivery.status}`,
      );
    }
    const updated = await this.prisma.delivery.update({
      where: { id },
      data: { status: 'DELIVERED', deliveredAt: new Date() },
    });
    await this.events.publish(
      'DeliveryDelivered',
      { orderId: updated.orderId, deliveryId: id },
      updated.orderId,
    );
    return updated;
  }

  async onOrderPlaced(event: EventEnvelope<'OrderPlaced'>): Promise<void> {
    const { orderId, orderNumber, shippingAddress } = event.data;
    await this.prisma.shippingInfo.upsert({
      where: { orderId },
      create: { orderId, orderNumber, ...shippingAddress },
      update: {},
    });
  }

  async onPaymentAuthorized(event: EventEnvelope<'PaymentAuthorized'>): Promise<void> {
    const { orderId } = event.data;
    const info = await this.prisma.shippingInfo.findUnique({ where: { orderId } });
    // The address comes on another hub; the bus tries again if it has not arrived yet.
    if (!info) throw new Error(`No shipping address for order ${orderId} yet`);
    if (info.cancelled) {
      this.logger.log(`Order ${info.orderNumber} was cancelled; no delivery`);
      return;
    }
    const latest = await this.forOrder(orderId);
    if (latest && latest.status !== 'FAILED' && latest.status !== 'CANCELLED') return;

    await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    const address = {
      name: info.name,
      street: info.street,
      postalCode: info.postalCode,
      city: info.city,
      country: info.country,
    };
    const problem = bookingProblem(info.country, this.carrier, this.countries);
    if (problem) {
      const failed = await this.prisma.delivery.create({
        data: {
          orderId,
          orderNumber: info.orderNumber,
          carrier: this.carrier,
          status: 'FAILED',
          failureReason: problem,
          ...address,
        },
      });
      this.logger.warn(`Could not book a parcel for ${info.orderNumber}: ${problem}`);
      await this.events.publish(
        'DeliveryFailed',
        { orderId, deliveryId: failed.id, reason: problem },
        orderId,
      );
      return;
    }

    const delivery = await this.prisma.delivery.create({
      data: {
        orderId,
        orderNumber: info.orderNumber,
        trackingNumber: trackingNumber(info.country),
        carrier: this.carrier,
        ...address,
      },
    });
    this.logger.log(`Booked ${delivery.trackingNumber} for ${info.orderNumber}`);
    await this.events.publish(
      'DeliveryCreated',
      {
        orderId,
        deliveryId: delivery.id,
        trackingNumber: delivery.trackingNumber ?? '',
        carrier: delivery.carrier,
      },
      orderId,
    );
  }

  async onOrderCancelled(event: EventEnvelope<'OrderCancelled'>): Promise<void> {
    const { orderId } = event.data;
    await this.prisma.shippingInfo.updateMany({ where: { orderId }, data: { cancelled: true } });
    await this.prisma.delivery.updateMany({
      where: { orderId, status: 'SHIPPED' },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });
  }
}
