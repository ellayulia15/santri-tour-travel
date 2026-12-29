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

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await queryInterface.createTable(
        "meal_types",
        {
          id: uuidPrimaryKey(Sequelize),
          code: { type: Sequelize.STRING(80), allowNull: false },
          name: { type: Sequelize.STRING(150), allowNull: false },
          description: { type: Sequelize.TEXT, allowNull: true },
          default_servings_per_day: {
            type: Sequelize.DECIMAL(8, 3),
            allowNull: true,
          },
          is_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "participant_meal_rates",
        {
          id: uuidPrimaryKey(Sequelize),
          meal_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "meal_types", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          price_per_serving: {
            type: Sequelize.DECIMAL(14, 2),
            allowNull: false,
          },
          effective_from: { type: Sequelize.DATEONLY, allowNull: false },
          effective_to: { type: Sequelize.DATEONLY, allowNull: true },
          notes: { type: Sequelize.TEXT, allowNull: true },
          is_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "crew_meal_rates",
        {
          id: uuidPrimaryKey(Sequelize),
          meal_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "meal_types", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          crew_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "crew_types", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          price_per_serving: {
            type: Sequelize.DECIMAL(14, 2),
            allowNull: false,
          },
          effective_from: { type: Sequelize.DATEONLY, allowNull: false },
          effective_to: { type: Sequelize.DATEONLY, allowNull: true },
          notes: { type: Sequelize.TEXT, allowNull: true },
          is_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.addIndex("meal_types", ["code"], {
        name: "meal_types_code_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex("meal_types", ["name"], {
        name: "meal_types_name_idx",
        transaction,
      });
      await queryInterface.addIndex("meal_types", ["is_active"], {
        name: "meal_types_is_active_idx",
        transaction,
      });

      await queryInterface.addIndex(
        "participant_meal_rates",
        ["meal_type_id"],
        { name: "participant_meal_rates_meal_type_id_idx", transaction },
      );
      await queryInterface.addIndex(
        "participant_meal_rates",
        ["is_active"],
        { name: "participant_meal_rates_is_active_idx", transaction },
      );
      await queryInterface.addIndex(
        "participant_meal_rates",
        ["meal_type_id", "is_active", "effective_from"],
        { name: "participant_meal_rates_lookup_idx", transaction },
      );

      await queryInterface.addIndex("crew_meal_rates", ["meal_type_id"], {
        name: "crew_meal_rates_meal_type_id_idx",
        transaction,
      });
      await queryInterface.addIndex("crew_meal_rates", ["crew_type_id"], {
        name: "crew_meal_rates_crew_type_id_idx",
        transaction,
      });
      await queryInterface.addIndex("crew_meal_rates", ["is_active"], {
        name: "crew_meal_rates_is_active_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "crew_meal_rates",
        ["meal_type_id", "crew_type_id", "is_active", "effective_from"],
        { name: "crew_meal_rates_lookup_idx", transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "meal_types"
         ADD CONSTRAINT "meal_types_default_servings_nonnegative"
         CHECK (
           "default_servings_per_day" IS NULL
           OR "default_servings_per_day" >= 0
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "participant_meal_rates"
         ADD CONSTRAINT "participant_meal_rates_price_nonnegative"
         CHECK ("price_per_serving" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "participant_meal_rates"
         ADD CONSTRAINT "participant_meal_rates_effective_period_valid"
         CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "participant_meal_rates"
         ADD CONSTRAINT "participant_meal_rates_no_overlapping_active_periods"
         EXCLUDE USING gist (
           "meal_type_id" WITH =,
           (daterange("effective_from", "effective_to", '[]')) WITH &&
         )
         WHERE ("is_active" = true)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "crew_meal_rates"
         ADD CONSTRAINT "crew_meal_rates_price_nonnegative"
         CHECK ("price_per_serving" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "crew_meal_rates"
         ADD CONSTRAINT "crew_meal_rates_effective_period_valid"
         CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "crew_meal_rates"
         ADD CONSTRAINT "crew_meal_rates_no_overlapping_active_periods"
         EXCLUDE USING gist (
           "meal_type_id" WITH =,
           "crew_type_id" WITH =,
           (daterange("effective_from", "effective_to", '[]')) WITH &&
         )
         WHERE ("is_active" = true)`,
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
      await queryInterface.dropTable("crew_meal_rates", { transaction });
      await queryInterface.dropTable("participant_meal_rates", {
        transaction,
      });
      await queryInterface.dropTable("meal_types", { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
