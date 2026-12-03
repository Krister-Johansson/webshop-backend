import { Module } from '@nestjs/common';

import { CustomerOrdersResolver, OrdersResolver } from './orders.resolver.js';
import { OrdersService } from './orders.service.js';

@Module({ providers: [OrdersResolver, CustomerOrdersResolver, OrdersService] })
export class OrdersModule {}
