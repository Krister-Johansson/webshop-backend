import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString:
      process.env.DATABASE_URL ?? 'postgresql://postgres:docker@localhost:5436/items',
  }),
});

const id = (n: number) => `4b1e2c3d-0000-4000-8000-${String(n).padStart(12, '0')}`;

/**
 * The demo catalog, with fixed IDs so tests and links can name an item. The expedition tent costs
 * more than the payments service's limit, so an order with it shows a failed payment. Each item's
 * photo is in the frontend at /images/items/<sku in lower case>.jpg.
 */
const items = [
  {
    id: id(1),
    sku: 'MUG-001',
    name: 'Enamel mug',
    description:
      'Enamel steel mug with a rolled steel rim. Light, hard to break and fine over a camp stove. 350 ml.',
    priceCents: 14900,
    stock: 40,
  },
  {
    id: id(2),
    sku: 'BTL-002',
    name: 'Steel water bottle',
    description:
      'Double-walled stainless steel. Keeps drinks cold for 24 hours and hot for 12. 750 ml.',
    priceCents: 29900,
    stock: 25,
  },
  {
    id: id(3),
    sku: 'HAT-003',
    name: 'Wool beanie',
    description: 'Ribbed merino wool beanie that stays warm when damp. One size.',
    priceCents: 24900,
    stock: 30,
  },
  {
    id: id(4),
    sku: 'SCK-004',
    name: 'Hiking socks',
    description:
      'Three pairs of cushioned wool-blend socks for long days on the trail. Sizes 39 to 42.',
    priceCents: 17900,
    stock: 60,
  },
  {
    id: id(5),
    sku: 'LMP-005',
    name: 'Head lamp',
    description: '300 lumen head lamp with a red night mode. Charges over USB-C.',
    priceCents: 44900,
    stock: 15,
  },
  {
    id: id(6),
    sku: 'KNF-006',
    name: 'Folding knife',
    description: 'Stainless steel blade with a liner lock and an oak handle.',
    priceCents: 39900,
    stock: 12,
  },
  {
    id: id(7),
    sku: 'BAG-007',
    name: 'Day pack 20 l',
    description: 'Water-repellent 20 litre pack with a padded back panel and a laptop sleeve.',
    priceCents: 89900,
    stock: 10,
  },
  {
    id: id(8),
    sku: 'JKT-008',
    name: 'Rain jacket',
    description:
      'Light waterproof shell with taped seams and an adjustable hood. Packs into its own pocket.',
    priceCents: 149900,
    stock: 8,
  },
  {
    id: id(9),
    sku: 'STV-009',
    name: 'Camp stove',
    description:
      'Compact gas stove with a piezo igniter. Boils a litre of water in about four minutes.',
    priceCents: 59900,
    stock: 6,
  },
  {
    id: id(10),
    sku: 'SLP-010',
    name: 'Sleeping bag',
    description: 'Mummy sleeping bag with a synthetic fill. Comfort temperature -5 °C.',
    priceCents: 249900,
    stock: 5,
  },
  {
    id: id(11),
    sku: 'MAP-011',
    name: 'Trail map set',
    description:
      'Five waterproof 1:50 000 maps of the west coast trails, with a baseplate compass.',
    priceCents: 19900,
    stock: 2,
  },
  {
    id: id(12),
    sku: 'TNT-012',
    name: 'Expedition tent',
    description: 'Four-season dome tent for two, with a vestibule for packs and boots.',
    priceCents: 1299500,
    stock: 3,
  },
];

for (const item of items) {
  const row = { ...item, imageUrl: `/images/items/${item.sku.toLowerCase()}.jpg` };
  await prisma.item.upsert({ where: { id: item.id }, create: row, update: row });
}
console.log(`Seeded ${items.length} items`);
await prisma.$disconnect();
