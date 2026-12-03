import {
  Directive,
  Field,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsInt, IsNotEmpty, Min, ValidateNested } from 'class-validator';

export enum OrderStatus {
  PLACED = 'PLACED',
  ACCEPTED = 'ACCEPTED',
  PAYMENT_RESERVED = 'PAYMENT_RESERVED',
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  DELIVERY_FAILED = 'DELIVERY_FAILED',
  CANCELLED = 'CANCELLED',
  REFUNDED = 'REFUNDED',
}
registerEnumType(OrderStatus, {
  name: 'OrderStatus',
  description:
    'PLACED waits for the admin. ACCEPTED waits for payments to reserve the money. PAYMENT_RESERVED waits for a parcel. SHIPPED has a tracking number; payments then captures the money. PAYMENT_FAILED and DELIVERY_FAILED wait for the admin.',
});

export enum LineStatus {
  ACTIVE = 'ACTIVE',
  OUT_OF_STOCK = 'OUT_OF_STOCK',
  REFUND_PENDING = 'REFUND_PENDING',
  REFUNDED = 'REFUNDED',
}
registerEnumType(LineStatus, { name: 'OrderLineStatus' });

export enum OrderAction {
  ACCEPT = 'ACCEPT',
  CANCEL = 'CANCEL',
  REFUND = 'REFUND',
}
registerEnumType(OrderAction, {
  name: 'OrderAction',
  description: 'What the admin can do with the order now.',
});

export enum LineAction {
  MARK_OUT_OF_STOCK = 'MARK_OUT_OF_STOCK',
  REFUND = 'REFUND',
}
registerEnumType(LineAction, {
  name: 'OrderLineAction',
  description: 'What the admin can do with the line now.',
});

/** The items subgraph owns Item; orders only points at it. */
@ObjectType()
@Directive('@key(fields: "id", resolvable: false)')
export class Item {
  @Field(() => ID)
  id!: string;
}

@ObjectType()
export class ShippingAddress {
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
export class OrderLine {
  @Field(() => ID)
  id!: string;

  @Field(() => ID)
  itemId!: string;

  @Field(() => Item, {
    description: 'The catalog item, with its current stock, from the items subgraph.',
  })
  item!: Item;

  @Field({ description: 'The item name when the order was placed.' })
  name!: string;

  @Field()
  sku!: string;

  @Field(() => Int)
  unitPriceCents!: number;

  @Field(() => Int)
  quantity!: number;

  @Field(() => Int)
  totalCents!: number;

  @Field(() => LineStatus)
  status!: LineStatus;

  @Field(() => [LineAction])
  allowedActions!: LineAction[];
}

@ObjectType()
export class OrderHistoryEntry {
  @Field(() => ID)
  id!: string;

  @Field({ description: 'The event or action, such as OrderPlaced or PaymentCompleted.' })
  type!: string;

  @Field()
  note!: string;

  @Field()
  at!: Date;
}

@ObjectType()
@Directive('@key(fields: "id")')
export class Order {
  @Field(() => ID)
  id!: string;

  @Field({ description: 'The number people use, such as WS-1001.' })
  number!: string;

  @Field(() => ID)
  customerId!: string;

  @Field(() => OrderStatus)
  status!: OrderStatus;

  @Field(() => [OrderLine])
  lines!: OrderLine[];

  @Field(() => Int, { description: 'What the customer pays: the active lines.' })
  totalCents!: number;

  @Field(() => Int, { description: 'What has been paid back.' })
  refundedCents!: number;

  @Field(() => ShippingAddress)
  shippingAddress!: ShippingAddress;

  @Field(() => String, { nullable: true })
  trackingNumber!: string | null;

  @Field(() => String, { nullable: true })
  carrier!: string | null;

  @Field({ description: 'Payments has taken the reserved money, so lines can be refunded.' })
  paymentCaptured!: boolean;

  @Field(() => String, {
    nullable: true,
    description: 'Why the last payment or delivery failed.',
  })
  failureReason!: string | null;

  @Field(() => [OrderHistoryEntry])
  history!: OrderHistoryEntry[];

  @Field(() => [OrderAction])
  allowedActions!: OrderAction[];

  @Field()
  createdAt!: Date;

  @Field()
  updatedAt!: Date;
}

/** The customers subgraph owns Customer; orders adds the customer's orders. */
@ObjectType()
@Directive('@key(fields: "id")')
export class Customer {
  @Field(() => ID)
  id!: string;

  @Field(() => [Order])
  orders!: Order[];
}

@InputType()
export class OrderLineInput {
  @Field(() => ID)
  @IsNotEmpty()
  itemId!: string;

  @Field(() => Int)
  @IsInt()
  @Min(1)
  quantity!: number;
}

@InputType()
export class ShippingAddressInput {
  @Field()
  @IsNotEmpty()
  name!: string;

  @Field()
  @IsNotEmpty()
  street!: string;

  @Field()
  @IsNotEmpty()
  postalCode!: string;

  @Field()
  @IsNotEmpty()
  city!: string;

  @Field({ defaultValue: 'SE' })
  @IsNotEmpty()
  country!: string;
}

@InputType()
export class PlaceOrderInput {
  @Field(() => ID)
  @IsNotEmpty()
  customerId!: string;

  @Field(() => [OrderLineInput])
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OrderLineInput)
  lines!: OrderLineInput[];

  @Field(() => ShippingAddressInput)
  @ValidateNested()
  @Type(() => ShippingAddressInput)
  shippingAddress!: ShippingAddressInput;
}
