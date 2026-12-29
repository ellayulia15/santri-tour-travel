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

export const fuelTypes = [
  "Solar",
  "Dexlite",
  "Biosolar",
  "Pertalite",
  "Pertamax",
] as const;

const vehicleStatuses = ["available", "maintenance", "inactive"] as const;
const rentalModes = ["with_driver", "self_drive"] as const;

export type FuelType = (typeof fuelTypes)[number];
export type VehicleStatus = (typeof vehicleStatuses)[number];
export type RentalMode = (typeof rentalModes)[number];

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

export class VehicleCategory extends Model<
  InferAttributes<VehicleCategory>,
  InferCreationAttributes<VehicleCategory>
> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare slug: string;
  declare description: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare types?: NonAttribute<VehicleType[]>;
}

export class VehicleType extends Model<
  InferAttributes<VehicleType>,
  InferCreationAttributes<VehicleType>
> {
  declare id: CreationOptional<string>;
  declare categoryId: ForeignKey<VehicleCategory["id"]>;
  declare name: string;
  declare slug: string;
  declare seatCapacity: number;
  declare description: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare category?: NonAttribute<VehicleCategory>;
  declare vehicles?: NonAttribute<Vehicle[]>;
  declare rates?: NonAttribute<VehicleRate[]>;
}

export class Vehicle extends Model<
  InferAttributes<Vehicle>,
  InferCreationAttributes<Vehicle>
> {
  declare id: CreationOptional<string>;
  declare vehicleTypeId: ForeignKey<VehicleType["id"]>;
  declare plateNumber: CreationOptional<string | null>;
  declare vehicleName: CreationOptional<string | null>;
  declare fuelType: FuelType;
  declare kmPerLiter: string;
  declare supportsWithDriver: boolean;
  declare supportsSelfDrive: boolean;
  declare status: CreationOptional<VehicleStatus>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare vehicleType?: NonAttribute<VehicleType>;
}

export class VehicleRate extends Model<
  InferAttributes<VehicleRate>,
  InferCreationAttributes<VehicleRate>
> {
  declare id: CreationOptional<string>;
  declare vehicleTypeId: ForeignKey<VehicleType["id"]>;
  declare rentalMode: RentalMode;
  declare dailyRate: string;
  declare driverDailyRate: CreationOptional<string>;
  declare crewDailyRate: CreationOptional<string>;
  declare effectiveFrom: string;
  declare effectiveTo: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare vehicleType?: NonAttribute<VehicleType>;
}

export class FuelPrice extends Model<
  InferAttributes<FuelPrice>,
  InferCreationAttributes<FuelPrice>
> {
  declare id: CreationOptional<string>;
  declare fuelType: FuelType;
  declare pricePerLiter: string;
  declare effectiveFrom: string;
  declare effectiveTo: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initializeVehicleMasterModels(sequelize: Sequelize): void {
  VehicleCategory.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      name: { type: DataTypes.STRING(150), allowNull: false },
      slug: { type: DataTypes.STRING(120), allowNull: false, unique: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      isActive: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "vehicle_categories",
      timestamps: true,
      underscored: true,
    },
  );

  VehicleType.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      categoryId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "category_id",
      },
      name: { type: DataTypes.STRING(150), allowNull: false },
      slug: { type: DataTypes.STRING(120), allowNull: false, unique: true },
      seatCapacity: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "seat_capacity",
      },
      description: { type: DataTypes.TEXT, allowNull: true },
      isActive: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "vehicle_types",
      timestamps: true,
      underscored: true,
    },
  );

  Vehicle.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      vehicleTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "vehicle_type_id",
      },
      plateNumber: {
        type: DataTypes.STRING(20),
        allowNull: true,
        unique: true,
        field: "plate_number",
      },
      vehicleName: {
        type: DataTypes.STRING(150),
        allowNull: true,
        field: "vehicle_name",
      },
      fuelType: {
        type: DataTypes.ENUM(...fuelTypes),
        allowNull: false,
        field: "fuel_type",
      },
      kmPerLiter: {
        type: DataTypes.DECIMAL(8, 3),
        allowNull: false,
        field: "km_per_liter",
      },
      supportsWithDriver: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        field: "supports_with_driver",
      },
      supportsSelfDrive: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        field: "supports_self_drive",
      },
      status: {
        type: DataTypes.ENUM(...vehicleStatuses),
        allowNull: false,
        defaultValue: "available",
      },
      isActive: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "vehicles",
      timestamps: true,
      underscored: true,
    },
  );

  VehicleRate.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      vehicleTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "vehicle_type_id",
      },
      rentalMode: {
        type: DataTypes.ENUM(...rentalModes),
        allowNull: false,
        field: "rental_mode",
      },
      dailyRate: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        field: "daily_rate",
      },
      driverDailyRate: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        defaultValue: 0,
        field: "driver_daily_rate",
      },
      crewDailyRate: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        defaultValue: 0,
        field: "crew_daily_rate",
      },
      effectiveFrom: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        field: "effective_from",
      },
      effectiveTo: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        field: "effective_to",
      },
      isActive: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "vehicle_rates",
      timestamps: true,
      underscored: true,
    },
  );

  FuelPrice.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      fuelType: {
        type: DataTypes.ENUM(...fuelTypes),
        allowNull: false,
        field: "fuel_type",
      },
      pricePerLiter: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
        field: "price_per_liter",
      },
      effectiveFrom: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        field: "effective_from",
      },
      effectiveTo: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        field: "effective_to",
      },
      isActive: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "fuel_prices",
      timestamps: true,
      underscored: true,
    },
  );

  VehicleCategory.hasMany(VehicleType, {
    foreignKey: "categoryId",
    as: "types",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  VehicleType.belongsTo(VehicleCategory, {
    foreignKey: "categoryId",
    as: "category",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  VehicleType.hasMany(Vehicle, {
    foreignKey: "vehicleTypeId",
    as: "vehicles",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  Vehicle.belongsTo(VehicleType, {
    foreignKey: "vehicleTypeId",
    as: "vehicleType",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  VehicleType.hasMany(VehicleRate, {
    foreignKey: "vehicleTypeId",
    as: "rates",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  VehicleRate.belongsTo(VehicleType, {
    foreignKey: "vehicleTypeId",
    as: "vehicleType",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
}
