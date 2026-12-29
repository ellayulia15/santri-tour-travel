"use strict";

const publicationStatuses = ["draft", "published", "archived"];
const slugPattern = "^[a-z0-9]+(-[a-z0-9]+)*$";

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
        "testimonials",
        {
          id: uuidPrimaryKey(Sequelize),
          customer_name: { type: Sequelize.STRING(180), allowNull: false },
          display_name: { type: Sequelize.STRING(180), allowNull: true },
          content: { type: Sequelize.TEXT, allowNull: false },
          rating: { type: Sequelize.INTEGER, allowNull: true },
          source: { type: Sequelize.STRING(80), allowNull: true },
          source_url: { type: Sequelize.TEXT, allowNull: true },
          avatar_url: { type: Sequelize.TEXT, allowNull: true },
          cloudinary_public_id: {
            type: Sequelize.STRING(255),
            allowNull: true,
          },
          is_featured: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          status: {
            type: Sequelize.ENUM(...publicationStatuses),
            allowNull: false,
            defaultValue: "draft",
          },
          sort_order: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          published_at: { type: Sequelize.DATE, allowNull: true },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "gallery_categories",
        {
          id: uuidPrimaryKey(Sequelize),
          name: { type: Sequelize.STRING(180), allowNull: false },
          slug: { type: Sequelize.STRING(180), allowNull: false },
          description: { type: Sequelize.TEXT, allowNull: true },
          sort_order: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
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
        "galleries",
        {
          id: uuidPrimaryKey(Sequelize),
          category_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "gallery_categories", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "SET NULL",
          },
          title: { type: Sequelize.STRING(180), allowNull: false },
          slug: { type: Sequelize.STRING(180), allowNull: false },
          description: { type: Sequelize.TEXT, allowNull: true },
          image_url: { type: Sequelize.TEXT, allowNull: false },
          cloudinary_public_id: {
            type: Sequelize.STRING(255),
            allowNull: true,
          },
          alt_text: { type: Sequelize.TEXT, allowNull: true },
          caption: { type: Sequelize.TEXT, allowNull: true },
          status: {
            type: Sequelize.ENUM(...publicationStatuses),
            allowNull: false,
            defaultValue: "draft",
          },
          is_featured: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          sort_order: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          published_at: { type: Sequelize.DATE, allowNull: true },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "faq_categories",
        {
          id: uuidPrimaryKey(Sequelize),
          name: { type: Sequelize.STRING(180), allowNull: false },
          slug: { type: Sequelize.STRING(180), allowNull: false },
          description: { type: Sequelize.TEXT, allowNull: true },
          sort_order: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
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
        "faqs",
        {
          id: uuidPrimaryKey(Sequelize),
          category_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "faq_categories", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "SET NULL",
          },
          question: { type: Sequelize.TEXT, allowNull: false },
          answer: { type: Sequelize.TEXT, allowNull: false },
          status: {
            type: Sequelize.ENUM(...publicationStatuses),
            allowNull: false,
            defaultValue: "draft",
          },
          sort_order: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          published_at: { type: Sequelize.DATE, allowNull: true },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.createTable(
        "site_settings",
        {
          id: uuidPrimaryKey(Sequelize),
          setting_key: { type: Sequelize.STRING(120), allowNull: false },
          setting_value: { type: Sequelize.JSONB, allowNull: false },
          setting_group: { type: Sequelize.STRING(80), allowNull: false },
          description: { type: Sequelize.TEXT, allowNull: true },
          is_public: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );

      await queryInterface.addIndex(
        "testimonials",
        ["status", "is_featured", "sort_order"],
        { name: "testimonials_public_order_idx", transaction },
      );
      await queryInterface.addIndex("testimonials", ["status", "published_at"], {
        name: "testimonials_status_published_at_idx",
        transaction,
      });

      await queryInterface.addIndex("gallery_categories", ["slug"], {
        name: "gallery_categories_slug_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex(
        "gallery_categories",
        ["is_active", "sort_order"],
        { name: "gallery_categories_active_order_idx", transaction },
      );

      await queryInterface.addIndex("galleries", ["slug"], {
        name: "galleries_slug_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex("galleries", ["category_id"], {
        name: "galleries_category_id_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "galleries",
        ["status", "is_featured", "sort_order"],
        { name: "galleries_public_order_idx", transaction },
      );
      await queryInterface.addIndex("galleries", ["status", "published_at"], {
        name: "galleries_status_published_at_idx",
        transaction,
      });

      await queryInterface.addIndex("faq_categories", ["slug"], {
        name: "faq_categories_slug_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex(
        "faq_categories",
        ["is_active", "sort_order"],
        { name: "faq_categories_active_order_idx", transaction },
      );

      await queryInterface.addIndex("faqs", ["category_id"], {
        name: "faqs_category_id_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "faqs",
        ["status", "category_id", "sort_order"],
        { name: "faqs_status_category_order_idx", transaction },
      );

      await queryInterface.addIndex("site_settings", ["setting_key"], {
        name: "site_settings_setting_key_uq",
        unique: true,
        transaction,
      });
      await queryInterface.addIndex("site_settings", ["setting_group"], {
        name: "site_settings_group_idx",
        transaction,
      });
      await queryInterface.addIndex(
        "site_settings",
        ["is_public", "setting_group"],
        { name: "site_settings_public_group_idx", transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "testimonials"
         ADD CONSTRAINT "testimonials_customer_name_nonempty"
         CHECK (length(btrim("customer_name")) > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "testimonials"
         ADD CONSTRAINT "testimonials_content_nonempty"
         CHECK (length(btrim("content")) > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "testimonials"
         ADD CONSTRAINT "testimonials_rating_range"
         CHECK ("rating" IS NULL OR "rating" BETWEEN 1 AND 5)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "testimonials"
         ADD CONSTRAINT "testimonials_sort_order_nonnegative"
         CHECK ("sort_order" >= 0)`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "gallery_categories"
         ADD CONSTRAINT "gallery_categories_name_nonempty"
         CHECK (length(btrim("name")) > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "gallery_categories"
         ADD CONSTRAINT "gallery_categories_slug_format"
         CHECK ("slug" ~ '${slugPattern}')`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "gallery_categories"
         ADD CONSTRAINT "gallery_categories_sort_order_nonnegative"
         CHECK ("sort_order" >= 0)`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "galleries"
         ADD CONSTRAINT "galleries_title_nonempty"
         CHECK (length(btrim("title")) > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "galleries"
         ADD CONSTRAINT "galleries_slug_format"
         CHECK ("slug" ~ '${slugPattern}')`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "galleries"
         ADD CONSTRAINT "galleries_image_url_nonempty"
         CHECK (length(btrim("image_url")) > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "galleries"
         ADD CONSTRAINT "galleries_sort_order_nonnegative"
         CHECK ("sort_order" >= 0)`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "faq_categories"
         ADD CONSTRAINT "faq_categories_name_nonempty"
         CHECK (length(btrim("name")) > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "faq_categories"
         ADD CONSTRAINT "faq_categories_slug_format"
         CHECK ("slug" ~ '${slugPattern}')`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "faq_categories"
         ADD CONSTRAINT "faq_categories_sort_order_nonnegative"
         CHECK ("sort_order" >= 0)`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "faqs"
         ADD CONSTRAINT "faqs_question_nonempty"
         CHECK (length(btrim("question")) > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "faqs"
         ADD CONSTRAINT "faqs_answer_nonempty"
         CHECK (length(btrim("answer")) > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "faqs"
         ADD CONSTRAINT "faqs_sort_order_nonnegative"
         CHECK ("sort_order" >= 0)`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "site_settings"
         ADD CONSTRAINT "site_settings_setting_key_nonempty"
         CHECK (length(btrim("setting_key")) > 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "site_settings"
         ADD CONSTRAINT "site_settings_group_nonempty"
         CHECK (length(btrim("setting_group")) > 0)`,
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
      await queryInterface.dropTable("site_settings", { transaction });
      await queryInterface.dropTable("faqs", { transaction });
      await queryInterface.dropTable("faq_categories", { transaction });
      await queryInterface.dropTable("galleries", { transaction });
      await queryInterface.dropTable("gallery_categories", { transaction });
      await queryInterface.dropTable("testimonials", { transaction });

      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_faqs_status"',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_galleries_status"',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_testimonials_status"',
        { transaction },
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
