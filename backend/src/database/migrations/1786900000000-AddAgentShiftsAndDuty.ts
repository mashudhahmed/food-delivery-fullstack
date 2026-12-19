import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAgentShiftsAndDuty1786900000000 implements MigrationInterface {
  name = 'AddAgentShiftsAndDuty1786900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "isOnDuty" boolean NOT NULL DEFAULT false
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "agent_shifts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "agentId" uuid NOT NULL,
        "date" character varying(10) NOT NULL,
        "startTime" character varying(5) NOT NULL,
        "endTime" character varying(5) NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'active',
        "note" character varying(200),
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_agent_shifts_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_agent_shifts_agentId" FOREIGN KEY ("agentId") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_agent_shifts_agentId_date"
      ON "agent_shifts" ("agentId", "date")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_agent_shifts_agentId_date"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "agent_shifts"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "isOnDuty"`);
  }
}
