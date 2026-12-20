import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMarket1770000000000 implements MigrationInterface {
  name = 'AddMarket1770000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "market_listings" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "seller_id" uuid NOT NULL REFERENCES "accounts"("id") ON DELETE CASCADE,
        "buyer_id" uuid REFERENCES "accounts"("id") ON DELETE RESTRICT,
        "item" varchar(40) NOT NULL,
        "quantity" integer NOT NULL CHECK ("quantity" BETWEEN 1 AND 9999),
        "price" integer NOT NULL CHECK ("price" BETWEEN 1 AND 1000000000),
        "status" varchar(20) NOT NULL CHECK ("status" IN ('active', 'sold', 'cancelled', 'expired', 'cancel_pending', 'expired_pending')),
        "expires_at" timestamptz NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CHECK ("buyer_id" IS NULL OR "buyer_id" <> "seller_id")
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "market_active_idx" ON "market_listings" ("expires_at") WHERE "status" = \'active\'',
    );
    await queryRunner.query(
      'CREATE INDEX "market_seller_idx" ON "market_listings" ("seller_id", "created_at" DESC)',
    );
    await queryRunner.query(`
      CREATE TABLE "market_operations" (
        "account_id" uuid NOT NULL REFERENCES "accounts"("id") ON DELETE CASCADE,
        "request_id" uuid NOT NULL,
        "fingerprint" text NOT NULL,
        "result" jsonb NOT NULL,
        PRIMARY KEY ("account_id", "request_id")
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "market_operations"');
    await queryRunner.query('DROP TABLE "market_listings"');
  }
}
