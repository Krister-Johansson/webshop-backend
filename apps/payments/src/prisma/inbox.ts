import { Injectable } from '@nestjs/common';
import type { Inbox } from '@webshop/events';

import { PrismaService } from './prisma.service.js';

/** The events this service has handled, in its own database. */
@Injectable()
export class PrismaInbox implements Inbox {
  constructor(private readonly prisma: PrismaService) {}

  async claim(eventId: string, type: string): Promise<boolean> {
    try {
      await this.prisma.processedEvent.create({ data: { id: eventId, type } });
      return true;
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') return false;
      throw error;
    }
  }

  async release(eventId: string): Promise<void> {
    await this.prisma.processedEvent.deleteMany({ where: { id: eventId } });
  }
}
