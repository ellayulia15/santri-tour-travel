"use strict";

const fuelTypes = ["Solar", "Dexlite", "Biosolar", "Pertalite", "Pertamax"];
const rentalModes = ["with_driver", "self_drive"];
const vehicleStatuses = ["available", "maintenance", "inactive"];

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
      await queryInterface.sequelize.query(
        "CREATE EXTENSION IF NOT EXISTS btree_gist",
        { transaction },
      );

      await queryInterface.createTable(
        "vehicle_categories",
        {
          id: uuidPrimaryKey(Sequelize),
          name: { type: Sequelize.STRING(150), allowNull: false },
          slug: { type: Sequelize.STRING(120), allowNull: false, unique: true },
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
        "vehicle_types",
        {
          id: uuidPrimaryKey(Sequelize),
          category_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "vehicle_categories", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          name: { type: Sequelize.STRING(150), allowNull: false },
          slug: { type: Sequelize.STRING(120), allowNull: false, unique: true },
          seat_capacity: { type: Sequelize.INTEGER, allowNull: false },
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
        "vehicles",
        {
          id: uuidPrimaryKey(Sequelize),
          vehicle_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "vehicle_types", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          plate_number: {
            type: Sequelize.STRING(20),
            allowNull: true,
            unique: true,
          },
          vehicle_name: { type: Sequelize.STRING(150), allowNull: true },
          fuel_type: {
            type: Sequelize.ENUM(...fuelTypes),
            allowNull: false,
          },
          km_per_liter: {
            type: Sequelize.DECIMAL(8, 3),
            allowNull: false,
          },
          supports_with_driver: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
          },
          supports_self_drive: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
          },
          status: {
            type: Sequelize.ENUM(...vehicleStatuses),
            allowNull: false,
            defaultValue: "available",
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
        "vehicle_rates",
        {
          id: uuidPrimaryKey(Sequelize),
          vehicle_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "vehicle_types", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          rental_mode: {
            type: Sequelize.ENUM(...rentalModes),
            allowNull: false,
          },
          daily_rate: {
            type: Sequelize.DECIMAL(14, 2),
            allowNull: false,
          },
          driver_daily_rate: {
            type: Sequelize.DECIMAL(14, 2),
            allowNull: false,
            defaultValue: 0,
          },
          crew_daily_rate: {
            type: Sequelize.DECIMAL(14, 2),
            allowNull: false,
            defaultValue: 0,
          },
          effective_from: { type: Sequelize.DATEONLY, allowNull: false },
          effective_to: { type: Sequelize.DATEONLY, allowNull: true },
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
        "fuel_prices",
        {
          id: uuidPrimaryKey(Sequelize),
          fuel_type: {
            type: Sequelize.ENUM(...fuelTypes),
            allowNull: false,
          },
          price_per_liter: {
            type: Sequelize.DECIMAL(12, 2),
            allowNull: false,
          },
          effective_from: { type: Sequelize.DATEONLY, allowNull: false },
          effective_to: { type: Sequelize.DATEONLY, allowNull: true },
          is_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.addIndex("vehicle_categories", ["is_active"], {
        name: "vehicle_categories_is_active_idx",
        transaction,
      });
      await queryInterface.addIndex("vehicle_types", ["category_id"], {
        name: "vehicle_types_category_id_idx",
        transaction,
      });
      await queryInterface.addIndex("vehicle_types", ["is_active"], {
        name: "vehicle_types_is_active_idx",
        transaction,
      });
      await queryInterface.addIndex("vehicles", ["vehicle_type_id"], {
        name: "vehicles_vehicle_type_id_idx",
        transaction,
      });
      await queryInterface.addIndex("vehicles", ["status", "is_active"], {
        name: "vehicles_status_is_active_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "vehicle_rates",
        ["vehicle_type_id", "rental_mode", "is_active"],
        { name: "vehicle_rates_type_mode_active_idx", transaction },
      );
      await queryInterface.addIndex(
        "fuel_prices",
        ["fuel_type", "is_active", "effective_from"],
        { name: "fuel_prices_type_active_from_idx", transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicle_types"
         ADD CONSTRAINT "vehicle_types_seat_capacity_positive"
         CHECK ("seat_capacity" > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicles"
         ADD CONSTRAINT "vehicles_km_per_liter_positive"
         CHECK ("km_per_liter" > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicles"
         ADD CONSTRAINT "vehicles_requires_rental_mode"
         CHECK ("supports_with_driver" OR "supports_self_drive")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicle_rates"
         ADD CONSTRAINT "vehicle_rates_daily_rate_nonnegative"
         CHECK ("daily_rate" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicle_rates"
         ADD CONSTRAINT "vehicle_rates_driver_daily_rate_nonnegative"
         CHECK ("driver_daily_rate" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicle_rates"
         ADD CONSTRAINT "vehicle_rates_crew_daily_rate_nonnegative"
         CHECK ("crew_daily_rate" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "fuel_prices"
         ADD CONSTRAINT "fuel_prices_price_per_liter_nonnegative"
         CHECK ("price_per_liter" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicle_rates"
         ADD CONSTRAINT "vehicle_rates_effective_period_valid"
         CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "fuel_prices"
         ADD CONSTRAINT "fuel_prices_effective_period_valid"
         CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicle_rates"
         ADD CONSTRAINT "vehicle_rates_no_overlapping_active_periods"
         EXCLUDE USING gist (
           "vehicle_type_id" WITH =,
           "rental_mode" WITH =,
           (daterange("effective_from", "effective_to", '[]')) WITH &&
         )
         WHERE ("is_active" = true)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "fuel_prices"
         ADD CONSTRAINT "fuel_prices_no_overlapping_active_periods"
         EXCLUDE USING gist (
           "fuel_type" WITH =,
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
      await queryInterface.dropTable("fuel_prices", { transaction });
      await queryInterface.dropTable("vehicle_rates", { transaction });
      await queryInterface.dropTable("vehicles", { transaction });
      await queryInterface.dropTable("vehicle_types", { transaction });
      await queryInterface.dropTable("vehicle_categories", { transaction });

      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_fuel_prices_fuel_type"',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_vehicle_rates_rental_mode"',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_vehicles_status"',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_vehicles_fuel_type"',
        { transaction },
      );

      // btree_gist may be shared by other database constraints, so leave it installed.
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
