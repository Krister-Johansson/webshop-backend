import { Module } from '@nestjs/common';

import { OrderPaymentsResolver, PaymentsResolver } from './payments.resolver.js';
import { PaymentsService } from './payments.service.js';

@Module({ providers: [PaymentsResolver, OrderPaymentsResolver, PaymentsService] })
export class PaymentsModule {}
