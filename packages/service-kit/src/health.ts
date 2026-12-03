import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';

export const HEALTH_CHECK = Symbol('HEALTH_CHECK');

/** Resolves when the service's dependencies (its database) answer; throws otherwise. */
export type HealthCheck = () => Promise<void>;

@Controller('health')
export class HealthController {
  constructor(@Inject(HEALTH_CHECK) private readonly check: HealthCheck) {}

  @Get()
  async health(): Promise<{ status: 'ok' }> {
    try {
      await this.check();
      return { status: 'ok' };
    } catch (error) {
      throw new ServiceUnavailableException(`Not healthy: ${(error as Error).message}`);
    }
  }
}
