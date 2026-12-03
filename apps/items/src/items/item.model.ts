import { Directive, Field, ID, InputType, Int, ObjectType } from '@nestjs/graphql';
import { IsInt, IsNotEmpty, IsOptional, Min } from 'class-validator';

@ObjectType({ description: 'A product in the catalog.' })
@Directive('@key(fields: "id")')
export class Item {
  @Field(() => ID)
  id!: string;

  @Field()
  sku!: string;

  @Field()
  name!: string;

  @Field()
  description!: string;

  @Field(() => Int, { description: 'Price in öre (1/100 SEK).' })
  priceCents!: number;

  @Field(() => String, { nullable: true })
  imageUrl!: string | null;

  @Field(() => Int, { description: 'On the shelf, reserved units included.' })
  stock!: number;

  @Field()
  active!: boolean;

  @Field()
  updatedAt!: Date;
}

@InputType()
export class CreateItemInput {
  @Field()
  @IsNotEmpty()
  sku!: string;

  @Field()
  @IsNotEmpty()
  name!: string;

  @Field({ defaultValue: '' })
  description!: string;

  @Field(() => Int)
  @IsInt()
  @Min(0)
  priceCents!: number;

  @Field(() => String, { nullable: true })
  @IsOptional()
  imageUrl?: string | null;

  @Field(() => Int, { defaultValue: 0 })
  @IsInt()
  @Min(0)
  stock!: number;
}

@InputType()
export class UpdateItemInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsNotEmpty()
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  description?: string;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  priceCents?: number;

  @Field(() => String, { nullable: true })
  @IsOptional()
  imageUrl?: string | null;

  @Field({ nullable: true })
  @IsOptional()
  active?: boolean;
}
