import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialGameSchema1710000000000 implements MigrationInterface {
  name = 'InitialGameSchema1710000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "accounts" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "username" varchar(24) NOT NULL,
        "password_hash" varchar(255) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "accounts_pk" PRIMARY KEY ("id"),
        CONSTRAINT "accounts_username_uq" UNIQUE ("username"),
        CONSTRAINT "accounts_username_format_ck"
          CHECK ("username" ~ '^[a-z0-9_]{3,24}$')
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "sessions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "account_id" uuid NOT NULL,
        "token_hash" char(64) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "sessions_pk" PRIMARY KEY ("id"),
        CONSTRAINT "sessions_token_hash_uq" UNIQUE ("token_hash"),
        CONSTRAINT "sessions_account_fk"
          FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "sessions_account_id_idx" ON "sessions" ("account_id")',
    );
    await queryRunner.query(`
      CREATE TABLE "island_states" (
        "account_id" uuid NOT NULL,
        "state_version" integer NOT NULL DEFAULT 0,
        "island_level" smallint NOT NULL DEFAULT 1,
        "state" jsonb NOT NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "island_states_pk" PRIMARY KEY ("account_id"),
        CONSTRAINT "island_states_level_ck" CHECK ("island_level" BETWEEN 1 AND 30),
        CONSTRAINT "island_states_account_fk"
          FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "game_commands" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "account_id" uuid NOT NULL,
        "request_id" varchar(80) NOT NULL,
        "result" jsonb NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "game_commands_pk" PRIMARY KEY ("id"),
        CONSTRAINT "game_commands_account_request_uq" UNIQUE ("account_id", "request_id"),
        CONSTRAINT "game_commands_account_fk"
          FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "game_commands"');
    await queryRunner.query('DROP TABLE "island_states"');
    await queryRunner.query('DROP TABLE "sessions"');
    await queryRunner.query('DROP TABLE "accounts"');
  }
}
