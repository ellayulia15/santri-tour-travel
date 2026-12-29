"use strict";

const calculationTypes = ["vehicle_rental", "tour_package"];
const calculationStatuses = ["draft", "calculated", "expired"];
const rentalModes = ["with_driver", "self_drive"];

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
        "calculator_settings",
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

      await queryInterface.createTable(
        "travel_calculations",
        {
          id: uuidPrimaryKey(Sequelize),
          reference_code: {
            type: Sequelize.STRING(25),
            allowNull: false,
          },
          calculation_type: {
            type: Sequelize.ENUM(...calculationTypes),
            allowNull: false,
          },
          status: {
            type: Sequelize.ENUM(...calculationStatuses),
            allowNull: false,
            defaultValue: "draft",
          },
          origin_location_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "locations", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          destination_location_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "locations", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          start_date: { type: Sequelize.DATEONLY, allowNull: true },
          end_date: { type: Sequelize.DATEONLY, allowNull: true },
          participant_count: { type: Sequelize.INTEGER, allowNull: true },
          duration_days: { type: Sequelize.INTEGER, allowNull: true },
          duration_nights: { type: Sequelize.INTEGER, allowNull: true },
          input_snapshot: {
            type: Sequelize.JSONB,
            allowNull: false,
          },
          result_snapshot: { type: Sequelize.JSONB, allowNull: true },
          pricing_snapshot: { type: Sequelize.JSONB, allowNull: true },
          total_amount: {
            type: Sequelize.DECIMAL(14, 2),
            allowNull: true,
          },
          currency: {
            type: Sequelize.STRING(3),
            allowNull: false,
            defaultValue: "IDR",
          },
          calculated_at: { type: Sequelize.DATE, allowNull: true },
          expires_at: { type: Sequelize.DATE, allowNull: true },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "calculation_vehicles",
        {
          id: uuidPrimaryKey(Sequelize),
          travel_calculation_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "travel_calculations", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          vehicle_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "vehicles", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          vehicle_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "vehicle_types", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          quantity: { type: Sequelize.INTEGER, allowNull: false },
          passenger_capacity_per_unit: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          total_passenger_capacity: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          rental_mode: {
            type: Sequelize.ENUM(...rentalModes),
            allowNull: false,
          },
          daily_rate_snapshot: {
            type: Sequelize.DECIMAL(14, 2),
            allowNull: false,
          },
          driver_daily_rate_snapshot: {
            type: Sequelize.DECIMAL(14, 2),
            allowNull: false,
          },
          crew_daily_rate_snapshot: {
            type: Sequelize.DECIMAL(14, 2),
            allowNull: false,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "calculation_cost_items",
        {
          id: uuidPrimaryKey(Sequelize),
          travel_calculation_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "travel_calculations", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          category: { type: Sequelize.STRING(40), allowNull: false },
          item_code: { type: Sequelize.STRING(80), allowNull: false },
          item_name: { type: Sequelize.STRING(180), allowNull: false },
          quantity: { type: Sequelize.DECIMAL(14, 3), allowNull: false },
          unit: { type: Sequelize.STRING(40), allowNull: true },
          unit_price: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
          subtotal: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
          include_in_total: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          metadata: { type: Sequelize.JSONB, allowNull: true },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.addIndex("calculator_settings", ["key"], {
        name: "calculator_settings_key_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex("calculator_settings", ["is_active"], {
        name: "calculator_settings_is_active_idx",
        transaction,
      });

      await queryInterface.addIndex(
        "travel_calculations",
        ["reference_code"],
        {
          name: "travel_calculations_reference_code_uq",
          unique: true,
          transaction,
        },
      );
      await queryInterface.addIndex("travel_calculations", ["status"], {
        name: "travel_calculations_status_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "travel_calculations",
        ["calculation_type"],
        { name: "travel_calculations_type_idx", transaction },
      );
      await queryInterface.addIndex("travel_calculations", ["expires_at"], {
        name: "travel_calculations_expires_at_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "travel_calculations",
        ["origin_location_id"],
        { name: "travel_calculations_origin_location_id_idx", transaction },
      );
      await queryInterface.addIndex(
        "travel_calculations",
        ["destination_location_id"],
        {
          name: "travel_calculations_destination_location_id_idx",
          transaction,
        },
      );

      await queryInterface.addIndex(
        "calculation_vehicles",
        ["travel_calculation_id"],
        { name: "calculation_vehicles_calculation_id_idx", transaction },
      );
      await queryInterface.addIndex("calculation_vehicles", ["vehicle_id"], {
        name: "calculation_vehicles_vehicle_id_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "calculation_vehicles",
        ["vehicle_type_id"],
        { name: "calculation_vehicles_vehicle_type_id_idx", transaction },
      );

      await queryInterface.addIndex(
        "calculation_cost_items",
        ["travel_calculation_id"],
        { name: "calculation_cost_items_calculation_id_idx", transaction },
      );
      await queryInterface.addIndex(
        "calculation_cost_items",
        ["category"],
        { name: "calculation_cost_items_category_idx", transaction },
      );
      await queryInterface.addIndex(
        "calculation_cost_items",
        ["travel_calculation_id", "include_in_total"],
        { name: "calculation_cost_items_total_lookup_idx", transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "calculator_settings"
         ADD CONSTRAINT "calculator_settings_max_participants_hard_limit"
         CHECK (
           "key" <> 'max_participants'
           OR "value" IS NULL
           OR jsonb_typeof("value") = 'null'
           OR CASE
             WHEN jsonb_typeof("value") = 'number' THEN
               ("value"::text)::numeric BETWEEN 1 AND 60
               AND trunc(("value"::text)::numeric) = ("value"::text)::numeric
             ELSE false
           END
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "calculator_settings"
         ADD CONSTRAINT "calculator_settings_room_adjustment_single_source"
         CHECK ("key" <> 'allow_customer_adjust_room_count')`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "travel_calculations"
         ADD CONSTRAINT "travel_calculations_reference_code_format"
         CHECK ("reference_code" ~ '^CALC-[A-F0-9]{20}$')`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "travel_calculations"
         ADD CONSTRAINT "travel_calculations_currency_format"
         CHECK ("currency" ~ '^[A-Z]{3}$')`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "travel_calculations"
         ADD CONSTRAINT "travel_calculations_dates_valid"
         CHECK (
           "start_date" IS NULL
           OR "end_date" IS NULL
           OR "end_date" >= "start_date"
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "travel_calculations"
         ADD CONSTRAINT "travel_calculations_nights_match_dates"
         CHECK (
           "duration_nights" IS NULL
           OR "start_date" IS NULL
           OR "end_date" IS NULL
           OR "duration_nights" = ("end_date" - "start_date")
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "travel_calculations"
         ADD CONSTRAINT "travel_calculations_participant_count_range"
         CHECK (
           "participant_count" IS NULL
           OR "participant_count" BETWEEN 1 AND 60
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "travel_calculations"
         ADD CONSTRAINT "travel_calculations_package_requires_participants"
         CHECK (
           "calculation_type" <> 'tour_package'
           OR (
             "participant_count" IS NOT NULL
             AND "participant_count" BETWEEN 1 AND 60
           )
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "travel_calculations"
         ADD CONSTRAINT "travel_calculations_duration_days_positive"
         CHECK ("duration_days" IS NULL OR "duration_days" > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "travel_calculations"
         ADD CONSTRAINT "travel_calculations_duration_nights_nonnegative"
         CHECK ("duration_nights" IS NULL OR "duration_nights" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "travel_calculations"
         ADD CONSTRAINT "travel_calculations_total_amount_nonnegative"
         CHECK ("total_amount" IS NULL OR "total_amount" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "travel_calculations"
         ADD CONSTRAINT "travel_calculations_snapshot_objects"
         CHECK (
           jsonb_typeof("input_snapshot") = 'object'
           AND (
             "result_snapshot" IS NULL
             OR jsonb_typeof("result_snapshot") = 'object'
           )
           AND (
             "pricing_snapshot" IS NULL
             OR jsonb_typeof("pricing_snapshot") = 'object'
           )
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "travel_calculations"
         ADD CONSTRAINT "travel_calculations_calculated_state_complete"
         CHECK (
           "status" <> 'calculated'
           OR (
             "result_snapshot" IS NOT NULL
             AND "pricing_snapshot" IS NOT NULL
             AND "total_amount" IS NOT NULL
             AND "calculated_at" IS NOT NULL
           )
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "travel_calculations"
         ADD CONSTRAINT "travel_calculations_expiry_after_calculation"
         CHECK (
           "expires_at" IS NULL
           OR "calculated_at" IS NULL
           OR "expires_at" >= "calculated_at"
         )`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "calculation_vehicles"
         ADD CONSTRAINT "calculation_vehicles_quantity_positive"
         CHECK ("quantity" > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "calculation_vehicles"
         ADD CONSTRAINT "calculation_vehicles_passenger_capacity_positive"
         CHECK (
           "passenger_capacity_per_unit" > 0
           AND "total_passenger_capacity" > 0
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "calculation_vehicles"
         ADD CONSTRAINT "calculation_vehicles_capacity_matches_quantity"
         CHECK (
           "total_passenger_capacity"::bigint
           = "quantity"::bigint * "passenger_capacity_per_unit"::bigint
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "calculation_vehicles"
         ADD CONSTRAINT "calculation_vehicles_daily_rates_nonnegative"
         CHECK (
           "daily_rate_snapshot" >= 0
           AND "driver_daily_rate_snapshot" >= 0
           AND "crew_daily_rate_snapshot" >= 0
         )`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "calculation_cost_items"
         ADD CONSTRAINT "calculation_cost_items_amounts_nonnegative"
         CHECK (
           "quantity" >= 0
           AND "unit_price" >= 0
           AND "subtotal" >= 0
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "calculation_cost_items"
         ADD CONSTRAINT "calculation_cost_items_metadata_object"
         CHECK (
           "metadata" IS NULL
           OR jsonb_typeof("metadata") = 'object'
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
      await queryInterface.dropTable("calculation_cost_items", {
        transaction,
      });
      await queryInterface.dropTable("calculation_vehicles", { transaction });
      await queryInterface.dropTable("travel_calculations", { transaction });
      await queryInterface.dropTable("calculator_settings", { transaction });

      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_calculation_vehicles_rental_mode"',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_travel_calculations_status"',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_travel_calculations_calculation_type"',
        { transaction },
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
