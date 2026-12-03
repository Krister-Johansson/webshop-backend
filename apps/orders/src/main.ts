import 'reflect-metadata';

import { bootstrap } from '@webshop/service-kit';

import { AppModule } from './app.module.js';

await bootstrap(AppModule, { name: 'orders', port: 4002 });
