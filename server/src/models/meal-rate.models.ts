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
import { CrewType } from "./operational-cost.models.js";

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

export class MealType extends Model<
  InferAttributes<MealType>,
  InferCreationAttributes<MealType>
> {
  declare id: CreationOptional<string>;
  declare code: string;
  declare name: string;
  declare description: CreationOptional<string | null>;
  declare defaultServingsPerDay: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare participantRates?: NonAttribute<ParticipantMealRate[]>;
  declare crewRates?: NonAttribute<CrewMealRate[]>;
}

export class ParticipantMealRate extends Model<
  InferAttributes<ParticipantMealRate>,
  InferCreationAttributes<ParticipantMealRate>
> {
  declare id: CreationOptional<string>;
  declare mealTypeId: ForeignKey<MealType["id"]>;
  declare pricePerServing: string;
  declare effectiveFrom: string;
  declare effectiveTo: CreationOptional<string | null>;
  declare notes: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare mealType?: NonAttribute<MealType>;
}

export class CrewMealRate extends Model<
  InferAttributes<CrewMealRate>,
  InferCreationAttributes<CrewMealRate>
> {
  declare id: CreationOptional<string>;
  declare mealTypeId: ForeignKey<MealType["id"]>;
  declare crewTypeId: ForeignKey<CrewType["id"]>;
  declare pricePerServing: string;
  declare effectiveFrom: string;
  declare effectiveTo: CreationOptional<string | null>;
  declare notes: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare mealType?: NonAttribute<MealType>;
  declare crewType?: NonAttribute<CrewType>;
}

export function initializeMealRateModels(sequelize: Sequelize): void {
  MealType.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      name: { type: DataTypes.STRING(150), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      defaultServingsPerDay: {
        type: DataTypes.DECIMAL(8, 3),
        allowNull: true,
        field: "default_servings_per_day",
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
      tableName: "meal_types",
      timestamps: true,
      underscored: true,
    },
  );

  ParticipantMealRate.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      mealTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "meal_type_id",
      },
      pricePerServing: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        field: "price_per_serving",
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
      tableName: "participant_meal_rates",
      timestamps: true,
      underscored: true,
    },
  );

  CrewMealRate.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      mealTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "meal_type_id",
      },
      crewTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "crew_type_id",
      },
      pricePerServing: {
        type: DataTypes.DECIMAL(14, 2),
        allowNull: false,
        field: "price_per_serving",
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
      tableName: "crew_meal_rates",
      timestamps: true,
      underscored: true,
    },
  );

  MealType.hasMany(ParticipantMealRate, {
    foreignKey: "mealTypeId",
    as: "participantRates",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  ParticipantMealRate.belongsTo(MealType, {
    foreignKey: "mealTypeId",
    as: "mealType",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });

  MealType.hasMany(CrewMealRate, {
    foreignKey: "mealTypeId",
    as: "crewRates",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  CrewMealRate.belongsTo(MealType, {
    foreignKey: "mealTypeId",
    as: "mealType",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  CrewType.hasMany(CrewMealRate, {
    foreignKey: "crewTypeId",
    as: "mealRates",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  CrewMealRate.belongsTo(CrewType, {
    foreignKey: "crewTypeId",
    as: "crewType",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
}

function effectiveOnWhere(effectiveOn: string) {
  return {
    isActive: true,
    effectiveFrom: { [Op.lte]: effectiveOn },
    [Op.or]: [
      { effectiveTo: null },
      { effectiveTo: { [Op.gte]: effectiveOn } },
    ],
  };
}

export async function findApplicableParticipantMealRate(
  mealTypeId: string,
  effectiveOn: string,
): Promise<ParticipantMealRate | null> {
  return ParticipantMealRate.findOne({
    where: { mealTypeId, ...effectiveOnWhere(effectiveOn) },
    order: [["effectiveFrom", "DESC"]],
  });
}

export async function findApplicableCrewMealRate(
  mealTypeId: string,
  crewTypeId: string,
  effectiveOn: string,
): Promise<CrewMealRate | null> {
  return CrewMealRate.findOne({
    where: {
      mealTypeId,
      crewTypeId,
      ...effectiveOnWhere(effectiveOn),
    },
    order: [["effectiveFrom", "DESC"]],
  });
}

export function getConfiguredDefaultServingsPerDay(
  mealType: Pick<MealType, "defaultServingsPerDay">,
): string | null {
  return mealType.defaultServingsPerDay ?? null;
}
