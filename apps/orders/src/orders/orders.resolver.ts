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

import {
  Customer,
  type LineAction,
  Order,
  type OrderAction,
  OrderStatus,
  PlaceOrderInput,
} from './order.model.js';
import {
  activeTotal,
  formatOrderNumber,
  lineActions,
  lineTotal,
  orderActions,
} from './order-rules.js';
import { type OrderRecord, OrdersService } from './orders.service.js';

/** Maps a stored order to the GraphQL shape. */
export function toOrder(order: OrderRecord): Order {
  const captured = order.paymentCapturedAt !== null;
  return {
    id: order.id,
    number: formatOrderNumber(order.number),
    customerId: order.customerId,
    status: order.status as OrderStatus,
    lines: order.lines.map((line) => ({
      id: line.id,
      itemId: line.itemId,
      item: { id: line.itemId },
      name: line.name,
      sku: line.sku,
      unitPriceCents: line.unitPriceCents,
      quantity: line.quantity,
      totalCents: lineTotal(line),
      status: line.status as never,
      allowedActions: lineActions(order.status, line, captured) as LineAction[],
    })),
    totalCents: activeTotal(order.lines),
    refundedCents: order.refunds
      .filter((refund) => refund.status === 'COMPLETED')
      .reduce((sum, refund) => sum + refund.amountCents, 0),
    shippingAddress: {
      name: order.shippingName,
      street: order.shippingStreet,
      postalCode: order.shippingPostalCode,
      city: order.shippingCity,
      country: order.shippingCountry,
    },
    trackingNumber: order.trackingNumber,
    carrier: order.carrier,
    paymentCaptured: captured,
    failureReason: order.failureReason,
    history: order.history,
    allowedActions: orderActions(order.status, order.lines, captured) as OrderAction[],
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

@Resolver(() => Order)
export class OrdersResolver {
  constructor(private readonly service: OrdersService) {}

  @Query(() => [Order], { description: 'Newest first.' })
  async orders(
    @Args('status', { type: () => OrderStatus, nullable: true }) status?: OrderStatus,
    @Args('customerId', { type: () => ID, nullable: true }) customerId?: string,
  ) {
    return (await this.service.list({ status, customerId })).map(toOrder);
  }

  @Query(() => Order, { nullable: true })
  async order(@Args('id', { type: () => ID }) id: string) {
    const order = await this.service.find(id);
    return order && toOrder(order);
  }

  @Mutation(() => Order, { description: 'Checkout. The order waits as PLACED for the admin.' })
  async placeOrder(@Args('input') input: PlaceOrderInput) {
    return toOrder(await this.service.place(input));
  }

  @Mutation(() => Order, { description: 'Accepts a placed order and asks payments to charge it.' })
  async acceptOrder(@Args('id', { type: () => ID }) id: string) {
    return toOrder(await this.service.accept(id));
  }

  @Mutation(() => Order, { description: 'Cancels the order; a paid order is refunded.' })
  async cancelOrder(
    @Args('id', { type: () => ID }) id: string,
    @Args('reason', { type: () => String, nullable: true }) reason?: string | null,
  ) {
    return toOrder(await this.service.cancel(id, reason ?? null));
  }

  @Mutation(() => Order, {
    description:
      'Takes a line off the order and sets the item out of stock; a paid line is refunded.',
  })
  async markLineOutOfStock(@Args('lineId', { type: () => ID }) lineId: string) {
    return toOrder(await this.service.markOutOfStock(lineId));
  }

  @Mutation(() => Order, { description: 'Refunds every active line of a paid order.' })
  async refundOrder(@Args('id', { type: () => ID }) id: string) {
    return toOrder(await this.service.refundOrder(id));
  }

  @Mutation(() => Order, { description: 'Refunds one line of a paid order.' })
  async refundLine(@Args('lineId', { type: () => ID }) lineId: string) {
    return toOrder(await this.service.refundLine(lineId));
  }

  @ResolveField(() => Customer)
  customer(@Parent() order: Order) {
    return { id: order.customerId };
  }

  @ResolveReference()
  async resolveReference(reference: { id: string }) {
    const order = await this.service.find(reference.id);
    return order && toOrder(order);
  }
}

@Resolver(() => Customer)
export class CustomerOrdersResolver {
  constructor(private readonly service: OrdersService) {}

  @ResolveField(() => [Order], { description: 'Newest first.' })
  async orders(@Parent() customer: { id: string }) {
    return (await this.service.list({ customerId: customer.id })).map(toOrder);
  }

  @ResolveReference()
  resolveReference(reference: { id: string }) {
    return { id: reference.id };
  }
}
