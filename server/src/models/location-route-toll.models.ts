import {
  CreationOptional,
  DataTypes,
  ForeignKey,
  InferAttributes,
  InferCreationAttributes,
  literal,
  Model,
  NonAttribute,
  Sequelize,
} from "sequelize";

const tollVerificationStatuses = ["verified", "needs_confirmation"] as const;
const tollVehicleClasses = ["I", "II", "III", "IV", "V"] as const;

export type TollVerificationStatus = (typeof tollVerificationStatuses)[number];
export type TollVehicleClass = (typeof tollVehicleClasses)[number];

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

export class Location extends Model<
  InferAttributes<Location>,
  InferCreationAttributes<Location>
> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare province: string;
  declare regency: string;
  declare district: CreationOptional<string | null>;
  declare village: CreationOptional<string | null>;
  declare address: CreationOptional<string | null>;
  declare latitude: CreationOptional<string | null>;
  declare longitude: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare originRoutes?: NonAttribute<Route[]>;
  declare destinationRoutes?: NonAttribute<Route[]>;
  declare originTollRoutes?: NonAttribute<TollRoute[]>;
  declare destinationTollRoutes?: NonAttribute<TollRoute[]>;
}

export class Route extends Model<
  InferAttributes<Route>,
  InferCreationAttributes<Route>
> {
  declare id: CreationOptional<string>;
  declare originLocationId: ForeignKey<Location["id"]>;
  declare destinationLocationId: ForeignKey<Location["id"]>;
  declare distanceKm: string;
  declare estimatedDurationMinutes: CreationOptional<number | null>;
  declare notes: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare originLocation?: NonAttribute<Location>;
  declare destinationLocation?: NonAttribute<Location>;
}

export class RouteCache extends Model<
  InferAttributes<RouteCache>,
  InferCreationAttributes<RouteCache>
> {
  declare id: CreationOptional<string>;
  declare cacheKey: string;
  declare provider: string;
  declare profile: string;
  declare originLatitude: string;
  declare originLongitude: string;
  declare destinationLatitude: string;
  declare destinationLongitude: string;
  declare distanceKm: string;
  declare durationMinutes: number;
  declare geometry: CreationOptional<unknown | null>;
  declare fetchedAt: CreationOptional<Date>;
  declare expiresAt: Date;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class TollRoute extends Model<
  InferAttributes<TollRoute>,
  InferCreationAttributes<TollRoute>
> {
  declare id: CreationOptional<string>;
  declare originLocationId: ForeignKey<Location["id"]>;
  declare destinationLocationId: ForeignKey<Location["id"]>;
  declare name: string;
  declare dataSource: string;
  declare verificationStatus: TollVerificationStatus;
  declare notes: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare originLocation?: NonAttribute<Location>;
  declare destinationLocation?: NonAttribute<Location>;
  declare segments?: NonAttribute<TollSegment[]>;
}

export class TollSegment extends Model<
  InferAttributes<TollSegment>,
  InferCreationAttributes<TollSegment>
> {
  declare id: CreationOptional<string>;
  declare tollRouteId: ForeignKey<TollRoute["id"]>;
  declare sequence: number;
  declare entryGate: string;
  declare exitGate: string;
  declare notes: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare tollRoute?: NonAttribute<TollRoute>;
  declare rates?: NonAttribute<TollSegmentRate[]>;
}

export class TollSegmentRate extends Model<
  InferAttributes<TollSegmentRate>,
  InferCreationAttributes<TollSegmentRate>
> {
  declare id: CreationOptional<string>;
  declare tollSegmentId: ForeignKey<TollSegment["id"]>;
  declare vehicleClass: TollVehicleClass;
  declare price: string;
  declare effectiveFrom: string;
  declare effectiveTo: CreationOptional<string | null>;
  declare dataSource: string;
  declare verifiedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare tollSegment?: NonAttribute<TollSegment>;
}

export function initializeLocationRouteTollModels(
  sequelize: Sequelize,
): void {
  Location.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
      name: { type: DataTypes.STRING(180), allowNull: false },
      province: { type: DataTypes.STRING(120), allowNull: false },
      regency: { type: DataTypes.STRING(120), allowNull: false },
      district: { type: DataTypes.STRING(120), allowNull: true },
      village: { type: DataTypes.STRING(120), allowNull: true },
      address: { type: DataTypes.TEXT, allowNull: true },
      latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
      longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "locations",
      timestamps: true,
      underscored: true,
    },
  );

  Route.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
      originLocationId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "origin_location_id",
      },
      destinationLocationId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "destination_location_id",
      },
      distanceKm: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
        field: "distance_km",
      },
      estimatedDurationMinutes: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: "estimated_duration_minutes",
      },
      notes: { type: DataTypes.TEXT, allowNull: true },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestampAttributes(),
    },
    { sequelize, tableName: "routes", timestamps: true, underscored: true },
  );

  RouteCache.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
      cacheKey: {
        type: DataTypes.STRING(255),
        allowNull: false,
        unique: true,
        field: "cache_key",
      },
      provider: { type: DataTypes.STRING(100), allowNull: false },
      profile: { type: DataTypes.STRING(100), allowNull: false },
      originLatitude: {
        type: DataTypes.DECIMAL(10, 7),
        allowNull: false,
        field: "origin_latitude",
      },
      originLongitude: {
        type: DataTypes.DECIMAL(10, 7),
        allowNull: false,
        field: "origin_longitude",
      },
      destinationLatitude: {
        type: DataTypes.DECIMAL(10, 7),
        allowNull: false,
        field: "destination_latitude",
      },
      destinationLongitude: {
        type: DataTypes.DECIMAL(10, 7),
        allowNull: false,
        field: "destination_longitude",
      },
      distanceKm: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
        field: "distance_km",
      },
      durationMinutes: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "duration_minutes",
      },
      geometry: { type: DataTypes.JSONB, allowNull: true },
      fetchedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: "fetched_at",
      },
      expiresAt: { type: DataTypes.DATE, allowNull: false, field: "expires_at" },
      createdAt: timestampAttributes().createdAt,
      updatedAt: timestampAttributes().updatedAt,
    },
    {
      sequelize,
      tableName: "route_cache",
      timestamps: true,
      underscored: true,
      defaultScope: {
        where: literal('"expires_at" > CURRENT_TIMESTAMP'),
      },
    },
  );

  TollRoute.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
      originLocationId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "origin_location_id",
      },
      destinationLocationId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "destination_location_id",
      },
      name: { type: DataTypes.STRING(180), allowNull: false },
      dataSource: {
        type: DataTypes.STRING(180),
        allowNull: false,
        field: "data_source",
      },
      verificationStatus: {
        type: DataTypes.ENUM(...tollVerificationStatuses),
        allowNull: false,
        field: "verification_status",
      },
      notes: { type: DataTypes.TEXT, allowNull: true },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestampAttributes(),
    },
    { sequelize, tableName: "toll_routes", timestamps: true, underscored: true },
  );

  TollSegment.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
      tollRouteId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "toll_route_id",
      },
      sequence: { type: DataTypes.INTEGER, allowNull: false },
      entryGate: {
        type: DataTypes.STRING(180),
        allowNull: false,
        field: "entry_gate",
      },
      exitGate: {
        type: DataTypes.STRING(180),
        allowNull: false,
        field: "exit_gate",
      },
      notes: { type: DataTypes.TEXT, allowNull: true },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "toll_segments",
      timestamps: true,
      underscored: true,
    },
  );

  TollSegmentRate.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
      tollSegmentId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "toll_segment_id",
      },
      vehicleClass: {
        type: DataTypes.ENUM(...tollVehicleClasses),
        allowNull: false,
        field: "vehicle_class",
      },
      price: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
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
      dataSource: {
        type: DataTypes.STRING(180),
        allowNull: false,
        field: "data_source",
      },
      verifiedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "verified_at",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "toll_segment_rates",
      timestamps: true,
      underscored: true,
    },
  );

  Location.hasMany(Route, {
    foreignKey: "originLocationId",
    as: "originRoutes",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  Location.hasMany(Route, {
    foreignKey: "destinationLocationId",
    as: "destinationRoutes",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  Route.belongsTo(Location, {
    foreignKey: "originLocationId",
    as: "originLocation",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  Route.belongsTo(Location, {
    foreignKey: "destinationLocationId",
    as: "destinationLocation",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });

  Location.hasMany(TollRoute, {
    foreignKey: "originLocationId",
    as: "originTollRoutes",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  Location.hasMany(TollRoute, {
    foreignKey: "destinationLocationId",
    as: "destinationTollRoutes",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  TollRoute.belongsTo(Location, {
    foreignKey: "originLocationId",
    as: "originLocation",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  TollRoute.belongsTo(Location, {
    foreignKey: "destinationLocationId",
    as: "destinationLocation",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  TollRoute.hasMany(TollSegment, {
    foreignKey: "tollRouteId",
    as: "segments",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  TollSegment.belongsTo(TollRoute, {
    foreignKey: "tollRouteId",
    as: "tollRoute",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  TollSegment.hasMany(TollSegmentRate, {
    foreignKey: "tollSegmentId",
    as: "rates",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
  TollSegmentRate.belongsTo(TollSegment, {
    foreignKey: "tollSegmentId",
    as: "tollSegment",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE",
  });
}
