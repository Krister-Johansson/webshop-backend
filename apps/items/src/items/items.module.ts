import { Module } from '@nestjs/common';

import { ItemsResolver } from './items.resolver.js';
import { ItemsService } from './items.service.js';

@Module({ providers: [ItemsResolver, ItemsService] })
export class ItemsModule {}
