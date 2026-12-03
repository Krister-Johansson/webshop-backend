import { Module } from '@nestjs/common';

import { DeliveriesResolver, OrderDeliveryResolver } from './deliveries.resolver.js';
import { DeliveriesService } from './deliveries.service.js';

@Module({ providers: [DeliveriesResolver, OrderDeliveryResolver, DeliveriesService] })
export class DeliveriesModule {}
