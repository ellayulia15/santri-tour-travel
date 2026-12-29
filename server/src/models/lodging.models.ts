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

export class LodgingType extends Model<
  InferAttributes<LodgingType>,
  InferCreationAttributes<LodgingType>
> {
  declare id: CreationOptional<string>;
  declare code: string;
  declare name: string;
  declare description: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare roomTypes?: NonAttribute<LodgingRoomType[]>;
}

export class LodgingRoomType extends Model<
  InferAttributes<LodgingRoomType>,
  InferCreationAttributes<LodgingRoomType>
> {
  declare id: CreationOptional<string>;
  declare lodgingTypeId: ForeignKey<LodgingType["id"]>;
  declare code: string;
  declare name: string;
  declare description: CreationOptional<string | null>;
  declare standardOccupancy: number;
  declare maxOccupancy: number;
  declare isCrewEligible: CreationOptional<boolean>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare lodgingType?: NonAttribute<LodgingType>;
  declare rates?: NonAttribute<LodgingRate[]>;
}

export class LodgingRate extends Model<
  InferAttributes<LodgingRate>,
  InferCreationAttributes<LodgingRate>
> {
  declare id: CreationOptional<string>;
  declare lodgingRoomTypeId: ForeignKey<LodgingRoomType["id"]>;
  declare pricePerNight: string;
  declare effectiveFrom: string;
  declare effectiveTo: CreationOptional<string | null>;
  declare notes: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare roomType?: NonAttribute<LodgingRoomType>;
}

export class LodgingSetting extends Model<
  InferAttributes<LodgingSetting>,
  InferCreationAttributes<LodgingSetting>
> {
  declare id: CreationOptional<string>;
  declare key: string;
  declare value: CreationOptional<unknown | null>;
  declare description: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initializeLodgingModels(sequelize: Sequelize): void {
  LodgingType.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      name: { type: DataTypes.STRING(150), allowNull: false },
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
      tableName: "lodging_types",
      timestamps: true,
      underscored: true,
    },
  );

  LodgingRoomType.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      lodgingTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "lodging_type_id",
      },
      code: { type: DataTypes.STRING(80), allowNull: false },
      name: { type: DataTypes.STRING(180), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      standardOccupancy: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "standard_occupancy",
        validate: { min: 1, isInt: true },
      },
      maxOccupancy: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "max_occupancy",
        validate: { min: 1, isInt: true },
      },
      isCrewEligible: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
        field: "is_crew_eligible",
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
      tableName: "lodging_room_types",
      timestamps: true,
      underscored: true,
      validate: {
        maxOccupancyAtLeastStandard(this: LodgingRoomType) {
          validateLodgingOccupancy(
            this.standardOccupancy,
            this.maxOccupancy,
          );
        },
      },
    },
  );

  LodgingRate.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      lodgingRoomTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "lodging_room_type_id",
      },
      pricePerNight: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        field: "price_per_night",
        validate: { min: 0 },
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
      isActive: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "lodging_rates",
      timestamps: true,
      underscored: true,
    },
  );

  LodgingSetting.init(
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
      tableName: "lodging_settings",
      timestamps: true,
      underscored: true,
    },
  );

  LodgingType.hasMany(LodgingRoomType, {
    foreignKey: "lodgingTypeId",
    as: "roomTypes",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  LodgingRoomType.belongsTo(LodgingType, {
    foreignKey: "lodgingTypeId",
    as: "lodgingType",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  LodgingRoomType.hasMany(LodgingRate, {
    foreignKey: "lodgingRoomTypeId",
    as: "rates",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  LodgingRate.belongsTo(LodgingRoomType, {
    foreignKey: "lodgingRoomTypeId",
    as: "roomType",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
}

export function validateLodgingOccupancy(
  standardOccupancy: number,
  maxOccupancy: number,
): void {
  if (!Number.isInteger(standardOccupancy) || standardOccupancy <= 0) {
    throw new RangeError("Standard occupancy must be a positive integer.");
  }

  if (!Number.isInteger(maxOccupancy) || maxOccupancy < standardOccupancy) {
    throw new RangeError(
      "Maximum occupancy must be an integer at least as large as standard occupancy.",
    );
  }
}

export function calculateMinimumRoomCount(
  participantCount: number,
  standardOccupancy: number,
): number {
  if (!Number.isInteger(participantCount) || participantCount < 0) {
    throw new RangeError("Participant count must be a nonnegative integer.");
  }
  if (!Number.isInteger(standardOccupancy) || standardOccupancy <= 0) {
    throw new RangeError("Standard occupancy must be a positive integer.");
  }

  return Math.ceil(participantCount / standardOccupancy);
}

export interface LodgingRoomCapacitySelection {
  roomCount: number;
  maxOccupancy: number;
}

export function validateLodgingCapacity(
  participantCount: number,
  selections: readonly LodgingRoomCapacitySelection[],
): void {
  if (!Number.isInteger(participantCount) || participantCount < 0) {
    throw new RangeError("Participant count must be a nonnegative integer.");
  }

  const totalCapacity = selections.reduce((capacity, selection) => {
    if (!Number.isInteger(selection.roomCount) || selection.roomCount < 0) {
      throw new RangeError("Room count must be a nonnegative integer.");
    }
    if (
      !Number.isInteger(selection.maxOccupancy) ||
      selection.maxOccupancy <= 0
    ) {
      throw new RangeError("Maximum occupancy must be a positive integer.");
    }

    return capacity + selection.roomCount * selection.maxOccupancy;
  }, 0);

  if (totalCapacity < participantCount) {
    throw new RangeError("Selected rooms do not have enough guest capacity.");
  }
}

export async function findApplicableLodgingRate(
  lodgingRoomTypeId: string,
  effectiveOn: string,
): Promise<LodgingRate | null> {
  return LodgingRate.findOne({
    where: {
      lodgingRoomTypeId,
      isActive: true,
      effectiveFrom: { [Op.lte]: effectiveOn },
      [Op.or]: [
        { effectiveTo: null },
        { effectiveTo: { [Op.gte]: effectiveOn } },
      ],
    },
    order: [["effectiveFrom", "DESC"]],
  });
}

export function readLodgingSettingValue<T>(
  setting: Pick<LodgingSetting, "value"> | null | undefined,
  isExpectedType: (value: unknown) => value is T,
): T | null {
  const value = setting?.value;
  if (value === null || value === undefined) {
    return null;
  }
  if (!isExpectedType(value)) {
    throw new TypeError("Lodging setting value has an unexpected type.");
  }

  return value;
}
