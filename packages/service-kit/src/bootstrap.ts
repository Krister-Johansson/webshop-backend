import { ConsoleLogger, type INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { env, envInt } from './env.js';

export interface BootstrapOptions {
  /** The service name, used in log lines. */
  name: string;
  /** The port when PORT is not set. */
  port: number;
}

/**
 * Starts a service. `LOG_FORMAT=json` writes one JSON object per log line, which log tools and
 * Sandcastle read more easily than the coloured text.
 */
export async function bootstrap(
  module: unknown,
  options: BootstrapOptions,
): Promise<INestApplication> {
  const logger = new ConsoleLogger(options.name, {
    json: env('LOG_FORMAT', 'text') === 'json',
    colors: env('LOG_FORMAT', 'text') !== 'json',
  });
  const app = await NestFactory.create(module as never, { logger, bufferLogs: true });
  app.useLogger(logger);
  app.enableCors();
  app.enableShutdownHooks();
  app.useGlobalPipes(new ValidationPipe({ transform: true }));
  const port = envInt('PORT', options.port);
  await app.listen(port, '0.0.0.0');
  Logger.log(`${options.name} listens on http://localhost:${port}/graphql`, 'Bootstrap');
  return app;
}
