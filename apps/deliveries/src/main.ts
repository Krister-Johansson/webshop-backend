import 'reflect-metadata';

import { bootstrap } from '@webshop/service-kit';

import { AppModule } from './app.module.js';

await bootstrap(AppModule, { name: 'deliveries', port: 4005 });
