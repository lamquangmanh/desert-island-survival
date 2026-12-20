import { CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('account_mutes')
export class AccountMuteEntity {
  @PrimaryColumn({ name: 'muter_id', type: 'uuid' })
  muterId!: string;

  @PrimaryColumn({ name: 'muted_id', type: 'uuid' })
  mutedId!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
