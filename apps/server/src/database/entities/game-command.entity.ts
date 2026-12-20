import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { GameSnapshot } from '../../game/island-state';

@Entity('game_commands')
@Index('game_commands_account_request_uq', ['accountId', 'requestId'], {
  unique: true,
})
export class GameCommandEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId!: string;

  @Column({ name: 'request_id', type: 'varchar', length: 80 })
  requestId!: string;

  @Column({ type: 'jsonb' })
  result!: GameSnapshot;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
