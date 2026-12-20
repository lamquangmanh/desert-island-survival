import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository } from 'typeorm';
import { AuditEventEntity } from '../database/entities/audit-event.entity';

export interface AuditInput {
  actorAccountId?: string | null;
  subjectAccountId?: string | null;
  details?: Record<string, unknown>;
}

/** Append-only moderation/audit trail. Never store message bodies or secrets. */
@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditEventEntity)
    private readonly events: Repository<AuditEventEntity>,
  ) {}

  async record(
    eventType: string,
    input: AuditInput,
    manager?: EntityManager,
  ): Promise<void> {
    const repository = manager
      ? manager.getRepository(AuditEventEntity)
      : this.events;
    await repository.save(
      repository.create({
        eventType,
        actorAccountId: input.actorAccountId ?? null,
        subjectAccountId: input.subjectAccountId ?? null,
        details: input.details ?? {},
      }),
    );
  }
}
