import { Args, ID, Mutation, Query, ResolveReference, Resolver } from '@nestjs/graphql';

import { CreateCustomerInput, Customer } from './customer.model.js';
import { CustomersService } from './customers.service.js';

@Resolver(() => Customer)
export class CustomersResolver {
  constructor(private readonly service: CustomersService) {}

  @Query(() => [Customer])
  customers() {
    return this.service.list();
  }

  @Query(() => Customer, { nullable: true })
  customer(@Args('id', { type: () => ID }) id: string) {
    return this.service.find(id);
  }

  @Mutation(() => Customer)
  createCustomer(@Args('input') input: CreateCustomerInput) {
    return this.service.create(input);
  }

  @ResolveReference()
  resolveReference(reference: { id: string }) {
    return this.service.find(reference.id);
  }
}
