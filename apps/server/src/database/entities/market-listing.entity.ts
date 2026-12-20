import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type MarketListingStatus =
  | 'active'
  | 'sold'
  | 'cancelled'
  | 'expired'
  | 'cancel_pending'
  | 'expired_pending';

@Entity('market_listings')
export class MarketListingEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'seller_id', type: 'uuid' })
  sellerId!: string;

  @Column({ name: 'buyer_id', type: 'uuid', nullable: true })
  buyerId!: string | null;

  @Column({ type: 'varchar', length: 40 })
  item!: string;

  @Column({ type: 'integer' })
  quantity!: number;

  @Column({ type: 'integer' })
  price!: number;

  @Column({ type: 'varchar', length: 20 })
  status!: MarketListingStatus;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
