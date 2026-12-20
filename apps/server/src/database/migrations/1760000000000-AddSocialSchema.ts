import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSocialSchema1760000000000 implements MigrationInterface {
  name = 'AddSocialSchema1760000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "friendships" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "requester_id" uuid NOT NULL,
        "addressee_id" uuid NOT NULL,
        "status" varchar(16) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "responded_at" timestamptz,
        CONSTRAINT "friendships_pk" PRIMARY KEY ("id"),
        CONSTRAINT "friendships_status_ck" CHECK ("status" IN ('pending', 'accepted')),
        CONSTRAINT "friendships_not_self_ck" CHECK ("requester_id" <> "addressee_id"),
        CONSTRAINT "friendships_requester_fk"
          FOREIGN KEY ("requester_id") REFERENCES "accounts"("id") ON DELETE CASCADE,
        CONSTRAINT "friendships_addressee_fk"
          FOREIGN KEY ("addressee_id") REFERENCES "accounts"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "friendships_pair_uq" ON "friendships" (
        LEAST("requester_id", "addressee_id"),
        GREATEST("requester_id", "addressee_id")
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "friendships_addressee_idx" ON "friendships" ("addressee_id")',
    );
    await queryRunner.query(`
      CREATE TABLE "account_blocks" (
        "blocker_id" uuid NOT NULL,
        "blocked_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "account_blocks_pk" PRIMARY KEY ("blocker_id", "blocked_id"),
        CONSTRAINT "account_blocks_not_self_ck" CHECK ("blocker_id" <> "blocked_id"),
        CONSTRAINT "account_blocks_blocker_fk"
          FOREIGN KEY ("blocker_id") REFERENCES "accounts"("id") ON DELETE CASCADE,
        CONSTRAINT "account_blocks_blocked_fk"
          FOREIGN KEY ("blocked_id") REFERENCES "accounts"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "account_blocks_blocked_idx" ON "account_blocks" ("blocked_id")',
    );
    await queryRunner.query(`
      CREATE TABLE "account_mutes" (
        "muter_id" uuid NOT NULL,
        "muted_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "account_mutes_pk" PRIMARY KEY ("muter_id", "muted_id"),
        CONSTRAINT "account_mutes_not_self_ck" CHECK ("muter_id" <> "muted_id"),
        CONSTRAINT "account_mutes_muter_fk"
          FOREIGN KEY ("muter_id") REFERENCES "accounts"("id") ON DELETE CASCADE,
        CONSTRAINT "account_mutes_muted_fk"
          FOREIGN KEY ("muted_id") REFERENCES "accounts"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "account_mutes_muted_idx" ON "account_mutes" ("muted_id")',
    );
    await queryRunner.query(`
      CREATE TABLE "chat_messages" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "channel" varchar(16) NOT NULL,
        "sender_id" uuid NOT NULL,
        "recipient_id" uuid,
        "body" varchar(280) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "hidden_at" timestamptz,
        CONSTRAINT "chat_messages_pk" PRIMARY KEY ("id"),
        CONSTRAINT "chat_messages_channel_ck" CHECK (
          ("channel" = 'world' AND "recipient_id" IS NULL) OR
          ("channel" = 'direct' AND "recipient_id" IS NOT NULL)
        ),
        CONSTRAINT "chat_messages_body_ck" CHECK (char_length("body") BETWEEN 1 AND 280),
        CONSTRAINT "chat_messages_sender_fk"
          FOREIGN KEY ("sender_id") REFERENCES "accounts"("id") ON DELETE CASCADE,
        CONSTRAINT "chat_messages_recipient_fk"
          FOREIGN KEY ("recipient_id") REFERENCES "accounts"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "chat_messages_world_idx" ON "chat_messages" ("created_at" DESC) WHERE "channel" = \'world\'',
    );
    await queryRunner.query(
      'CREATE INDEX "chat_messages_direct_idx" ON "chat_messages" ("sender_id", "recipient_id", "created_at" DESC) WHERE "channel" = \'direct\'',
    );
    await queryRunner.query(`
      CREATE TABLE "player_reports" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "reporter_id" uuid NOT NULL,
        "reported_account_id" uuid NOT NULL,
        "message_id" uuid,
        "reason" varchar(32) NOT NULL,
        "details" varchar(500),
        "status" varchar(16) NOT NULL DEFAULT 'open',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "player_reports_pk" PRIMARY KEY ("id"),
        CONSTRAINT "player_reports_reason_ck"
          CHECK ("reason" IN ('spam', 'harassment', 'inappropriate', 'other')),
        CONSTRAINT "player_reports_not_self_ck" CHECK ("reporter_id" <> "reported_account_id"),
        CONSTRAINT "player_reports_reporter_fk"
          FOREIGN KEY ("reporter_id") REFERENCES "accounts"("id") ON DELETE CASCADE,
        CONSTRAINT "player_reports_reported_fk"
          FOREIGN KEY ("reported_account_id") REFERENCES "accounts"("id") ON DELETE CASCADE,
        CONSTRAINT "player_reports_message_fk"
          FOREIGN KEY ("message_id") REFERENCES "chat_messages"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      'CREATE UNIQUE INDEX "player_reports_message_uq" ON "player_reports" ("reporter_id", "message_id") WHERE "message_id" IS NOT NULL',
    );
    await queryRunner.query(`
      CREATE TABLE "audit_events" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "event_type" varchar(64) NOT NULL,
        "actor_account_id" uuid,
        "subject_account_id" uuid,
        "details" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "audit_events_pk" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "audit_events_type_created_idx" ON "audit_events" ("event_type", "created_at" DESC)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "audit_events"');
    await queryRunner.query('DROP TABLE "player_reports"');
    await queryRunner.query('DROP TABLE "chat_messages"');
    await queryRunner.query('DROP TABLE "account_mutes"');
    await queryRunner.query('DROP TABLE "account_blocks"');
    await queryRunner.query('DROP TABLE "friendships"');
  }
}
