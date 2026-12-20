import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import type { IslandState } from '../../game/island-state';

@Entity('island_states')
export class IslandStateEntity {
  @PrimaryColumn({ name: 'account_id', type: 'uuid' })
  accountId!: string;

  @Column({ name: 'state_version', type: 'integer', default: 0 })
  stateVersion!: number;

  @Column({ name: 'island_level', type: 'smallint', default: 1 })
  islandLevel!: number;

  @Column({ type: 'jsonb' })
  state!: IslandState;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
