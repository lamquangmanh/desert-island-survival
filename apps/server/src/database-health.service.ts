import { InjectDataSource } from '@nestjs/typeorm';
import { Injectable, Logger, Optional } from '@nestjs/common';
import type { DataSource } from 'typeorm';

export type DatabaseStatus = 'ready' | 'not_configured' | 'unavailable';

@Injectable()
export class DatabaseHealthService {
  private readonly logger = new Logger(DatabaseHealthService.name);

  constructor(
    @Optional()
    @InjectDataSource()
    private readonly dataSource?: DataSource,
  ) {}

  async getStatus(): Promise<DatabaseStatus> {
    if (!this.dataSource) return 'not_configured';

    try {
      await this.dataSource.query('SELECT 1');
      return 'ready';
    } catch (error) {
      const detail = error instanceof Error ? error.stack : String(error);
      this.logger.error('PostgreSQL readiness query failed.', detail);
      return 'unavailable';
    }
  }
}
