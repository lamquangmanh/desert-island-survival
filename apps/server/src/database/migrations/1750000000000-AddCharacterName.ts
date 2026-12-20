import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCharacterName1750000000000 implements MigrationInterface {
  name = 'AddCharacterName1750000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "accounts" ADD COLUMN "character_name" varchar(32)',
    );
    await queryRunner.query(
      'UPDATE "accounts" SET "character_name" = "username"',
    );
    await queryRunner.query(
      'ALTER TABLE "accounts" ALTER COLUMN "character_name" SET NOT NULL',
    );
    await queryRunner.query(`
      ALTER TABLE "accounts"
      ADD CONSTRAINT "accounts_character_name_length_ck"
      CHECK (char_length(btrim("character_name")) BETWEEN 2 AND 32)
    `);
    await queryRunner.query(`
      UPDATE "island_states"
      SET "state" = jsonb_set("state", '{profile,gender}', '"female"'::jsonb)
      WHERE "state" #>> '{profile,gender}' = 'other'
    `);
    await queryRunner.query(`
      UPDATE "island_states"
      SET "state" = jsonb_set(
        "state",
        '{quests}',
        COALESCE("state"->'quests', '{}'::jsonb) || '{
          "Q06":{"status":"AVAILABLE","objectiveStep":0,"data":{}},
          "Q07":{"status":"AVAILABLE","objectiveStep":0,"data":{}},
          "Q08":{"status":"AVAILABLE","objectiveStep":0,"data":{}},
          "Q09":{"status":"AVAILABLE","objectiveStep":0,"data":{}},
          "Q10":{"status":"AVAILABLE","objectiveStep":0,"data":{}}
        }'::jsonb
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "accounts" DROP CONSTRAINT "accounts_character_name_length_ck"',
    );
    await queryRunner.query(
      'ALTER TABLE "accounts" DROP COLUMN "character_name"',
    );
  }
}
