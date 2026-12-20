import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DatabaseHealthService } from './database-health.service';

@Controller()
export class AppController {
  constructor(private readonly databaseHealth: DatabaseHealthService) {}

  @Get()
  getRoot(): { service: string; status: string } {
    return { service: 'island-survival-api', status: 'ok' };
  }

  @Get('health')
  async getHealth(): Promise<{
    service: string;
    status: string;
    database: { status: string };
  }> {
    return {
      service: 'island-survival-api',
      status: 'ok',
      database: { status: await this.databaseHealth.getStatus() },
    };
  }

  @Get('health/live')
  getLiveness(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  async getReadiness(
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ status: string; database: { status: string } }> {
    const databaseStatus = await this.databaseHealth.getStatus();
    const ready = databaseStatus === 'ready';
    response.status(ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return {
      status: ready ? 'ready' : 'not_ready',
      database: { status: databaseStatus },
    };
  }

  @Get('health/ready')
  async getDetailedReadiness(
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ status: string; database: { status: string } }> {
    return this.getReadiness(response);
  }
}
