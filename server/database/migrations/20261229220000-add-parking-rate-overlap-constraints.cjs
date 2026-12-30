"use strict";

module.exports = {
  async up(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await queryInterface.sequelize.query(
        `ALTER TABLE "parking_rates"
         ADD CONSTRAINT "parking_rates_no_overlap_location_category"
         EXCLUDE USING gist (
           "location_id" WITH =,
           "vehicle_category_id" WITH =,
           "charging_type" WITH =,
           (daterange("effective_from", "effective_to", '[]')) WITH &&
         )
         WHERE (
           "is_active" = true
           AND "location_id" IS NOT NULL
           AND "vehicle_category_id" IS NOT NULL
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "parking_rates"
         ADD CONSTRAINT "parking_rates_no_overlap_location_general"
         EXCLUDE USING gist (
           "location_id" WITH =,
           "charging_type" WITH =,
           (daterange("effective_from", "effective_to", '[]')) WITH &&
         )
         WHERE (
           "is_active" = true
           AND "location_id" IS NOT NULL
           AND "vehicle_category_id" IS NULL
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "parking_rates"
         ADD CONSTRAINT "parking_rates_no_overlap_category_general"
         EXCLUDE USING gist (
           "vehicle_category_id" WITH =,
           "charging_type" WITH =,
           (daterange("effective_from", "effective_to", '[]')) WITH &&
         )
         WHERE (
           "is_active" = true
           AND "location_id" IS NULL
           AND "vehicle_category_id" IS NOT NULL
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "parking_rates"
         ADD CONSTRAINT "parking_rates_no_overlap_global"
         EXCLUDE USING gist (
           "charging_type" WITH =,
           (daterange("effective_from", "effective_to", '[]')) WITH &&
         )
         WHERE (
           "is_active" = true
           AND "location_id" IS NULL
           AND "vehicle_category_id" IS NULL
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
      await queryInterface.sequelize.query(
        `ALTER TABLE "parking_rates"
         DROP CONSTRAINT "parking_rates_no_overlap_global"`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "parking_rates"
         DROP CONSTRAINT "parking_rates_no_overlap_category_general"`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "parking_rates"
         DROP CONSTRAINT "parking_rates_no_overlap_location_general"`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "parking_rates"
         DROP CONSTRAINT "parking_rates_no_overlap_location_category"`,
        { transaction },
      );
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
