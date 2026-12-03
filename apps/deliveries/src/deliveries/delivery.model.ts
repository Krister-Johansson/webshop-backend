import { Directive, Field, ID, ObjectType, registerEnumType } from '@nestjs/graphql';

export enum DeliveryStatus {
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
  FAILED = 'FAILED',
}
registerEnumType(DeliveryStatus, { name: 'DeliveryStatus' });

@ObjectType()
export class DeliveryAddress {
  @Field()
  name!: string;

  @Field()
  street!: string;

  @Field()
  postalCode!: string;

  @Field()
  city!: string;

  @Field()
  country!: string;
}

@ObjectType()
@Directive('@key(fields: "id")')
export class Delivery {
  @Field(() => ID)
  id!: string;

  @Field(() => ID)
  orderId!: string;

  @Field()
  orderNumber!: string;

  @Field(() => String, { nullable: true, description: 'Empty when the booking failed.' })
  trackingNumber!: string | null;

  @Field()
  carrier!: string;

  @Field(() => DeliveryStatus)
  status!: DeliveryStatus;

  @Field(() => String, {
    nullable: true,
    description: 'Why the carrier would not take the parcel.',
  })
  failureReason!: string | null;

  @Field(() => DeliveryAddress)
  address!: DeliveryAddress;

  @Field()
  createdAt!: Date;

  @Field(() => Date, { nullable: true })
  deliveredAt!: Date | null;
}

/** The orders subgraph owns Order; deliveries adds its parcel. */
@ObjectType()
@Directive('@key(fields: "id")')
export class Order {
  @Field(() => ID)
  id!: string;

  @Field(() => Delivery, { nullable: true, description: 'The latest parcel.' })
  delivery!: Delivery | null;
}
