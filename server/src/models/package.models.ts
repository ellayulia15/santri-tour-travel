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
import { Location } from "./location-route-toll.models.js";

const pricingTypes = [
  "per_person",
  "per_group",
  "starting_from",
  "quote_only",
] as const;
const packageStatuses = ["draft", "published", "archived"] as const;

export type PackagePricingType = (typeof pricingTypes)[number];
export type PackageStatus = (typeof packageStatuses)[number];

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

function timeToSeconds(value: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d{1,6})?)?$/.exec(
    value,
  );
  if (!match) {
    throw new Error("Itinerary times must use a valid 24-hour time.");
  }

  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] ?? 0);
}

export class Package extends Model<
  InferAttributes<Package>,
  InferCreationAttributes<Package>
> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare slug: string;
  declare shortDescription: CreationOptional<string | null>;
  declare description: CreationOptional<string | null>;
  declare packageCode: CreationOptional<string | null>;
  declare durationDays: number;
  declare durationNights: number;
  declare pricingType: PackagePricingType;
  declare priceAmount: CreationOptional<string | null>;
  declare currencyCode: CreationOptional<string>;
  declare minParticipants: CreationOptional<number | null>;
  declare maxParticipants: CreationOptional<number | null>;
  declare status: CreationOptional<PackageStatus>;
  declare isFeatured: CreationOptional<boolean>;
  declare metaTitle: CreationOptional<string | null>;
  declare metaDescription: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare images?: NonAttribute<PackageImage[]>;
  declare itineraries?: NonAttribute<PackageItinerary[]>;
  declare inclusions?: NonAttribute<PackageInclusion[]>;
  declare exclusions?: NonAttribute<PackageExclusion[]>;
  declare destinations?: NonAttribute<PackageDestination[]>;
}

export class PackageImage extends Model<
  InferAttributes<PackageImage>,
  InferCreationAttributes<PackageImage>
> {
  declare id: CreationOptional<string>;
  declare packageId: ForeignKey<Package["id"]>;
  declare imageUrl: string;
  declare cloudinaryPublicId: CreationOptional<string | null>;
  declare altText: CreationOptional<string | null>;
  declare isPrimary: CreationOptional<boolean>;
  declare sortOrder: CreationOptional<number>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare package?: NonAttribute<Package>;
}

export class PackageItinerary extends Model<
  InferAttributes<PackageItinerary>,
  InferCreationAttributes<PackageItinerary>
> {
  declare id: CreationOptional<string>;
  declare packageId: ForeignKey<Package["id"]>;
  declare dayNumber: number;
  declare title: string;
  declare description: CreationOptional<string | null>;
  declare startTime: CreationOptional<string | null>;
  declare endTime: CreationOptional<string | null>;
  declare locationId: CreationOptional<ForeignKey<Location["id"]> | null>;
  declare customLocationName: CreationOptional<string | null>;
  declare sortOrder: CreationOptional<number>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare package?: NonAttribute<Package>;
  declare location?: NonAttribute<Location | null>;
}

export class PackageInclusion extends Model<
  InferAttributes<PackageInclusion>,
  InferCreationAttributes<PackageInclusion>
> {
  declare id: CreationOptional<string>;
  declare packageId: ForeignKey<Package["id"]>;
  declare description: string;
  declare sortOrder: CreationOptional<number>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare package?: NonAttribute<Package>;
}

export class PackageExclusion extends Model<
  InferAttributes<PackageExclusion>,
  InferCreationAttributes<PackageExclusion>
> {
  declare id: CreationOptional<string>;
  declare packageId: ForeignKey<Package["id"]>;
  declare description: string;
  declare sortOrder: CreationOptional<number>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare package?: NonAttribute<Package>;
}

export class PackageDestination extends Model<
  InferAttributes<PackageDestination>,
  InferCreationAttributes<PackageDestination>
> {
  declare id: CreationOptional<string>;
  declare packageId: ForeignKey<Package["id"]>;
  declare locationId: CreationOptional<ForeignKey<Location["id"]> | null>;
  declare customDestinationName: CreationOptional<string | null>;
  declare description: CreationOptional<string | null>;
  declare sortOrder: CreationOptional<number>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare package?: NonAttribute<Package>;
  declare location?: NonAttribute<Location | null>;
}

export function initializePackageModels(sequelize: Sequelize): void {
  Package.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      name: { type: DataTypes.STRING(180), allowNull: false },
      slug: {
        type: DataTypes.STRING(180),
        allowNull: false,
        unique: true,
      },
      shortDescription: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: "short_description",
      },
      description: { type: DataTypes.TEXT, allowNull: true },
      packageCode: {
        type: DataTypes.STRING(80),
        allowNull: true,
        unique: true,
        field: "package_code",
      },
      durationDays: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "duration_days",
        validate: { min: 1, isInt: true },
      },
      durationNights: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "duration_nights",
        validate: { min: 0, isInt: true },
      },
      pricingType: {
        type: DataTypes.ENUM(...pricingTypes),
        allowNull: false,
        field: "pricing_type",
      },
      priceAmount: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: true,
        field: "price_amount",
      },
      currencyCode: {
        type: DataTypes.CHAR(3),
        allowNull: false,
        defaultValue: "IDR",
        field: "currency_code",
        validate: { is: /^[A-Z]{3}$/ },
      },
      minParticipants: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: "min_participants",
        validate: { min: 1, max: 60, isInt: true },
      },
      maxParticipants: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: "max_participants",
        validate: { min: 1, max: 60, isInt: true },
      },
      status: {
        type: DataTypes.ENUM(...packageStatuses),
        allowNull: false,
        defaultValue: "draft",
      },
      isFeatured: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: "is_featured",
      },
      metaTitle: {
        type: DataTypes.STRING(255),
        allowNull: true,
        field: "meta_title",
      },
      metaDescription: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: "meta_description",
      },
      createdAt: timestampAttributes().createdAt,
      updatedAt: timestampAttributes().updatedAt,
    },
    {
      sequelize,
      tableName: "packages",
      timestamps: true,
      underscored: true,
      validate: {
        packageValuesAreValid(this: Package) {
          if (typeof this.name !== "string" || !this.name.trim()) {
            throw new Error("Package name cannot be blank.");
          }
          if (!slugPattern.test(this.slug)) {
            throw new Error("Package slug must be lowercase kebab-case.");
          }
          if (
            this.status === "published" &&
            (!this.name.trim() || !slugPattern.test(this.slug))
          ) {
            throw new Error("Published packages require a valid name and slug.");
          }
          if (this.durationNights > this.durationDays) {
            throw new Error("Package nights cannot exceed its duration in days.");
          }
          if (
            this.priceAmount !== null &&
            this.priceAmount !== undefined &&
            (!Number.isFinite(Number(this.priceAmount)) ||
              Number(this.priceAmount) < 0)
          ) {
            throw new Error("Package price must be a nonnegative amount.");
          }
          if (
            this.minParticipants != null &&
            this.maxParticipants != null &&
            this.minParticipants > this.maxParticipants
          ) {
            throw new Error(
              "Minimum participants cannot exceed maximum participants.",
            );
          }
        },
      },
    },
  );

  PackageImage.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      packageId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "package_id",
      },
      imageUrl: { type: DataTypes.TEXT, allowNull: false, field: "image_url" },
      cloudinaryPublicId: {
        type: DataTypes.STRING(255),
        allowNull: true,
        field: "cloudinary_public_id",
      },
      altText: { type: DataTypes.TEXT, allowNull: true, field: "alt_text" },
      isPrimary: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: "is_primary",
      },
      sortOrder: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "sort_order",
        validate: { min: 0, isInt: true },
      },
      createdAt: timestampAttributes().createdAt,
      updatedAt: timestampAttributes().updatedAt,
    },
    {
      sequelize,
      tableName: "package_images",
      timestamps: true,
      underscored: true,
    },
  );

  PackageItinerary.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      packageId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "package_id",
      },
      dayNumber: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "day_number",
        validate: { min: 1, isInt: true },
      },
      title: { type: DataTypes.STRING(180), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      startTime: {
        type: DataTypes.TIME,
        allowNull: true,
        field: "start_time",
      },
      endTime: { type: DataTypes.TIME, allowNull: true, field: "end_time" },
      locationId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: "location_id",
      },
      customLocationName: {
        type: DataTypes.STRING(180),
        allowNull: true,
        field: "custom_location_name",
      },
      sortOrder: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "sort_order",
        validate: { min: 0, isInt: true },
      },
      createdAt: timestampAttributes().createdAt,
      updatedAt: timestampAttributes().updatedAt,
    },
    {
      sequelize,
      tableName: "package_itineraries",
      timestamps: true,
      underscored: true,
      validate: {
        itineraryTimeRangeIsValid(this: PackageItinerary) {
          if (this.startTime != null) {
            timeToSeconds(this.startTime);
          }
          if (this.endTime != null) {
            timeToSeconds(this.endTime);
          }
          if (this.startTime != null && this.endTime != null) {
            if (timeToSeconds(this.endTime) < timeToSeconds(this.startTime)) {
              throw new Error("Itinerary end time cannot be before start time.");
            }
          }
        },
      },
    },
  );

  PackageInclusion.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      packageId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "package_id",
      },
      description: { type: DataTypes.TEXT, allowNull: false },
      sortOrder: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "sort_order",
        validate: { min: 0, isInt: true },
      },
      createdAt: timestampAttributes().createdAt,
      updatedAt: timestampAttributes().updatedAt,
    },
    {
      sequelize,
      tableName: "package_inclusions",
      timestamps: true,
      underscored: true,
    },
  );

  PackageExclusion.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      packageId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "package_id",
      },
      description: { type: DataTypes.TEXT, allowNull: false },
      sortOrder: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "sort_order",
        validate: { min: 0, isInt: true },
      },
      createdAt: timestampAttributes().createdAt,
      updatedAt: timestampAttributes().updatedAt,
    },
    {
      sequelize,
      tableName: "package_exclusions",
      timestamps: true,
      underscored: true,
    },
  );

  PackageDestination.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      packageId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "package_id",
      },
      locationId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: "location_id",
      },
      customDestinationName: {
        type: DataTypes.STRING(180),
        allowNull: true,
        field: "custom_destination_name",
      },
      description: { type: DataTypes.TEXT, allowNull: true },
      sortOrder: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "sort_order",
        validate: { min: 0, isInt: true },
      },
      createdAt: timestampAttributes().createdAt,
      updatedAt: timestampAttributes().updatedAt,
    },
    {
      sequelize,
      tableName: "package_destinations",
      timestamps: true,
      underscored: true,
      validate: {
        destinationIsSpecified(this: PackageDestination) {
          if (
            this.locationId == null &&
            !this.customDestinationName?.trim()
          ) {
            throw new Error(
              "A destination requires a master location or a custom name.",
            );
          }
        },
      },
    },
  );

  Package.hasMany(PackageImage, {
    foreignKey: "packageId",
    as: "images",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  PackageImage.belongsTo(Package, {
    foreignKey: "packageId",
    as: "package",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  Package.hasMany(PackageItinerary, {
    foreignKey: "packageId",
    as: "itineraries",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  PackageItinerary.belongsTo(Package, {
    foreignKey: "packageId",
    as: "package",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  Package.hasMany(PackageInclusion, {
    foreignKey: "packageId",
    as: "inclusions",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  PackageInclusion.belongsTo(Package, {
    foreignKey: "packageId",
    as: "package",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  Package.hasMany(PackageExclusion, {
    foreignKey: "packageId",
    as: "exclusions",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  PackageExclusion.belongsTo(Package, {
    foreignKey: "packageId",
    as: "package",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  Package.hasMany(PackageDestination, {
    foreignKey: "packageId",
    as: "destinations",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  PackageDestination.belongsTo(Package, {
    foreignKey: "packageId",
    as: "package",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });

  Location.hasMany(PackageItinerary, {
    foreignKey: "locationId",
    as: "packageItineraries",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  PackageItinerary.belongsTo(Location, {
    foreignKey: "locationId",
    as: "location",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  Location.hasMany(PackageDestination, {
    foreignKey: "locationId",
    as: "packageDestinations",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  PackageDestination.belongsTo(Location, {
    foreignKey: "locationId",
    as: "location",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
}
