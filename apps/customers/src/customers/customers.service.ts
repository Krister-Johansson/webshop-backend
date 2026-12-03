import { ConflictException, Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateCustomerInput } from './customer.model.js';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.customer.findMany({ orderBy: { name: 'asc' } });
  }

  find(id: string) {
    return this.prisma.customer.findUnique({ where: { id } });
  }

  async create(input: CreateCustomerInput) {
    const email = input.email.trim().toLowerCase();
    if (await this.prisma.customer.findUnique({ where: { email } })) {
      throw new ConflictException(`A customer with the email ${email} already exists`);
    }
    return this.prisma.customer.create({
      data: { ...input, email, country: input.country.toUpperCase() },
    });
  }
}
