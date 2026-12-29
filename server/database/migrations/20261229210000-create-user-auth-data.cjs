"use strict";

const userRoles = ["customer", "admin"];
const userStatuses = [
  "pending_verification",
  "active",
  "suspended",
  "disabled",
];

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

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await queryInterface.createTable(
        "users",
        {
          id: uuidPrimaryKey(Sequelize),
          email: { type: Sequelize.STRING(255), allowNull: false },
          password_hash: { type: Sequelize.STRING(255), allowNull: false },
          role: {
            type: Sequelize.ENUM(...userRoles),
            allowNull: false,
          },
          status: {
            type: Sequelize.ENUM(...userStatuses),
            allowNull: false,
          },
          email_verified_at: { type: Sequelize.DATE, allowNull: true },
          password_changed_at: { type: Sequelize.DATE, allowNull: true },
          last_login_at: { type: Sequelize.DATE, allowNull: true },
          failed_login_attempts: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          locked_until: { type: Sequelize.DATE, allowNull: true },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "user_profiles",
        {
          id: uuidPrimaryKey(Sequelize),
          user_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "users", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
          },
          full_name: { type: Sequelize.STRING(180), allowNull: false },
          phone_number: { type: Sequelize.STRING(50), allowNull: true },
          avatar_url: { type: Sequelize.TEXT, allowNull: true },
          cloudinary_public_id: {
            type: Sequelize.STRING(255),
            allowNull: true,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "refresh_tokens",
        {
          id: uuidPrimaryKey(Sequelize),
          user_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "users", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
          },
          token_hash: { type: Sequelize.STRING(64), allowNull: false },
          family_id: { type: Sequelize.UUID, allowNull: false },
          expires_at: { type: Sequelize.DATE, allowNull: false },
          revoked_at: { type: Sequelize.DATE, allowNull: true },
          replaced_by_token_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "refresh_tokens", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "SET NULL",
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.sequelize.query(
        `CREATE UNIQUE INDEX "users_email_lower_uq"
         ON "users" (LOWER("email"))`,
        { transaction },
      );
      await queryInterface.addIndex("user_profiles", ["user_id"], {
        name: "user_profiles_user_id_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex("refresh_tokens", ["token_hash"], {
        name: "refresh_tokens_token_hash_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex("refresh_tokens", ["user_id"], {
        name: "refresh_tokens_user_id_idx",
        transaction,
      });
      await queryInterface.addIndex("refresh_tokens", ["family_id"], {
        name: "refresh_tokens_family_id_idx",
        transaction,
      });
      await queryInterface.addIndex("refresh_tokens", ["expires_at"], {
        name: "refresh_tokens_expires_at_idx",
        transaction,
      });
      await queryInterface.addIndex("refresh_tokens", ["revoked_at"], {
        name: "refresh_tokens_revoked_at_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "refresh_tokens",
        ["replaced_by_token_id"],
        { name: "refresh_tokens_replaced_by_token_id_idx", transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "users"
         ADD CONSTRAINT "users_email_nonempty"
         CHECK (length(btrim("email")) > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "users"
         ADD CONSTRAINT "users_password_hash_bcrypt"
         CHECK (
           "password_hash" ~ '^\\$2[ab]\\$[0-9]{2}\\$[./A-Za-z0-9]{53}$'
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "users"
         ADD CONSTRAINT "users_failed_login_attempts_nonnegative"
         CHECK ("failed_login_attempts" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "user_profiles"
         ADD CONSTRAINT "user_profiles_full_name_nonempty"
         CHECK (length(btrim("full_name")) > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "refresh_tokens"
         ADD CONSTRAINT "refresh_tokens_hash_sha256_hex"
         CHECK ("token_hash" ~ '^[0-9a-f]{64}$')`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "refresh_tokens"
         ADD CONSTRAINT "refresh_tokens_expiry_after_creation"
         CHECK ("expires_at" > "created_at")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "refresh_tokens"
         ADD CONSTRAINT "refresh_tokens_revoked_after_creation"
         CHECK ("revoked_at" IS NULL OR "revoked_at" >= "created_at")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "refresh_tokens"
         ADD CONSTRAINT "refresh_tokens_cannot_replace_self"
         CHECK (
           "replaced_by_token_id" IS NULL
           OR "replaced_by_token_id" <> "id"
         )`,
        { transaction },
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await queryInterface.dropTable("refresh_tokens", { transaction });
      await queryInterface.dropTable("user_profiles", { transaction });
      await queryInterface.dropTable("users", { transaction });

      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_users_status"',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_users_role"',
        { transaction },
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
