import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderPaymentFields1787000000000 implements MigrationInterface {
  name = 'AddOrderPaymentFields1787000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "orders_paymentstatus_enum" AS ENUM ('pending', 'paid', 'failed', 'refunded');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD COLUMN IF NOT EXISTS "paymentStatus" "orders_paymentstatus_enum" NOT NULL DEFAULT 'pending'
    `);

    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD COLUMN IF NOT EXISTS "paymentTransactionId" character varying(120)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "paymentTransactionId"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "paymentStatus"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "orders_paymentstatus_enum"`);
  }
}
