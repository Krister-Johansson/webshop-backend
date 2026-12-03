import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString:
      process.env.DATABASE_URL ?? 'postgresql://postgres:docker@localhost:5436/customers',
  }),
});

/** Demo customers with fixed IDs, so tests and links can name them. */
const customers = [
  {
    id: '6f1d1a52-0b7e-4f1e-9a3c-1b2c3d4e5f01',
    name: 'Astrid Lind',
    email: 'astrid.lind@example.com',
    street: 'Storgatan 1',
    postalCode: '411 01',
    city: 'Göteborg',
    country: 'SE',
  },
  {
    id: '6f1d1a52-0b7e-4f1e-9a3c-1b2c3d4e5f02',
    name: 'Erik Berg',
    email: 'erik.berg@example.com',
    street: 'Kungsgatan 12',
    postalCode: '111 43',
    city: 'Stockholm',
    country: 'SE',
  },
  {
    id: '6f1d1a52-0b7e-4f1e-9a3c-1b2c3d4e5f03',
    name: 'Maja Holm',
    email: 'maja.holm@example.com',
    street: 'Lilla Torg 3',
    postalCode: '211 34',
    city: 'Malmö',
    country: 'SE',
  },
];

for (const customer of customers) {
  await prisma.customer.upsert({ where: { id: customer.id }, create: customer, update: customer });
}
console.log(`Seeded ${customers.length} customers`);
await prisma.$disconnect();
