"use strict";

const fuelTypes = ["Solar", "Dexlite", "Biosolar", "Pertalite", "Pertamax"];
const chargingTypes = ["per_visit", "per_day"];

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
        "vehicle_operational_settings",
        {
          id: uuidPrimaryKey(Sequelize),
          vehicle_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "vehicle_types", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          fuel_type: {
            type: Sequelize.ENUM(...fuelTypes),
            allowNull: false,
          },
          fuel_consumption_km_per_liter: {
            type: Sequelize.DECIMAL(8, 3),
            allowNull: false,
          },
          parking_cost_per_day: {
            type: Sequelize.DECIMAL(14, 2),
            allowNull: false,
          },
          driver_allowance_per_day: {
            type: Sequelize.DECIMAL(14, 2),
            allowNull: false,
          },
          crew_allowance_per_day: {
            type: Sequelize.DECIMAL(14, 2),
            allowNull: false,
          },
          operational_buffer_percentage: {
            type: Sequelize.DECIMAL(5, 2),
            allowNull: false,
          },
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
        "parking_rates",
        {
          id: uuidPrimaryKey(Sequelize),
          location_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "locations", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          name: { type: Sequelize.STRING(180), allowNull: false },
          vehicle_category_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "vehicle_categories", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          price: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
          charging_type: {
            type: Sequelize.ENUM(...chargingTypes),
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
        "crew_types",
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
        "crew_allowance_rates",
        {
          id: uuidPrimaryKey(Sequelize),
          crew_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "crew_types", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          vehicle_category_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "vehicle_categories", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          daily_rate: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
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
        "operational_cost_settings",
        {
          id: uuidPrimaryKey(Sequelize),
          key: { type: Sequelize.STRING(100), allowNull: false },
          value: { type: Sequelize.DECIMAL(14, 4), allowNull: false },
          unit: { type: Sequelize.STRING(40), allowNull: false },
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

      await queryInterface.addIndex(
        "vehicle_operational_settings",
        ["vehicle_type_id"],
        {
          name: "vehicle_operational_settings_vehicle_type_uq",
          unique: true,
          transaction,
        },
      );
      await queryInterface.addIndex(
        "vehicle_operational_settings",
        ["is_active"],
        { name: "vehicle_operational_settings_is_active_idx", transaction },
      );

      await queryInterface.addIndex("parking_rates", ["location_id"], {
        name: "parking_rates_location_id_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "parking_rates",
        ["vehicle_category_id"],
        { name: "parking_rates_vehicle_category_id_idx", transaction },
      );
      await queryInterface.addIndex(
        "parking_rates",
        ["is_active", "charging_type", "effective_from"],
        { name: "parking_rates_active_type_from_idx", transaction },
      );

      await queryInterface.addIndex("crew_types", ["code"], {
        name: "crew_types_code_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex("crew_types", ["is_active"], {
        name: "crew_types_is_active_idx",
        transaction,
      });

      await queryInterface.addIndex(
        "crew_allowance_rates",
        ["crew_type_id"],
        { name: "crew_allowance_rates_crew_type_id_idx", transaction },
      );
      await queryInterface.addIndex(
        "crew_allowance_rates",
        ["vehicle_category_id"],
        { name: "crew_allowance_rates_vehicle_category_id_idx", transaction },
      );
      await queryInterface.addIndex(
        "crew_allowance_rates",
        ["crew_type_id", "vehicle_category_id", "is_active", "effective_from"],
        { name: "crew_allowance_rates_lookup_idx", transaction },
      );

      await queryInterface.addIndex(
        "operational_cost_settings",
        ["key"],
        {
          name: "operational_cost_settings_key_uq",
          unique: true,
          transaction,
        },
      );
      await queryInterface.addIndex(
        "operational_cost_settings",
        ["is_active"],
        { name: "operational_cost_settings_is_active_idx", transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicle_operational_settings"
         ADD CONSTRAINT "vehicle_operational_settings_fuel_consumption_positive"
         CHECK ("fuel_consumption_km_per_liter" > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicle_operational_settings"
         ADD CONSTRAINT "vehicle_operational_settings_parking_cost_nonnegative"
         CHECK ("parking_cost_per_day" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicle_operational_settings"
         ADD CONSTRAINT "vehicle_operational_settings_driver_allowance_nonnegative"
         CHECK ("driver_allowance_per_day" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicle_operational_settings"
         ADD CONSTRAINT "vehicle_operational_settings_crew_allowance_nonnegative"
         CHECK ("crew_allowance_per_day" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "vehicle_operational_settings"
         ADD CONSTRAINT "vehicle_operational_settings_buffer_percentage_range"
         CHECK ("operational_buffer_percentage" BETWEEN 0 AND 100)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "parking_rates"
         ADD CONSTRAINT "parking_rates_price_nonnegative"
         CHECK ("price" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "parking_rates"
         ADD CONSTRAINT "parking_rates_effective_period_valid"
         CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "crew_allowance_rates"
         ADD CONSTRAINT "crew_allowance_rates_daily_rate_nonnegative"
         CHECK ("daily_rate" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "crew_allowance_rates"
         ADD CONSTRAINT "crew_allowance_rates_effective_period_valid"
         CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "crew_allowance_rates"
         ADD CONSTRAINT "crew_allowance_rates_no_overlapping_general_periods"
         EXCLUDE USING gist (
           "crew_type_id" WITH =,
           (daterange("effective_from", "effective_to", '[]')) WITH &&
         )
         WHERE ("is_active" = true AND "vehicle_category_id" IS NULL)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "crew_allowance_rates"
         ADD CONSTRAINT "crew_allowance_rates_no_overlapping_category_periods"
         EXCLUDE USING gist (
           "crew_type_id" WITH =,
           "vehicle_category_id" WITH =,
           (daterange("effective_from", "effective_to", '[]')) WITH &&
         )
         WHERE ("is_active" = true AND "vehicle_category_id" IS NOT NULL)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "operational_cost_settings"
         ADD CONSTRAINT "operational_cost_settings_value_nonnegative"
         CHECK ("value" >= 0)`,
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
      await queryInterface.dropTable("operational_cost_settings", {
        transaction,
      });
      await queryInterface.dropTable("crew_allowance_rates", { transaction });
      await queryInterface.dropTable("crew_types", { transaction });
      await queryInterface.dropTable("parking_rates", { transaction });
      await queryInterface.dropTable("vehicle_operational_settings", {
        transaction,
      });

      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_parking_rates_charging_type"',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_vehicle_operational_settings_fuel_type"',
        { transaction },
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
