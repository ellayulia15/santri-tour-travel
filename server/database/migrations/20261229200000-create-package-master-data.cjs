"use strict";

const pricingTypes = [
  "per_person",
  "per_group",
  "starting_from",
  "quote_only",
];
const packageStatuses = ["draft", "published", "archived"];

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
        "packages",
        {
          id: uuidPrimaryKey(Sequelize),
          name: { type: Sequelize.STRING(180), allowNull: false },
          slug: { type: Sequelize.STRING(180), allowNull: false },
          short_description: { type: Sequelize.TEXT, allowNull: true },
          description: { type: Sequelize.TEXT, allowNull: true },
          package_code: { type: Sequelize.STRING(80), allowNull: true },
          duration_days: { type: Sequelize.INTEGER, allowNull: false },
          duration_nights: { type: Sequelize.INTEGER, allowNull: false },
          pricing_type: {
            type: Sequelize.ENUM(...pricingTypes),
            allowNull: false,
          },
          price_amount: { type: Sequelize.DECIMAL(14, 2), allowNull: true },
          currency_code: {
            type: Sequelize.CHAR(3),
            allowNull: false,
            defaultValue: "IDR",
          },
          min_participants: { type: Sequelize.INTEGER, allowNull: true },
          max_participants: { type: Sequelize.INTEGER, allowNull: true },
          status: {
            type: Sequelize.ENUM(...packageStatuses),
            allowNull: false,
            defaultValue: "draft",
          },
          is_featured: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          meta_title: { type: Sequelize.STRING(255), allowNull: true },
          meta_description: { type: Sequelize.TEXT, allowNull: true },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "package_images",
        {
          id: uuidPrimaryKey(Sequelize),
          package_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "packages", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
          },
          image_url: { type: Sequelize.TEXT, allowNull: false },
          cloudinary_public_id: {
            type: Sequelize.STRING(255),
            allowNull: true,
          },
          alt_text: { type: Sequelize.TEXT, allowNull: true },
          is_primary: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          sort_order: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "package_itineraries",
        {
          id: uuidPrimaryKey(Sequelize),
          package_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "packages", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
          },
          day_number: { type: Sequelize.INTEGER, allowNull: false },
          title: { type: Sequelize.STRING(180), allowNull: false },
          description: { type: Sequelize.TEXT, allowNull: true },
          start_time: { type: Sequelize.TIME, allowNull: true },
          end_time: { type: Sequelize.TIME, allowNull: true },
          location_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "locations", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          custom_location_name: {
            type: Sequelize.STRING(180),
            allowNull: true,
          },
          sort_order: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "package_inclusions",
        {
          id: uuidPrimaryKey(Sequelize),
          package_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "packages", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
          },
          description: { type: Sequelize.TEXT, allowNull: false },
          sort_order: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "package_exclusions",
        {
          id: uuidPrimaryKey(Sequelize),
          package_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "packages", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
          },
          description: { type: Sequelize.TEXT, allowNull: false },
          sort_order: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "package_destinations",
        {
          id: uuidPrimaryKey(Sequelize),
          package_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "packages", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
          },
          location_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "locations", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          custom_destination_name: {
            type: Sequelize.STRING(180),
            allowNull: true,
          },
          description: { type: Sequelize.TEXT, allowNull: true },
          sort_order: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.addIndex("packages", ["slug"], {
        name: "packages_slug_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex("packages", ["package_code"], {
        name: "packages_package_code_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex(
        "packages",
        ["status", "is_featured"],
        { name: "packages_status_featured_idx", transaction },
      );
      await queryInterface.addIndex("packages", ["duration_days"], {
        name: "packages_duration_days_idx",
        transaction,
      });

      await queryInterface.addIndex(
        "package_images",
        ["package_id", "sort_order"],
        { name: "package_images_order_idx", transaction },
      );
      await queryInterface.addIndex(
        "package_images",
        ["package_id"],
        {
          name: "package_images_one_primary_per_package_uq",
          unique: true,
          where: { is_primary: true },
          transaction,
        },
      );

      await queryInterface.addIndex(
        "package_itineraries",
        ["package_id", "day_number", "sort_order"],
        {
          name: "package_itineraries_day_order_uq",
          unique: true,
          transaction,
        },
      );
      await queryInterface.addIndex(
        "package_itineraries",
        ["location_id"],
        { name: "package_itineraries_location_id_idx", transaction },
      );

      await queryInterface.addIndex(
        "package_inclusions",
        ["package_id", "sort_order"],
        {
          name: "package_inclusions_order_uq",
          unique: true,
          transaction,
        },
      );
      await queryInterface.addIndex(
        "package_exclusions",
        ["package_id", "sort_order"],
        {
          name: "package_exclusions_order_uq",
          unique: true,
          transaction,
        },
      );

      await queryInterface.addIndex(
        "package_destinations",
        ["package_id", "sort_order"],
        {
          name: "package_destinations_order_uq",
          unique: true,
          transaction,
        },
      );
      await queryInterface.addIndex(
        "package_destinations",
        ["location_id"],
        { name: "package_destinations_location_id_idx", transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "packages"
         ADD CONSTRAINT "packages_name_nonempty"
         CHECK (length(btrim("name")) > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "packages"
         ADD CONSTRAINT "packages_slug_format"
         CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "packages"
         ADD CONSTRAINT "packages_published_name_and_slug_valid"
         CHECK (
           "status" <> 'published'
           OR (
             length(btrim("name")) > 0
             AND "slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
           )
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "packages"
         ADD CONSTRAINT "packages_duration_days_positive"
         CHECK ("duration_days" > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "packages"
         ADD CONSTRAINT "packages_duration_nights_nonnegative"
         CHECK ("duration_nights" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "packages"
         ADD CONSTRAINT "packages_nights_not_greater_than_days"
         CHECK ("duration_nights" <= "duration_days")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "packages"
         ADD CONSTRAINT "packages_price_amount_nonnegative"
         CHECK ("price_amount" IS NULL OR "price_amount" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "packages"
         ADD CONSTRAINT "packages_currency_code_format"
         CHECK ("currency_code" ~ '^[A-Z]{3}$')`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "packages"
         ADD CONSTRAINT "packages_min_participants_range"
         CHECK (
           "min_participants" IS NULL
           OR "min_participants" BETWEEN 1 AND 60
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "packages"
         ADD CONSTRAINT "packages_max_participants_range"
         CHECK (
           "max_participants" IS NULL
           OR "max_participants" BETWEEN 1 AND 60
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "packages"
         ADD CONSTRAINT "packages_participant_bounds_valid"
         CHECK (
           "min_participants" IS NULL
           OR "max_participants" IS NULL
           OR "min_participants" <= "max_participants"
         )`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "package_images"
         ADD CONSTRAINT "package_images_sort_order_nonnegative"
         CHECK ("sort_order" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "package_itineraries"
         ADD CONSTRAINT "package_itineraries_day_number_positive"
         CHECK ("day_number" > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "package_itineraries"
         ADD CONSTRAINT "package_itineraries_sort_order_nonnegative"
         CHECK ("sort_order" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "package_itineraries"
         ADD CONSTRAINT "package_itineraries_time_range_valid"
         CHECK (
           "start_time" IS NULL
           OR "end_time" IS NULL
           OR "end_time" >= "start_time"
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "package_inclusions"
         ADD CONSTRAINT "package_inclusions_sort_order_nonnegative"
         CHECK ("sort_order" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "package_exclusions"
         ADD CONSTRAINT "package_exclusions_sort_order_nonnegative"
         CHECK ("sort_order" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "package_destinations"
         ADD CONSTRAINT "package_destinations_location_required"
         CHECK (
           "location_id" IS NOT NULL
           OR NULLIF(btrim("custom_destination_name"), '') IS NOT NULL
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "package_destinations"
         ADD CONSTRAINT "package_destinations_sort_order_nonnegative"
         CHECK ("sort_order" >= 0)`,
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
      await queryInterface.dropTable("package_destinations", { transaction });
      await queryInterface.dropTable("package_exclusions", { transaction });
      await queryInterface.dropTable("package_inclusions", { transaction });
      await queryInterface.dropTable("package_itineraries", { transaction });
      await queryInterface.dropTable("package_images", { transaction });
      await queryInterface.dropTable("packages", { transaction });

      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_packages_status"',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_packages_pricing_type"',
        { transaction },
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
