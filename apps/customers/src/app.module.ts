import { Module } from '@nestjs/common';
import { subgraphModule } from '@webshop/service-kit';

import { CustomersModule } from './customers/customers.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({ imports: [PrismaModule, subgraphModule(), CustomersModule] })
export class AppModule {}
