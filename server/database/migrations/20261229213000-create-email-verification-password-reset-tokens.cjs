"use strict";

const timestampColumns = (Sequelize) => ({
  created_at: {
    type: Sequelize.DATE,
    allowNull: false,
    defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
  },
  updated_at: {
    type: Sequelize.DATE,
    allowNull: false,
    defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
  },
});

const uuidPrimaryKey = (Sequelize) => ({
  type: Sequelize.UUID,
  allowNull: false,
  primaryKey: true,
  defaultValue: Sequelize.literal("gen_random_uuid()"),
});

const tokenColumns = (Sequelize) => ({
  id: uuidPrimaryKey(Sequelize),
  user_id: {
    type: Sequelize.UUID,
    allowNull: false,
    references: { model: "users", key: "id" },
    onUpdate: "CASCADE",
    onDelete: "CASCADE",
  },
  token_hash: { type: Sequelize.STRING(64), allowNull: false },
  expires_at: { type: Sequelize.DATE, allowNull: false },
  used_at: { type: Sequelize.DATE, allowNull: true },
  ...timestampColumns(Sequelize),
});

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await queryInterface.createTable(
        "email_verification_tokens",
        tokenColumns(Sequelize),
        { transaction },
      );
      await queryInterface.createTable(
        "password_reset_tokens",
        tokenColumns(Sequelize),
        { transaction },
      );

      for (const tableName of [
        "email_verification_tokens",
        "password_reset_tokens",
      ]) {
        await queryInterface.addIndex(tableName, ["token_hash"], {
          name: `${tableName}_token_hash_uq`,
          unique: true,
          transaction,
        });
        await queryInterface.addIndex(tableName, ["user_id"], {
          name: `${tableName}_user_id_idx`,
          transaction,
        });
        await queryInterface.addIndex(tableName, ["expires_at"], {
          name: `${tableName}_expires_at_idx`,
          transaction,
        });
        await queryInterface.addIndex(tableName, ["user_id"], {
          name: `${tableName}_one_unused_per_user_uq`,
          unique: true,
          where: { used_at: null },
          transaction,
        });
        await queryInterface.sequelize.query(
          `ALTER TABLE "${tableName}"
           ADD CONSTRAINT "${tableName}_token_hash_sha256_hex"
           CHECK ("token_hash" ~ '^[0-9a-f]{64}$')`,
          { transaction },
        );
        await queryInterface.sequelize.query(
          `ALTER TABLE "${tableName}"
           ADD CONSTRAINT "${tableName}_expiry_after_creation"
           CHECK ("expires_at" > "created_at")`,
          { transaction },
        );
        await queryInterface.sequelize.query(
          `ALTER TABLE "${tableName}"
           ADD CONSTRAINT "${tableName}_used_after_creation"
           CHECK ("used_at" IS NULL OR "used_at" >= "created_at")`,
          { transaction },
        );
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await queryInterface.dropTable("password_reset_tokens", { transaction });
      await queryInterface.dropTable("email_verification_tokens", {
        transaction,
      });

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
