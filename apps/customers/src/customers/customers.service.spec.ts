import { ConflictException } from '@nestjs/common';

import { CustomersService } from './customers.service.js';

describe('CustomersService.create', () => {
  const input = {
    name: 'Ada',
    email: ' Ada@Example.com ',
    street: 'Gatan 1',
    postalCode: '123 45',
    city: 'Lund',
    country: 'se',
  };

  it('stores the email in lower case and the country in upper case', async () => {
    const prisma = {
      customer: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(({ data }) => Promise.resolve({ id: 'c1', ...data })),
      },
    };
    const service = new CustomersService(prisma as never);
    const created = await service.create(input);
    expect(created).toMatchObject({ email: 'ada@example.com', country: 'SE' });
  });

  it('refuses an email that is taken', async () => {
    const prisma = { customer: { findUnique: jest.fn().mockResolvedValue({ id: 'c0' }) } };
    const service = new CustomersService(prisma as never);
    await expect(service.create(input)).rejects.toBeInstanceOf(ConflictException);
  });
});
