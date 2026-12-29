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
        "lodging_types",
        {
          id: uuidPrimaryKey(Sequelize),
          code: { type: Sequelize.STRING(80), allowNull: false },
          name: { type: Sequelize.STRING(150), allowNull: false },
          description: { type: Sequelize.TEXT, allowNull: true },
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
        "lodging_room_types",
        {
          id: uuidPrimaryKey(Sequelize),
          lodging_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "lodging_types", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          code: { type: Sequelize.STRING(80), allowNull: false },
          name: { type: Sequelize.STRING(180), allowNull: false },
          description: { type: Sequelize.TEXT, allowNull: true },
          standard_occupancy: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          max_occupancy: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          is_crew_eligible: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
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
        "lodging_rates",
        {
          id: uuidPrimaryKey(Sequelize),
          lodging_room_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "lodging_room_types", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          price_per_night: {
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
        "lodging_settings",
        {
          id: uuidPrimaryKey(Sequelize),
          key: { type: Sequelize.STRING(120), allowNull: false },
          value: { type: Sequelize.JSONB, allowNull: true },
          description: { type: Sequelize.TEXT, allowNull: true },
          is_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.addIndex("lodging_types", ["code"], {
        name: "lodging_types_code_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex("lodging_types", ["name"], {
        name: "lodging_types_name_idx",
        transaction,
      });
      await queryInterface.addIndex("lodging_types", ["is_active"], {
        name: "lodging_types_is_active_idx",
        transaction,
      });

      await queryInterface.addIndex(
        "lodging_room_types",
        ["lodging_type_id", "code"],
        {
          name: "lodging_room_types_type_code_uq",
          unique: true,
          transaction,
        },
      );
      await queryInterface.addIndex(
        "lodging_room_types",
        ["lodging_type_id"],
        { name: "lodging_room_types_lodging_type_id_idx", transaction },
      );
      await queryInterface.addIndex("lodging_room_types", ["is_active"], {
        name: "lodging_room_types_is_active_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "lodging_room_types",
        ["lodging_type_id", "is_active", "name"],
        { name: "lodging_room_types_lookup_idx", transaction },
      );

      await queryInterface.addIndex("lodging_rates", ["lodging_room_type_id"], {
        name: "lodging_rates_room_type_id_idx",
        transaction,
      });
      await queryInterface.addIndex("lodging_rates", ["is_active"], {
        name: "lodging_rates_is_active_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "lodging_rates",
        ["lodging_room_type_id", "is_active", "effective_from"],
        { name: "lodging_rates_lookup_idx", transaction },
      );

      await queryInterface.addIndex("lodging_settings", ["key"], {
        name: "lodging_settings_key_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex("lodging_settings", ["is_active"], {
        name: "lodging_settings_is_active_idx",
        transaction,
      });

      await queryInterface.sequelize.query(
        `ALTER TABLE "lodging_room_types"
         ADD CONSTRAINT "lodging_room_types_standard_occupancy_positive"
         CHECK ("standard_occupancy" > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "lodging_room_types"
         ADD CONSTRAINT "lodging_room_types_max_occupancy_at_least_standard"
         CHECK ("max_occupancy" >= "standard_occupancy")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "lodging_rates"
         ADD CONSTRAINT "lodging_rates_price_nonnegative"
         CHECK ("price_per_night" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "lodging_rates"
         ADD CONSTRAINT "lodging_rates_effective_period_valid"
         CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "lodging_rates"
         ADD CONSTRAINT "lodging_rates_no_overlapping_active_periods"
         EXCLUDE USING gist (
           "lodging_room_type_id" WITH =,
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
      await queryInterface.dropTable("lodging_settings", { transaction });
      await queryInterface.dropTable("lodging_rates", { transaction });
      await queryInterface.dropTable("lodging_room_types", { transaction });
      await queryInterface.dropTable("lodging_types", { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
