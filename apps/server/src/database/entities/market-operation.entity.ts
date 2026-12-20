import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('market_operations')
export class MarketOperationEntity {
  @PrimaryColumn({ name: 'account_id', type: 'uuid' })
  accountId!: string;

  @PrimaryColumn({ name: 'request_id', type: 'uuid' })
  requestId!: string;

  @Column({ type: 'text' })
  fingerprint!: string;

  @Column({ type: 'jsonb' })
  result!: { listingId: string | null; status: string };
}
