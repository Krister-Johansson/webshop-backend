import { Directive, Field, ID, InputType, ObjectType } from '@nestjs/graphql';
import { IsEmail, IsNotEmpty, Length } from 'class-validator';

@ObjectType({
  description: 'Someone who buys in the shop. There is no sign-in; the shop picks one.',
})
@Directive('@key(fields: "id")')
export class Customer {
  @Field(() => ID)
  id!: string;

  @Field()
  name!: string;

  @Field()
  email!: string;

  @Field()
  street!: string;

  @Field()
  postalCode!: string;

  @Field()
  city!: string;

  @Field()
  country!: string;

  @Field()
  createdAt!: Date;
}

@InputType()
export class CreateCustomerInput {
  @Field()
  @IsNotEmpty()
  name!: string;

  @Field()
  @IsEmail()
  email!: string;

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
  @Length(2, 2)
  country!: string;
}
