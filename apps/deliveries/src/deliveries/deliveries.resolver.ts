import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  ResolveReference,
  Resolver,
} from '@nestjs/graphql';

import type { Delivery as DeliveryRecord } from '../generated/prisma/client.js';
import { DeliveriesService } from './deliveries.service.js';
import { Delivery, DeliveryStatus, Order } from './delivery.model.js';

function toDelivery(delivery: DeliveryRecord): Delivery {
  return {
    ...delivery,
    status: delivery.status as DeliveryStatus,
    address: {
      name: delivery.name,
      street: delivery.street,
      postalCode: delivery.postalCode,
      city: delivery.city,
      country: delivery.country,
    },
  };
}

@Resolver(() => Delivery)
export class DeliveriesResolver {
  constructor(private readonly service: DeliveriesService) {}

  @Query(() => [Delivery], { description: 'Newest first.' })
  async deliveries(
    @Args('status', { type: () => DeliveryStatus, nullable: true }) status?: DeliveryStatus,
  ) {
    return (await this.service.list(status)).map(toDelivery);
  }

  @Query(() => Delivery, { nullable: true })
  async delivery(@Args('id', { type: () => ID }) id: string) {
    const delivery = await this.service.find(id);
    return delivery && toDelivery(delivery);
  }

  @Query(() => Delivery, { nullable: true })
  async deliveryByTrackingNumber(@Args('trackingNumber') trackingNumber: string) {
    const delivery = await this.service.findByTracking(trackingNumber);
    return delivery && toDelivery(delivery);
  }

  @Mutation(() => Delivery, { description: 'The parcel reached the customer.' })
  async markDelivered(@Args('id', { type: () => ID }) id: string) {
    return toDelivery(await this.service.markDelivered(id));
  }

  @ResolveField(() => Order)
  order(@Parent() delivery: Delivery) {
    return { id: delivery.orderId };
  }

  @ResolveReference()
  async resolveReference(reference: { id: string }) {
    const delivery = await this.service.find(reference.id);
    return delivery && toDelivery(delivery);
  }
}

@Resolver(() => Order)
export class OrderDeliveryResolver {
  constructor(private readonly service: DeliveriesService) {}

  @ResolveField(() => Delivery, { nullable: true })
  async delivery(@Parent() order: { id: string }) {
    const delivery = await this.service.forOrder(order.id);
    return delivery && toDelivery(delivery);
  }

  @ResolveReference()
  resolveReference(reference: { id: string }) {
    return { id: reference.id };
  }
}
