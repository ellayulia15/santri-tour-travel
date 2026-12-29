import { randomBytes } from "node:crypto";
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
import { Vehicle, VehicleType } from "./vehicle-master.models.js";

const calculationTypes = ["vehicle_rental", "tour_package"] as const;
const calculationStatuses = ["draft", "calculated", "expired"] as const;
const rentalModes = ["with_driver", "self_drive"] as const;

export const HARD_MAX_PARTICIPANTS = 60;

export type CalculationType = (typeof calculationTypes)[number];
export type CalculationStatus = (typeof calculationStatuses)[number];
export type CalculationRentalMode = (typeof rentalModes)[number];
export type CalculatorSettingValue = number | boolean;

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

export class CalculatorSetting extends Model<
  InferAttributes<CalculatorSetting>,
  InferCreationAttributes<CalculatorSetting>
> {
  declare id: CreationOptional<string>;
  declare key: string;
  declare value: CreationOptional<unknown>;
  declare description: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class TravelCalculation extends Model<
  InferAttributes<TravelCalculation>,
  InferCreationAttributes<TravelCalculation>
> {
  declare id: CreationOptional<string>;
  declare referenceCode: string;
  declare calculationType: CalculationType;
  declare status: CreationOptional<CalculationStatus>;
  declare originLocationId: CreationOptional<ForeignKey<Location["id"]> | null>;
  declare destinationLocationId: CreationOptional<
    ForeignKey<Location["id"]> | null
  >;
  declare startDate: CreationOptional<string | null>;
  declare endDate: CreationOptional<string | null>;
  declare participantCount: CreationOptional<number | null>;
  declare durationDays: CreationOptional<number | null>;
  declare durationNights: CreationOptional<number | null>;
  declare inputSnapshot: unknown;
  declare resultSnapshot: CreationOptional<unknown>;
  declare pricingSnapshot: CreationOptional<unknown>;
  declare totalAmount: CreationOptional<string | null>;
  declare currency: CreationOptional<string>;
  declare calculatedAt: CreationOptional<Date | null>;
  declare expiresAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare originLocation?: NonAttribute<Location | null>;
  declare destinationLocation?: NonAttribute<Location | null>;
  declare vehicles?: NonAttribute<CalculationVehicle[]>;
  declare costItems?: NonAttribute<CalculationCostItem[]>;
}

export class CalculationVehicle extends Model<
  InferAttributes<CalculationVehicle>,
  InferCreationAttributes<CalculationVehicle>
> {
  declare id: CreationOptional<string>;
  declare travelCalculationId: ForeignKey<TravelCalculation["id"]>;
  declare vehicleId: CreationOptional<ForeignKey<Vehicle["id"]> | null>;
  declare vehicleTypeId: ForeignKey<VehicleType["id"]>;
  declare quantity: number;
  declare passengerCapacityPerUnit: number;
  declare totalPassengerCapacity: number;
  declare rentalMode: CalculationRentalMode;
  declare dailyRateSnapshot: string;
  declare driverDailyRateSnapshot: string;
  declare crewDailyRateSnapshot: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare calculation?: NonAttribute<TravelCalculation>;
  declare vehicle?: NonAttribute<Vehicle | null>;
  declare vehicleType?: NonAttribute<VehicleType>;
}

export class CalculationCostItem extends Model<
  InferAttributes<CalculationCostItem>,
  InferCreationAttributes<CalculationCostItem>
> {
  declare id: CreationOptional<string>;
  declare travelCalculationId: ForeignKey<TravelCalculation["id"]>;
  declare category: string;
  declare itemCode: string;
  declare itemName: string;
  declare quantity: string;
  declare unit: CreationOptional<string | null>;
  declare unitPrice: string;
  declare subtotal: string;
  declare includeInTotal: CreationOptional<boolean>;
  declare metadata: CreationOptional<unknown>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare calculation?: NonAttribute<TravelCalculation>;
}

export function initializeCalculatorModels(sequelize: Sequelize): void {
  CalculatorSetting.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      key: { type: DataTypes.STRING(120), allowNull: false, unique: true },
      value: { type: DataTypes.JSONB, allowNull: true },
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
      tableName: "calculator_settings",
      timestamps: true,
      underscored: true,
      validate: {
        valueMatchesKey(this: CalculatorSetting) {
          validateCalculatorSettingValue(this.key, this.value);
        },
      },
    },
  );

  TravelCalculation.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      referenceCode: {
        type: DataTypes.STRING(25),
        allowNull: false,
        unique: true,
        field: "reference_code",
        validate: { is: /^CALC-[A-F0-9]{20}$/ },
      },
      calculationType: {
        type: DataTypes.ENUM(...calculationTypes),
        allowNull: false,
        field: "calculation_type",
      },
      status: {
        type: DataTypes.ENUM(...calculationStatuses),
        allowNull: false,
        defaultValue: "draft",
      },
      originLocationId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: "origin_location_id",
      },
      destinationLocationId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: "destination_location_id",
      },
      startDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        field: "start_date",
      },
      endDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        field: "end_date",
      },
      participantCount: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: "participant_count",
      },
      durationDays: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: "duration_days",
      },
      durationNights: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: "duration_nights",
      },
      inputSnapshot: {
        type: DataTypes.JSONB,
        allowNull: false,
        field: "input_snapshot",
      },
      resultSnapshot: {
        type: DataTypes.JSONB,
        allowNull: true,
        field: "result_snapshot",
      },
      pricingSnapshot: {
        type: DataTypes.JSONB,
        allowNull: true,
        field: "pricing_snapshot",
      },
      totalAmount: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: true,
        field: "total_amount",
        validate: { min: 0 },
      },
      currency: {
        type: DataTypes.STRING(3),
        allowNull: false,
        defaultValue: "IDR",
      },
      calculatedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "calculated_at",
      },
      expiresAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "expires_at",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "travel_calculations",
      timestamps: true,
      underscored: true,
      validate: {
        participantCountMatchesType(this: TravelCalculation) {
          validateCalculationParticipantCount(
            this.calculationType,
            this.participantCount ?? null,
          );
        },
        travelDatesAndDurations(this: TravelCalculation) {
          validateTravelDatesAndDurations(
            this.startDate ?? null,
            this.endDate ?? null,
            this.durationDays ?? null,
            this.durationNights ?? null,
          );
        },
        snapshotsAreObjects(this: TravelCalculation) {
          assertJsonObjectSnapshot(this.inputSnapshot, "input_snapshot");
          if (this.resultSnapshot !== null && this.resultSnapshot !== undefined) {
            assertJsonObjectSnapshot(this.resultSnapshot, "result_snapshot");
          }
          if (this.pricingSnapshot !== null && this.pricingSnapshot !== undefined) {
            assertJsonObjectSnapshot(this.pricingSnapshot, "pricing_snapshot");
          }
        },
        calculatedStateIsComplete(this: TravelCalculation) {
          if (
            this.status === "calculated" &&
            (this.resultSnapshot === null ||
              this.resultSnapshot === undefined ||
              this.pricingSnapshot === null ||
              this.pricingSnapshot === undefined ||
              this.totalAmount === null ||
              this.totalAmount === undefined ||
              this.calculatedAt === null ||
              this.calculatedAt === undefined)
          ) {
            throw new Error(
              "Calculated records require result/pricing snapshots, total, and calculated_at.",
            );
          }
        },
      },
    },
  );

  CalculationVehicle.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      travelCalculationId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "travel_calculation_id",
      },
      vehicleId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: "vehicle_id",
      },
      vehicleTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "vehicle_type_id",
      },
      quantity: {
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: { min: 1, isInt: true },
      },
      passengerCapacityPerUnit: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "passenger_capacity_per_unit",
        validate: { min: 1, isInt: true },
      },
      totalPassengerCapacity: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "total_passenger_capacity",
        validate: { min: 1, isInt: true },
      },
      rentalMode: {
        type: DataTypes.ENUM(...rentalModes),
        allowNull: false,
        field: "rental_mode",
      },
      dailyRateSnapshot: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        field: "daily_rate_snapshot",
        validate: { min: 0 },
      },
      driverDailyRateSnapshot: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        field: "driver_daily_rate_snapshot",
        validate: { min: 0 },
      },
      crewDailyRateSnapshot: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        field: "crew_daily_rate_snapshot",
        validate: { min: 0 },
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "calculation_vehicles",
      timestamps: true,
      underscored: true,
      validate: {
        capacityMatchesQuantity(this: CalculationVehicle) {
          validateCalculationVehicleCapacity(this);
        },
      },
    },
  );

  CalculationCostItem.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      travelCalculationId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "travel_calculation_id",
      },
      category: { type: DataTypes.STRING(40), allowNull: false },
      itemCode: {
        type: DataTypes.STRING(80),
        allowNull: false,
        field: "item_code",
      },
      itemName: {
        type: DataTypes.STRING(180),
        allowNull: false,
        field: "item_name",
      },
      quantity: {
        type: DataTypes.DECIMAL(14, 3),
        allowNull: false,
        validate: { min: 0 },
      },
      unit: { type: DataTypes.STRING(40), allowNull: true },
      unitPrice: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        field: "unit_price",
        validate: { min: 0 },
      },
      subtotal: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        validate: { min: 0 },
      },
      includeInTotal: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
        field: "include_in_total",
      },
      metadata: { type: DataTypes.JSONB, allowNull: true },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "calculation_cost_items",
      timestamps: true,
      underscored: true,
      validate: {
        metadataIsObject(this: CalculationCostItem) {
          if (this.metadata !== null && this.metadata !== undefined) {
            assertJsonObjectSnapshot(this.metadata, "metadata");
          }
        },
      },
    },
  );

  Location.hasMany(TravelCalculation, {
    foreignKey: "originLocationId",
    as: "originCalculations",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  Location.hasMany(TravelCalculation, {
    foreignKey: "destinationLocationId",
    as: "destinationCalculations",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  TravelCalculation.belongsTo(Location, {
    foreignKey: "originLocationId",
    as: "originLocation",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  TravelCalculation.belongsTo(Location, {
    foreignKey: "destinationLocationId",
    as: "destinationLocation",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  TravelCalculation.hasMany(CalculationVehicle, {
    foreignKey: "travelCalculationId",
    as: "vehicles",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  CalculationVehicle.belongsTo(TravelCalculation, {
    foreignKey: "travelCalculationId",
    as: "calculation",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  TravelCalculation.hasMany(CalculationCostItem, {
    foreignKey: "travelCalculationId",
    as: "costItems",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  CalculationCostItem.belongsTo(TravelCalculation, {
    foreignKey: "travelCalculationId",
    as: "calculation",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  Vehicle.hasMany(CalculationVehicle, {
    foreignKey: "vehicleId",
    as: "calculationVehicles",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  CalculationVehicle.belongsTo(Vehicle, {
    foreignKey: "vehicleId",
    as: "vehicle",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  VehicleType.hasMany(CalculationVehicle, {
    foreignKey: "vehicleTypeId",
    as: "calculationVehicles",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  CalculationVehicle.belongsTo(VehicleType, {
    foreignKey: "vehicleTypeId",
    as: "vehicleType",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
}

export function validateCalculatorSettingValue(
  key: string,
  value: unknown,
): CalculatorSettingValue | null {
  switch (key) {
    case "max_participants":
      if (value === null || value === undefined) {
        return null;
      }
      if (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 1 &&
        value <= HARD_MAX_PARTICIPANTS
      ) {
        return value;
      }
      throw new TypeError(
        `max_participants must be an integer from 1 to ${HARD_MAX_PARTICIPANTS}.`,
      );
    case "allow_customer_adjust_meal_quantity":
    case "require_confirmation_when_route_unavailable":
    case "require_confirmation_when_toll_rate_unavailable":
    case "require_confirmation_when_meal_rate_unavailable":
    case "require_confirmation_when_lodging_rate_unavailable":
      if (value === null || value === undefined) {
        return null;
      }
      if (typeof value === "boolean") {
        return value;
      }
      throw new TypeError(`${key} must be a boolean.`);
    case "default_calculation_expiry_hours":
      if (value === null || value === undefined) {
        return null;
      }
      if (typeof value === "number" && Number.isInteger(value) && value > 0) {
        return value;
      }
      throw new TypeError(
        "default_calculation_expiry_hours must be a positive integer.",
      );
    case "route_distance_buffer_percentage":
      if (value === null || value === undefined) {
        return null;
      }
      if (
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0 &&
        value <= 100
      ) {
        return value;
      }
      throw new TypeError(
        "route_distance_buffer_percentage must be a number from 0 to 100.",
      );
    case "allow_customer_adjust_room_count":
      throw new TypeError(
        "allow_customer_adjust_room_count is managed in lodging_settings.",
      );
    default:
      throw new TypeError(`Unsupported calculator setting key: ${key}.`);
  }
}

export function readCalculatorSettingValue(
  setting:
    | Pick<CalculatorSetting, "key" | "value" | "isActive">
    | null
    | undefined,
): CalculatorSettingValue | null {
  if (!setting || !setting.isActive) {
    return null;
  }

  return validateCalculatorSettingValue(setting.key, setting.value);
}

export function resolveParticipantLimit(
  setting:
    | Pick<CalculatorSetting, "key" | "value" | "isActive">
    | null
    | undefined,
): number {
  if (!setting) {
    return HARD_MAX_PARTICIPANTS;
  }
  if (setting.key !== "max_participants") {
    throw new TypeError("Expected the max_participants calculator setting.");
  }

  const value = readCalculatorSettingValue(setting);
  if (value === null) {
    return HARD_MAX_PARTICIPANTS;
  }
  if (typeof value !== "number") {
    throw new TypeError("max_participants must be numeric.");
  }

  return Math.min(value, HARD_MAX_PARTICIPANTS);
}

export function validateCalculationParticipantCount(
  calculationType: CalculationType,
  participantCount: number | null,
): void {
  if (participantCount === null) {
    if (calculationType === "tour_package") {
      throw new RangeError("Tour package calculations require participants.");
    }
    return;
  }

  if (
    !Number.isInteger(participantCount) ||
    participantCount < 1 ||
    participantCount > HARD_MAX_PARTICIPANTS
  ) {
    throw new RangeError(
      `Participant count must be an integer from 1 to ${HARD_MAX_PARTICIPANTS}.`,
    );
  }
}

function parseDateOnly(date: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {
    throw new TypeError("Travel dates must use YYYY-MM-DD.");
  }

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const parsed = new Date(0);
  parsed.setUTCHours(0, 0, 0, 0);
  parsed.setUTCFullYear(year, month - 1, day);

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new RangeError("Travel date is not a valid calendar date.");
  }

  return parsed.getTime();
}

export function calculateDurationNights(
  startDate: string,
  endDate: string,
): number {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  const nights = (end - start) / 86_400_000;

  if (!Number.isInteger(nights) || nights < 0) {
    throw new RangeError("End date must be on or after start date.");
  }

  return nights;
}

export function validateTravelDatesAndDurations(
  startDate: string | null,
  endDate: string | null,
  durationDays: number | null,
  durationNights: number | null,
): void {
  if (startDate !== null) {
    parseDateOnly(startDate);
  }
  if (endDate !== null) {
    parseDateOnly(endDate);
  }
  if (startDate !== null && endDate !== null) {
    const nights = calculateDurationNights(startDate, endDate);
    if (durationNights !== null && durationNights !== nights) {
      throw new RangeError(
        "Duration nights must match the selected travel dates.",
      );
    }
  }
  if (
    durationDays !== null &&
    (!Number.isInteger(durationDays) || durationDays <= 0)
  ) {
    throw new RangeError("Duration days must be a positive integer.");
  }
  if (
    durationNights !== null &&
    (!Number.isInteger(durationNights) || durationNights < 0)
  ) {
    throw new RangeError("Duration nights must be a nonnegative integer.");
  }
}

export function generateCalculationReferenceCode(): string {
  return `CALC-${randomBytes(10).toString("hex").toUpperCase()}`;
}

export function isJsonObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function assertJsonObjectSnapshot(
  value: unknown,
  name: string,
): asserts value is Record<string, unknown> {
  if (!isJsonObject(value)) {
    throw new TypeError(`${name} must be a JSON object.`);
  }
}

export function createPricingSnapshot(
  snapshot: unknown,
): Record<string, unknown> {
  assertJsonObjectSnapshot(snapshot, "pricing_snapshot");
  return structuredClone(snapshot);
}

export interface CalculationVehicleCapacityInput {
  quantity: number;
  passengerCapacityPerUnit: number;
  totalPassengerCapacity: number;
}

export function validateCalculationVehicleCapacity(
  vehicle: CalculationVehicleCapacityInput,
): void {
  if (!Number.isInteger(vehicle.quantity) || vehicle.quantity <= 0) {
    throw new RangeError("Vehicle quantity must be a positive integer.");
  }
  if (
    !Number.isInteger(vehicle.passengerCapacityPerUnit) ||
    vehicle.passengerCapacityPerUnit <= 0
  ) {
    throw new RangeError(
      "Passenger capacity per unit must be a positive integer.",
    );
  }

  const expectedCapacity =
    vehicle.quantity * vehicle.passengerCapacityPerUnit;
  if (
    expectedCapacity > 2_147_483_647 ||
    vehicle.totalPassengerCapacity !== expectedCapacity
  ) {
    throw new RangeError(
      "Total passenger capacity must match quantity multiplied by per-unit capacity.",
    );
  }
}

export function assertVehicleCapacityForParticipants(
  participantCount: number,
  vehicles: readonly CalculationVehicleCapacityInput[],
): number {
  validateCalculationParticipantCount("tour_package", participantCount);
  const totalCapacity = vehicles.reduce((capacity, vehicle) => {
    validateCalculationVehicleCapacity(vehicle);
    return capacity + vehicle.totalPassengerCapacity;
  }, 0);

  if (totalCapacity < participantCount) {
    throw new RangeError("Selected vehicles do not have enough capacity.");
  }

  return totalCapacity;
}

function amountToMinorUnits(amount: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount);
  if (!match) {
    throw new TypeError("Calculation amounts must be nonnegative DECIMAL values.");
  }

  const wholePart = match[1].replace(/^0+(?=\d)/, "");
  if (wholePart.length > 12) {
    throw new RangeError("Calculation amount exceeds DECIMAL(14, 2).");
  }

  const fractionalPart = (match[2] ?? "").padEnd(2, "0");
  return BigInt(wholePart) * 100n + BigInt(fractionalPart);
}

function minorUnitsToAmount(amount: bigint): string {
  if (amount > 99_999_999_999_999n) {
    throw new RangeError("Calculation total exceeds DECIMAL(14, 2).");
  }

  const wholePart = (amount / 100n).toString();
  const fractionalPart = (amount % 100n).toString().padStart(2, "0");
  return `${wholePart}.${fractionalPart}`;
}

export function sumIncludedCalculationCostItems(
  items: readonly Pick<
    CalculationCostItem,
    "subtotal" | "includeInTotal"
  >[],
): string {
  const sum = items.reduce(
    (total, item) =>
      item.includeInTotal ? total + amountToMinorUnits(item.subtotal) : total,
    0n,
  );

  return minorUnitsToAmount(sum);
}

export function assertCalculationTotalMatchesItems(
  totalAmount: string,
  items: readonly Pick<
    CalculationCostItem,
    "subtotal" | "includeInTotal"
  >[],
): void {
  if (amountToMinorUnits(totalAmount) !== amountToMinorUnits(
    sumIncludedCalculationCostItems(items),
  )) {
    throw new RangeError(
      "Calculation total must match the sum of included cost items.",
    );
  }
}
