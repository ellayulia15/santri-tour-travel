import {
  CreationOptional,
  DataTypes,
  ForeignKey,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from "sequelize";

const publicationStatuses = ["draft", "published", "archived"] as const;
export type WebsiteContentStatus = (typeof publicationStatuses)[number];

export type SiteSettingJsonValue =
  | string
  | number
  | boolean
  | null
  | SiteSettingJsonValue[]
  | { [key: string]: SiteSettingJsonValue };
export type SiteSettingValue = Exclude<SiteSettingJsonValue, null>;
export type SiteSettingValueType =
  | "string"
  | "number"
  | "boolean"
  | "array"
  | "object";

const timestampAttributes = () => ({
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
  updatedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
});

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isJsonValue(
  value: unknown,
  ancestors: WeakSet<object> = new WeakSet<object>(),
): value is SiteSettingJsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return true;
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  if (typeof value !== "object") {
    return false;
  }
  if (ancestors.has(value)) {
    return false;
  }

  ancestors.add(value);
  let isValid: boolean;
  if (Array.isArray(value)) {
    isValid = value.every((item) => isJsonValue(item, ancestors));
  } else {
    const prototype = Object.getPrototypeOf(value);
    isValid =
      (prototype === Object.prototype || prototype === null) &&
      Object.values(value).every((item) => isJsonValue(item, ancestors));
  }
  ancestors.delete(value);
  return isValid;
}

function matchesSettingType(
  value: unknown,
  expectedType: SiteSettingValueType,
): boolean {
  switch (expectedType) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "boolean":
      return typeof value === "boolean";
    case "array":
      return Array.isArray(value);
    case "object":
      return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
      );
  }
}

export function validateSiteSettingValue(
  settingKey: string,
  value: unknown,
  expectedType: SiteSettingValueType,
): void {
  if (typeof settingKey !== "string" || !settingKey.trim()) {
    throw new Error("Site setting key cannot be blank.");
  }
  if (value === null || value === undefined || !isJsonValue(value)) {
    throw new Error(`Site setting "${settingKey}" must contain a JSON value.`);
  }
  if (!matchesSettingType(value, expectedType)) {
    throw new Error(
      `Site setting "${settingKey}" must have type "${expectedType}".`,
    );
  }
}

export class Testimonial extends Model<
  InferAttributes<Testimonial>,
  InferCreationAttributes<Testimonial>
> {
  declare id: CreationOptional<string>;
  declare customerName: string;
  declare displayName: CreationOptional<string | null>;
  declare content: string;
  declare rating: CreationOptional<number | null>;
  declare source: CreationOptional<string | null>;
  declare sourceUrl: CreationOptional<string | null>;
  declare avatarUrl: CreationOptional<string | null>;
  declare cloudinaryPublicId: CreationOptional<string | null>;
  declare isFeatured: CreationOptional<boolean>;
  declare status: CreationOptional<WebsiteContentStatus>;
  declare sortOrder: CreationOptional<number>;
  declare publishedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class GalleryCategory extends Model<
  InferAttributes<GalleryCategory>,
  InferCreationAttributes<GalleryCategory>
> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare slug: string;
  declare description: CreationOptional<string | null>;
  declare sortOrder: CreationOptional<number>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare galleries?: NonAttribute<Gallery[]>;
}

export class Gallery extends Model<
  InferAttributes<Gallery>,
  InferCreationAttributes<Gallery>
> {
  declare id: CreationOptional<string>;
  declare categoryId: CreationOptional<ForeignKey<GalleryCategory["id"]> | null>;
  declare title: string;
  declare slug: string;
  declare description: CreationOptional<string | null>;
  declare imageUrl: string;
  declare cloudinaryPublicId: CreationOptional<string | null>;
  declare altText: CreationOptional<string | null>;
  declare caption: CreationOptional<string | null>;
  declare status: CreationOptional<WebsiteContentStatus>;
  declare isFeatured: CreationOptional<boolean>;
  declare sortOrder: CreationOptional<number>;
  declare publishedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare category?: NonAttribute<GalleryCategory | null>;
}

export class FaqCategory extends Model<
  InferAttributes<FaqCategory>,
  InferCreationAttributes<FaqCategory>
> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare slug: string;
  declare description: CreationOptional<string | null>;
  declare sortOrder: CreationOptional<number>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare faqs?: NonAttribute<Faq[]>;
}

export class Faq extends Model<
  InferAttributes<Faq>,
  InferCreationAttributes<Faq>
> {
  declare id: CreationOptional<string>;
  declare categoryId: CreationOptional<ForeignKey<FaqCategory["id"]> | null>;
  declare question: string;
  declare answer: string;
  declare status: CreationOptional<WebsiteContentStatus>;
  declare sortOrder: CreationOptional<number>;
  declare publishedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare category?: NonAttribute<FaqCategory | null>;
}

export class SiteSetting extends Model<
  InferAttributes<SiteSetting>,
  InferCreationAttributes<SiteSetting>
> {
  declare id: CreationOptional<string>;
  declare settingKey: string;
  declare settingValue: SiteSettingValue;
  declare settingGroup: string;
  declare description: CreationOptional<string | null>;
  declare isPublic: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initializeWebsiteCmsModels(sequelize: Sequelize): void {
  Testimonial.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      customerName: {
        type: DataTypes.STRING(180),
        allowNull: false,
        field: "customer_name",
      },
      displayName: {
        type: DataTypes.STRING(180),
        allowNull: true,
        field: "display_name",
      },
      content: { type: DataTypes.TEXT, allowNull: false },
      rating: {
        type: DataTypes.INTEGER,
        allowNull: true,
        validate: { min: 1, max: 5, isInt: true },
      },
      source: { type: DataTypes.STRING(80), allowNull: true },
      sourceUrl: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: "source_url",
      },
      avatarUrl: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: "avatar_url",
      },
      cloudinaryPublicId: {
        type: DataTypes.STRING(255),
        allowNull: true,
        field: "cloudinary_public_id",
      },
      isFeatured: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: "is_featured",
      },
      status: {
        type: DataTypes.ENUM(...publicationStatuses),
        allowNull: false,
        defaultValue: "draft",
        validate: { isIn: [[...publicationStatuses]] },
      },
      sortOrder: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "sort_order",
        validate: { min: 0, isInt: true },
      },
      publishedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "published_at",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "testimonials",
      timestamps: true,
      underscored: true,
      validate: {
        testimonialContentIsNonempty(this: Testimonial) {
          if (
            typeof this.customerName !== "string" ||
            !this.customerName.trim()
          ) {
            throw new Error("Testimonial customer name cannot be blank.");
          }
          if (typeof this.content !== "string" || !this.content.trim()) {
            throw new Error("Testimonial content cannot be blank.");
          }
        },
      },
    },
  );

  GalleryCategory.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      name: { type: DataTypes.STRING(180), allowNull: false },
      slug: { type: DataTypes.STRING(180), allowNull: false, unique: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      sortOrder: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "sort_order",
        validate: { min: 0, isInt: true },
      },
      isActive: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
        field: "is_active",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "gallery_categories",
      timestamps: true,
      underscored: true,
      validate: {
        categoryNameAndSlugAreValid(this: GalleryCategory) {
          if (typeof this.name !== "string" || !this.name.trim()) {
            throw new Error("Gallery category name cannot be blank.");
          }
          if (!slugPattern.test(this.slug)) {
            throw new Error("Gallery category slug must be lowercase kebab-case.");
          }
        },
      },
    },
  );

  Gallery.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      categoryId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: "category_id",
      },
      title: { type: DataTypes.STRING(180), allowNull: false },
      slug: { type: DataTypes.STRING(180), allowNull: false, unique: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      imageUrl: { type: DataTypes.TEXT, allowNull: false, field: "image_url" },
      cloudinaryPublicId: {
        type: DataTypes.STRING(255),
        allowNull: true,
        field: "cloudinary_public_id",
      },
      altText: { type: DataTypes.TEXT, allowNull: true, field: "alt_text" },
      caption: { type: DataTypes.TEXT, allowNull: true },
      status: {
        type: DataTypes.ENUM(...publicationStatuses),
        allowNull: false,
        defaultValue: "draft",
        validate: { isIn: [[...publicationStatuses]] },
      },
      isFeatured: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: "is_featured",
      },
      sortOrder: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "sort_order",
        validate: { min: 0, isInt: true },
      },
      publishedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "published_at",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "galleries",
      timestamps: true,
      underscored: true,
      validate: {
        galleryTitleSlugAndImageAreValid(this: Gallery) {
          if (typeof this.title !== "string" || !this.title.trim()) {
            throw new Error("Gallery title cannot be blank.");
          }
          if (!slugPattern.test(this.slug)) {
            throw new Error("Gallery slug must be lowercase kebab-case.");
          }
          if (typeof this.imageUrl !== "string" || !this.imageUrl.trim()) {
            throw new Error("Gallery image URL cannot be blank.");
          }
        },
      },
    },
  );

  FaqCategory.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      name: { type: DataTypes.STRING(180), allowNull: false },
      slug: { type: DataTypes.STRING(180), allowNull: false, unique: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      sortOrder: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "sort_order",
        validate: { min: 0, isInt: true },
      },
      isActive: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
        field: "is_active",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "faq_categories",
      timestamps: true,
      underscored: true,
      validate: {
        categoryNameAndSlugAreValid(this: FaqCategory) {
          if (typeof this.name !== "string" || !this.name.trim()) {
            throw new Error("FAQ category name cannot be blank.");
          }
          if (!slugPattern.test(this.slug)) {
            throw new Error("FAQ category slug must be lowercase kebab-case.");
          }
        },
      },
    },
  );

  Faq.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      categoryId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: "category_id",
      },
      question: { type: DataTypes.TEXT, allowNull: false },
      answer: { type: DataTypes.TEXT, allowNull: false },
      status: {
        type: DataTypes.ENUM(...publicationStatuses),
        allowNull: false,
        defaultValue: "draft",
        validate: { isIn: [[...publicationStatuses]] },
      },
      sortOrder: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "sort_order",
        validate: { min: 0, isInt: true },
      },
      publishedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "published_at",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "faqs",
      timestamps: true,
      underscored: true,
      validate: {
        faqQuestionAndAnswerAreNonempty(this: Faq) {
          if (typeof this.question !== "string" || !this.question.trim()) {
            throw new Error("FAQ question cannot be blank.");
          }
          if (typeof this.answer !== "string" || !this.answer.trim()) {
            throw new Error("FAQ answer cannot be blank.");
          }
        },
      },
    },
  );

  SiteSetting.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      settingKey: {
        type: DataTypes.STRING(120),
        allowNull: false,
        unique: true,
        field: "setting_key",
      },
      settingValue: {
        type: DataTypes.JSONB,
        allowNull: false,
        field: "setting_value",
      },
      settingGroup: {
        type: DataTypes.STRING(80),
        allowNull: false,
        field: "setting_group",
      },
      description: { type: DataTypes.TEXT, allowNull: true },
      isPublic: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: "is_public",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "site_settings",
      timestamps: true,
      underscored: true,
      validate: {
        settingMetadataAndValueAreValid(this: SiteSetting) {
          if (typeof this.settingKey !== "string" || !this.settingKey.trim()) {
            throw new Error("Site setting key cannot be blank.");
          }
          if (
            typeof this.settingGroup !== "string" ||
            !this.settingGroup.trim()
          ) {
            throw new Error("Site setting group cannot be blank.");
          }
          if (
            this.settingValue === null ||
            this.settingValue === undefined ||
            !isJsonValue(this.settingValue)
          ) {
            throw new Error("Site setting value must be a non-null JSON value.");
          }
        },
      },
    },
  );

  GalleryCategory.hasMany(Gallery, {
    foreignKey: "categoryId",
    as: "galleries",
    onDelete: "SET NULL",
    onUpdate: "CASCADE",
  });
  Gallery.belongsTo(GalleryCategory, {
    foreignKey: "categoryId",
    as: "category",
    onDelete: "SET NULL",
    onUpdate: "CASCADE",
  });
  FaqCategory.hasMany(Faq, {
    foreignKey: "categoryId",
    as: "faqs",
    onDelete: "SET NULL",
    onUpdate: "CASCADE",
  });
  Faq.belongsTo(FaqCategory, {
    foreignKey: "categoryId",
    as: "category",
    onDelete: "SET NULL",
    onUpdate: "CASCADE",
  });
}
