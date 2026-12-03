import { Args, ID, Parent, Query, ResolveField, ResolveReference, Resolver } from '@nestjs/graphql';

import { Order, Payment, type PaymentStatus } from './payment.model.js';
import { type PaymentRecord, PaymentsService } from './payments.service.js';

function toPayment(payment: PaymentRecord): Payment {
  return {
    ...payment,
    status: payment.status as PaymentStatus,
    refundedCents: payment.refunds.reduce((sum, refund) => sum + refund.amountCents, 0),
  };
}

@Resolver(() => Payment)
export class PaymentsResolver {
  constructor(private readonly service: PaymentsService) {}

  @Query(() => [Payment], { description: 'Newest first.' })
  async payments() {
    return (await this.service.list()).map(toPayment);
  }

  @Query(() => Payment, { nullable: true })
  async payment(@Args('id', { type: () => ID }) id: string) {
    const payment = await this.service.find(id);
    return payment && toPayment(payment);
  }

  @ResolveField(() => Order)
  order(@Parent() payment: Payment) {
    return { id: payment.orderId };
  }

  @ResolveReference()
  async resolveReference(reference: { id: string }) {
    const payment = await this.service.find(reference.id);
    return payment && toPayment(payment);
  }
}

@Resolver(() => Order)
export class OrderPaymentsResolver {
  constructor(private readonly service: PaymentsService) {}

  @ResolveField(() => [Payment])
  async payments(@Parent() order: { id: string }) {
    return (await this.service.forOrder(order.id)).map(toPayment);
  }

  @ResolveField(() => Payment, { nullable: true })
  async payment(@Parent() order: { id: string }) {
    const [latest] = await this.service.forOrder(order.id);
    return latest ? toPayment(latest) : null;
  }

  @ResolveReference()
  resolveReference(reference: { id: string }) {
    return { id: reference.id };
  }
}
