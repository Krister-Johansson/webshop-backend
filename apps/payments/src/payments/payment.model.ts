import { Directive, Field, ID, Int, ObjectType, registerEnumType } from '@nestjs/graphql';

export enum PaymentStatus {
  PENDING = 'PENDING',
  AUTHORIZED = 'AUTHORIZED',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  RELEASED = 'RELEASED',
}
registerEnumType(PaymentStatus, {
  name: 'PaymentStatus',
  description:
    'AUTHORIZED: the amount is reserved on the card. COMPLETED: captured once the parcel was booked. RELEASED: the reservation went back to the customer.',
});

@ObjectType()
export class PaymentRefund {
  @Field(() => ID)
  id!: string;

  @Field(() => Int)
  amountCents!: number;

  @Field(() => [ID], { description: 'The order lines this refund paid back.' })
  lineIds!: string[];

  @Field()
  createdAt!: Date;
}

@ObjectType()
@Directive('@key(fields: "id")')
export class Payment {
  @Field(() => ID)
  id!: string;

  @Field(() => ID)
  orderId!: string;

  @Field()
  orderNumber!: string;

  @Field(() => Int)
  amountCents!: number;

  @Field(() => Int)
  refundedCents!: number;

  @Field(() => PaymentStatus)
  status!: PaymentStatus;

  @Field(() => String, { nullable: true })
  failureReason!: string | null;

  @Field(() => [PaymentRefund])
  refunds!: PaymentRefund[];

  @Field(() => String, { nullable: true, description: 'Why the reserved money was released.' })
  releaseReason!: string | null;

  @Field()
  createdAt!: Date;

  @Field(() => Date, { nullable: true, description: 'When the amount was reserved.' })
  authorizedAt!: Date | null;

  @Field(() => Date, { nullable: true, description: 'When the reserved amount was captured.' })
  completedAt!: Date | null;

  @Field(() => Date, { nullable: true })
  releasedAt!: Date | null;
}

/** The orders subgraph owns Order; payments adds its payments. */
@ObjectType()
@Directive('@key(fields: "id")')
export class Order {
  @Field(() => ID)
  id!: string;

  @Field(() => Payment, { nullable: true, description: 'The latest payment.' })
  payment!: Payment | null;

  @Field(() => [Payment], { description: 'Every payment, newest first.' })
  payments!: Payment[];
}
