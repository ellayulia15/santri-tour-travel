"use strict";

const verificationStatuses = ["verified", "needs_confirmation"];
const vehicleClasses = ["I", "II", "III", "IV", "V"];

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
        "locations",
        {
          id: uuidPrimaryKey(Sequelize),
          name: { type: Sequelize.STRING(180), allowNull: false },
          province: { type: Sequelize.STRING(120), allowNull: false },
          regency: { type: Sequelize.STRING(120), allowNull: false },
          district: { type: Sequelize.STRING(120), allowNull: true },
          village: { type: Sequelize.STRING(120), allowNull: true },
          address: { type: Sequelize.TEXT, allowNull: true },
          latitude: { type: Sequelize.DECIMAL(10, 7), allowNull: true },
          longitude: { type: Sequelize.DECIMAL(10, 7), allowNull: true },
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
        "routes",
        {
          id: uuidPrimaryKey(Sequelize),
          origin_location_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "locations", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          destination_location_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "locations", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          distance_km: { type: Sequelize.DECIMAL(12, 3), allowNull: false },
          estimated_duration_minutes: {
            type: Sequelize.INTEGER,
            allowNull: true,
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
        "route_cache",
        {
          id: uuidPrimaryKey(Sequelize),
          cache_key: { type: Sequelize.STRING(255), allowNull: false },
          provider: { type: Sequelize.STRING(100), allowNull: false },
          profile: { type: Sequelize.STRING(100), allowNull: false },
          origin_latitude: {
            type: Sequelize.DECIMAL(10, 7),
            allowNull: false,
          },
          origin_longitude: {
            type: Sequelize.DECIMAL(10, 7),
            allowNull: false,
          },
          destination_latitude: {
            type: Sequelize.DECIMAL(10, 7),
            allowNull: false,
          },
          destination_longitude: {
            type: Sequelize.DECIMAL(10, 7),
            allowNull: false,
          },
          distance_km: { type: Sequelize.DECIMAL(12, 3), allowNull: false },
          duration_minutes: { type: Sequelize.INTEGER, allowNull: false },
          geometry: { type: Sequelize.JSONB, allowNull: true },
          fetched_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
          },
          expires_at: { type: Sequelize.DATE, allowNull: false },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "toll_routes",
        {
          id: uuidPrimaryKey(Sequelize),
          origin_location_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "locations", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          destination_location_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "locations", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          name: { type: Sequelize.STRING(180), allowNull: false },
          data_source: { type: Sequelize.STRING(180), allowNull: false },
          verification_status: {
            type: Sequelize.ENUM(...verificationStatuses),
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
        "toll_segments",
        {
          id: uuidPrimaryKey(Sequelize),
          toll_route_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "toll_routes", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          sequence: { type: Sequelize.INTEGER, allowNull: false },
          entry_gate: { type: Sequelize.STRING(180), allowNull: false },
          exit_gate: { type: Sequelize.STRING(180), allowNull: false },
          notes: { type: Sequelize.TEXT, allowNull: true },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "toll_segment_rates",
        {
          id: uuidPrimaryKey(Sequelize),
          toll_segment_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "toll_segments", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          vehicle_class: {
            type: Sequelize.ENUM(...vehicleClasses),
            allowNull: false,
          },
          price: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
          effective_from: { type: Sequelize.DATEONLY, allowNull: false },
          effective_to: { type: Sequelize.DATEONLY, allowNull: true },
          data_source: { type: Sequelize.STRING(180), allowNull: false },
          verified_at: { type: Sequelize.DATE, allowNull: true },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.addIndex("locations", ["name"], {
        name: "locations_name_idx",
        transaction,
      });
      await queryInterface.addIndex("locations", ["province", "regency"], {
        name: "locations_province_regency_idx",
        transaction,
      });
      await queryInterface.addIndex("locations", ["is_active"], {
        name: "locations_is_active_idx",
        transaction,
      });

      await queryInterface.addIndex("routes", ["origin_location_id"], {
        name: "routes_origin_location_id_idx",
        transaction,
      });
      await queryInterface.addIndex("routes", ["destination_location_id"], {
        name: "routes_destination_location_id_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "routes",
        ["origin_location_id", "destination_location_id"],
        {
          name: "routes_active_origin_destination_uq",
          unique: true,
          where: { is_active: true },
          transaction,
        },
      );

      await queryInterface.addIndex("route_cache", ["cache_key"], {
        name: "route_cache_cache_key_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex("route_cache", ["expires_at"], {
        name: "route_cache_expires_at_idx",
        transaction,
      });

      await queryInterface.addIndex("toll_routes", ["origin_location_id"], {
        name: "toll_routes_origin_location_id_idx",
        transaction,
      });
      await queryInterface.addIndex("toll_routes", ["destination_location_id"], {
        name: "toll_routes_destination_location_id_idx",
        transaction,
      });
      await queryInterface.addIndex("toll_routes", ["is_active"], {
        name: "toll_routes_is_active_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "toll_segments",
        ["toll_route_id", "sequence"],
        {
          name: "toll_segments_route_sequence_uq",
          unique: true,
          transaction,
        },
      );
      await queryInterface.addIndex(
        "toll_segment_rates",
        ["toll_segment_id", "vehicle_class", "effective_from"],
        { name: "toll_segment_rates_segment_class_from_idx", transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "locations"
         ADD CONSTRAINT "locations_latitude_range"
         CHECK ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "locations"
         ADD CONSTRAINT "locations_longitude_range"
         CHECK ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "routes"
         ADD CONSTRAINT "routes_origin_destination_different"
         CHECK ("origin_location_id" <> "destination_location_id")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "routes"
         ADD CONSTRAINT "routes_distance_km_positive"
         CHECK ("distance_km" > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "routes"
         ADD CONSTRAINT "routes_duration_minutes_positive"
         CHECK (
           "estimated_duration_minutes" IS NULL
           OR "estimated_duration_minutes" > 0
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "route_cache"
         ADD CONSTRAINT "route_cache_origin_latitude_range"
         CHECK ("origin_latitude" BETWEEN -90 AND 90)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "route_cache"
         ADD CONSTRAINT "route_cache_origin_longitude_range"
         CHECK ("origin_longitude" BETWEEN -180 AND 180)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "route_cache"
         ADD CONSTRAINT "route_cache_destination_latitude_range"
         CHECK ("destination_latitude" BETWEEN -90 AND 90)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "route_cache"
         ADD CONSTRAINT "route_cache_destination_longitude_range"
         CHECK ("destination_longitude" BETWEEN -180 AND 180)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "route_cache"
         ADD CONSTRAINT "route_cache_distance_km_positive"
         CHECK ("distance_km" > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "route_cache"
         ADD CONSTRAINT "route_cache_duration_minutes_positive"
         CHECK ("duration_minutes" > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "route_cache"
         ADD CONSTRAINT "route_cache_expires_after_fetch"
         CHECK ("expires_at" > "fetched_at")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "toll_segments"
         ADD CONSTRAINT "toll_segments_sequence_positive"
         CHECK ("sequence" > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "toll_segment_rates"
         ADD CONSTRAINT "toll_segment_rates_price_nonnegative"
         CHECK ("price" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "toll_segment_rates"
         ADD CONSTRAINT "toll_segment_rates_effective_period_valid"
         CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "toll_segment_rates"
         ADD CONSTRAINT "toll_segment_rates_no_overlapping_periods"
         EXCLUDE USING gist (
           "toll_segment_id" WITH =,
           "vehicle_class" WITH =,
           (daterange("effective_from", "effective_to", '[]')) WITH &&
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
      await queryInterface.dropTable("toll_segment_rates", { transaction });
      await queryInterface.dropTable("toll_segments", { transaction });
      await queryInterface.dropTable("toll_routes", { transaction });
      await queryInterface.dropTable("route_cache", { transaction });
      await queryInterface.dropTable("routes", { transaction });
      await queryInterface.dropTable("locations", { transaction });

      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_toll_segment_rates_vehicle_class"',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_toll_routes_verification_status"',
        { transaction },
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
