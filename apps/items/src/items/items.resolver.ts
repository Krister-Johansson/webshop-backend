import {
  Args,
  ID,
  Int,
  Mutation,
  Parent,
  Query,
  ResolveField,
  ResolveReference,
  Resolver,
} from '@nestjs/graphql';

import { CreateItemInput, Item, UpdateItemInput } from './item.model.js';
import { ItemsService } from './items.service.js';

@Resolver(() => Item)
export class ItemsResolver {
  constructor(private readonly service: ItemsService) {}

  @Query(() => [Item])
  items(@Args('includeInactive', { defaultValue: false }) includeInactive: boolean) {
    return this.service.list(includeInactive);
  }

  @Query(() => Item, { nullable: true })
  item(@Args('id', { type: () => ID }) id: string) {
    return this.service.find(id);
  }

  @Mutation(() => Item)
  createItem(@Args('input') input: CreateItemInput) {
    return this.service.create(input);
  }

  @Mutation(() => Item)
  updateItem(@Args('id', { type: () => ID }) id: string, @Args('input') input: UpdateItemInput) {
    return this.service.update(id, input);
  }

  @Mutation(() => Item, { description: 'Sets how many are on the shelf.' })
  setItemStock(
    @Args('id', { type: () => ID }) id: string,
    @Args('stock', { type: () => Int }) stock: number,
  ) {
    return this.service.setStock(id, Math.max(0, stock));
  }

  @ResolveField(() => Int, { description: 'Units held by placed orders that are not paid yet.' })
  reserved(@Parent() item: Item) {
    return this.service.reserved(item.id);
  }

  @ResolveField(() => Int, { description: 'What a new order can still get: stock minus reserved.' })
  async available(@Parent() item: Item) {
    return Math.max(0, item.stock - (await this.service.reserved(item.id)));
  }

  @ResolveReference()
  resolveReference(reference: { id: string }) {
    return this.service.find(reference.id);
  }
}
