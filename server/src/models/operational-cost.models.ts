import {
  CreationOptional,
  DataTypes,
  ForeignKey,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Op,
  Sequelize,
} from "sequelize";
import {
  fuelTypes,
  VehicleCategory,
  VehicleType,
} from "./vehicle-master.models.js";
import { Location } from "./location-route-toll.models.js";
import type { FuelType } from "./vehicle-master.models.js";
import type { TollVehicleClass } from "./location-route-toll.models.js";

const chargingTypes = ["per_visit", "per_day"] as const;

export type ChargingType = (typeof chargingTypes)[number];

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

export class VehicleOperationalSetting extends Model<
  InferAttributes<VehicleOperationalSetting>,
  InferCreationAttributes<VehicleOperationalSetting>
> {
  declare id: CreationOptional<string>;
  declare vehicleTypeId: ForeignKey<VehicleType["id"]>;
  declare fuelType: FuelType;
  declare fuelConsumptionKmPerLiter: string;
  declare parkingCostPerDay: string;
  declare driverAllowancePerDay: string;
  declare crewAllowancePerDay: string;
  declare operationalBufferPercentage: string;
  declare notes: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare vehicleType?: NonAttribute<VehicleType>;
}

export class ParkingRate extends Model<
  InferAttributes<ParkingRate>,
  InferCreationAttributes<ParkingRate>
> {
  declare id: CreationOptional<string>;
  declare locationId: CreationOptional<ForeignKey<Location["id"]> | null>;
  declare name: string;
  declare vehicleCategoryId: CreationOptional<
    ForeignKey<VehicleCategory["id"]> | null
  >;
  declare price: string;
  declare chargingType: ChargingType;
  declare effectiveFrom: string;
  declare effectiveTo: CreationOptional<string | null>;
  declare notes: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare location?: NonAttribute<Location | null>;
  declare vehicleCategory?: NonAttribute<VehicleCategory | null>;
}

export class CrewType extends Model<
  InferAttributes<CrewType>,
  InferCreationAttributes<CrewType>
> {
  declare id: CreationOptional<string>;
  declare code: string;
  declare name: string;
  declare description: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare allowanceRates?: NonAttribute<CrewAllowanceRate[]>;
}

export class CrewAllowanceRate extends Model<
  InferAttributes<CrewAllowanceRate>,
  InferCreationAttributes<CrewAllowanceRate>
> {
  declare id: CreationOptional<string>;
  declare crewTypeId: ForeignKey<CrewType["id"]>;
  declare vehicleCategoryId: CreationOptional<
    ForeignKey<VehicleCategory["id"]> | null
  >;
  declare dailyRate: string;
  declare effectiveFrom: string;
  declare effectiveTo: CreationOptional<string | null>;
  declare notes: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare crewType?: NonAttribute<CrewType>;
  declare vehicleCategory?: NonAttribute<VehicleCategory | null>;
}

export class OperationalCostSetting extends Model<
  InferAttributes<OperationalCostSetting>,
  InferCreationAttributes<OperationalCostSetting>
> {
  declare id: CreationOptional<string>;
  declare key: string;
  declare value: string;
  declare unit: string;
  declare description: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class VehicleTollClassMapping extends Model<
  InferAttributes<VehicleTollClassMapping>,
  InferCreationAttributes<VehicleTollClassMapping>
> {
  declare id: CreationOptional<string>;
  declare vehicleTypeId: ForeignKey<VehicleType["id"]>;
  declare vehicleClass: TollVehicleClass;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare vehicleType?: NonAttribute<VehicleType>;
}

export function initializeOperationalCostModels(
  sequelize: Sequelize,
): void {
  VehicleOperationalSetting.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
      vehicleTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        unique: true,
        field: "vehicle_type_id",
      },
      fuelType: {
        type: DataTypes.ENUM(...fuelTypes),
        allowNull: false,
        field: "fuel_type",
      },
      fuelConsumptionKmPerLiter: {
        type: DataTypes.DECIMAL(8, 3),
        allowNull: false,
        field: "fuel_consumption_km_per_liter",
      },
      parkingCostPerDay: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        field: "parking_cost_per_day",
      },
      driverAllowancePerDay: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        field: "driver_allowance_per_day",
      },
      crewAllowancePerDay: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        field: "crew_allowance_per_day",
      },
      operationalBufferPercentage: {
        type: DataTypes.DECIMAL(5, 2),
        allowNull: false,
        field: "operational_buffer_percentage",
      },
      notes: { type: DataTypes.TEXT, allowNull: true },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "vehicle_operational_settings",
      timestamps: true,
      underscored: true,
    },
  );

  ParkingRate.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
      locationId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: "location_id",
      },
      name: { type: DataTypes.STRING(180), allowNull: false },
      vehicleCategoryId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: "vehicle_category_id",
      },
      price: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
      chargingType: {
        type: DataTypes.ENUM(...chargingTypes),
        allowNull: false,
        field: "charging_type",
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
      notes: { type: DataTypes.TEXT, allowNull: true },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "parking_rates",
      timestamps: true,
      underscored: true,
    },
  );

  CrewType.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
      code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      name: { type: DataTypes.STRING(150), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "crew_types",
      timestamps: true,
      underscored: true,
    },
  );

  CrewAllowanceRate.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
      crewTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "crew_type_id",
      },
      vehicleCategoryId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: "vehicle_category_id",
      },
      dailyRate: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        field: "daily_rate",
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
      notes: { type: DataTypes.TEXT, allowNull: true },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "crew_allowance_rates",
      timestamps: true,
      underscored: true,
    },
  );

  OperationalCostSetting.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
      key: { type: DataTypes.STRING(100), allowNull: false, unique: true },
      value: { type: DataTypes.DECIMAL(14, 4), allowNull: false },
      unit: { type: DataTypes.STRING(40), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "operational_cost_settings",
      timestamps: true,
      underscored: true,
    },
  );

  VehicleTollClassMapping.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
      vehicleTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "vehicle_type_id",
      },
      vehicleClass: {
        type: DataTypes.ENUM("I", "II", "III", "IV", "V"),
        allowNull: false,
        field: "vehicle_class",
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
      tableName: "vehicle_toll_class_mappings",
      timestamps: true,
      underscored: true,
    },
  );

  VehicleType.hasOne(VehicleOperationalSetting, {
    foreignKey: "vehicleTypeId",
    as: "operationalSetting",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  VehicleOperationalSetting.belongsTo(VehicleType, {
    foreignKey: "vehicleTypeId",
    as: "vehicleType",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });

  Location.hasMany(ParkingRate, {
    foreignKey: "locationId",
    as: "parkingRates",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  ParkingRate.belongsTo(Location, {
    foreignKey: "locationId",
    as: "location",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  VehicleCategory.hasMany(ParkingRate, {
    foreignKey: "vehicleCategoryId",
    as: "parkingRates",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  ParkingRate.belongsTo(VehicleCategory, {
    foreignKey: "vehicleCategoryId",
    as: "vehicleCategory",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });

  CrewType.hasMany(CrewAllowanceRate, {
    foreignKey: "crewTypeId",
    as: "allowanceRates",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  CrewAllowanceRate.belongsTo(CrewType, {
    foreignKey: "crewTypeId",
    as: "crewType",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  VehicleCategory.hasMany(CrewAllowanceRate, {
    foreignKey: "vehicleCategoryId",
    as: "crewAllowanceRates",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  CrewAllowanceRate.belongsTo(VehicleCategory, {
    foreignKey: "vehicleCategoryId",
    as: "vehicleCategory",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  VehicleType.hasMany(VehicleTollClassMapping, {
    foreignKey: "vehicleTypeId",
    as: "tollClassMappings",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  VehicleTollClassMapping.belongsTo(VehicleType, {
    foreignKey: "vehicleTypeId",
    as: "vehicleType",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
}

export async function findApplicableCrewAllowanceRate(
  crewTypeId: string,
  vehicleCategoryId: string | null,
  effectiveOn: string,
): Promise<CrewAllowanceRate | null> {
  const where = {
    crewTypeId,
    isActive: true,
    effectiveFrom: { [Op.lte]: effectiveOn },
    [Op.or]: [
      { effectiveTo: null },
      { effectiveTo: { [Op.gte]: effectiveOn } },
    ],
  };
  if (vehicleCategoryId) {
    const categoryRate = await CrewAllowanceRate.findOne({
      where: { ...where, vehicleCategoryId },
      order: [["effectiveFrom", "DESC"]],
    });

    if (categoryRate) {
      return categoryRate;
    }
  }

  return CrewAllowanceRate.findOne({
    where: { ...where, vehicleCategoryId: null },
    order: [["effectiveFrom", "DESC"]],
  });
}
