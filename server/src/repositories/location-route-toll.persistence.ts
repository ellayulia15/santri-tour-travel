import {
  ExclusionConstraintError,
  ForeignKeyConstraintError,
  Op,
  UniqueConstraintError,
  type OrderItem,
  type Transaction,
} from "sequelize";
import { getSequelize } from "../config/database.js";
import {
  Location,
  Route,
  RouteCache,
  TollRoute,
  TollSegment,
  TollSegmentRate,
  type TollVerificationStatus,
  type TollVehicleClass,
} from "../models/location-route-toll.models.js";
import { HttpError } from "../utils/http-error.js";
import type {
  LocationInput,
  LocationListQuery,
  LocationPatchInput,
  ManualRouteInput,
  ManualRoutePatchInput,
  PageQuery,
  RouteListQuery,
  TollRateInput,
  TollRatePatchInput,
  TollRouteInput,
  TollRouteListQuery,
  TollRoutePatchInput,
  TollSegmentInput,
  TollSegmentPatchInput,
} from "../utils/location-route-validation.js";

export interface LocationPage<T> {
  items: T[];
  total: number;
}

export interface PublicLocationRecord {
  id: string;
  name: string;
  province: string;
  regency: string;
  district: string | null;
  village: string | null;
}

export interface AdminLocationRecord extends PublicLocationRecord {
  address: string | null;
  latitude: string | null;
  longitude: string | null;
  isActive: boolean;
}

export interface PublicManualRouteRecord {
  id: string;
  originLocationId: string;
  destinationLocationId: string;
  distanceKm: string;
  estimatedDurationMinutes: number | null;
  originLocation?: PublicLocationRecord;
  destinationLocation?: PublicLocationRecord;
}

export interface AdminManualRouteRecord {
  id: string;
  originLocationId: string;
  destinationLocationId: string;
  distanceKm: string;
  estimatedDurationMinutes: number | null;
  notes: string | null;
  isActive: boolean;
  originLocation?: AdminLocationRecord;
  destinationLocation?: AdminLocationRecord;
}

export interface AdminTollRouteRecord {
  id: string;
  originLocationId: string;
  destinationLocationId: string;
  name: string;
  dataSource: string;
  verificationStatus: TollVerificationStatus;
  notes: string | null;
  isActive: boolean;
  originLocation?: AdminLocationRecord;
  destinationLocation?: AdminLocationRecord;
}

export interface AdminTollSegmentRecord {
  id: string;
  tollRouteId: string;
  sequence: number;
  entryGate: string;
  exitGate: string;
  notes: string | null;
}

export interface AdminTollRateRecord {
  id: string;
  tollSegmentId: string;
  vehicleClass: TollVehicleClass;
  price: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  dataSource: string;
  verifiedAt: Date | null;
}

export interface RouteResolutionLocation {
  id: string;
  latitude: string | null;
  longitude: string | null;
}

export interface RouteResolutionRecord {
  distanceKm: string;
  durationMinutes: number | null;
}

export interface LocationRouteTollPersistence {
  listPublicLocations(query: LocationListQuery): Promise<LocationPage<PublicLocationRecord>>;
  findPublicLocation(id: string): Promise<PublicLocationRecord | null>;
  listAdminLocations(query: LocationListQuery): Promise<LocationPage<AdminLocationRecord>>;
  findAdminLocation(id: string): Promise<AdminLocationRecord | null>;
  createLocation(input: LocationInput): Promise<AdminLocationRecord>;
  updateLocation(id: string, input: LocationPatchInput): Promise<AdminLocationRecord | null>;
  archiveLocation(id: string): Promise<boolean>;

  listPublicRoutes(query: RouteListQuery): Promise<LocationPage<PublicManualRouteRecord>>;
  findPublicRoute(id: string): Promise<PublicManualRouteRecord | null>;
  listAdminRoutes(query: RouteListQuery): Promise<LocationPage<AdminManualRouteRecord>>;
  findAdminRoute(id: string): Promise<AdminManualRouteRecord | null>;
  createManualRoute(input: ManualRouteInput): Promise<AdminManualRouteRecord>;
  updateManualRoute(id: string, input: ManualRoutePatchInput): Promise<AdminManualRouteRecord | null>;
  archiveManualRoute(id: string): Promise<boolean>;

  listTollRoutes(query: TollRouteListQuery): Promise<LocationPage<AdminTollRouteRecord>>;
  findTollRoute(id: string): Promise<AdminTollRouteRecord | null>;
  createTollRoute(input: TollRouteInput): Promise<AdminTollRouteRecord>;
  updateTollRoute(id: string, input: TollRoutePatchInput): Promise<AdminTollRouteRecord | null>;
  archiveTollRoute(id: string): Promise<boolean>;
  listTollSegments(tollRouteId: string, query: PageQuery): Promise<LocationPage<AdminTollSegmentRecord> | null>;
  createTollSegment(tollRouteId: string, input: TollSegmentInput): Promise<AdminTollSegmentRecord>;
  updateTollSegment(id: string, input: TollSegmentPatchInput): Promise<AdminTollSegmentRecord | null>;
  createTollRate(segmentId: string, input: TollRateInput): Promise<AdminTollRateRecord>;
  updateTollRate(id: string, input: TollRatePatchInput): Promise<AdminTollRateRecord | null>;

  findActiveLocationsForResolution(
    originLocationId: string,
    destinationLocationId: string,
  ): Promise<[RouteResolutionLocation, RouteResolutionLocation] | null>;
  findUnexpiredRouteCache(
    cacheKey: string,
    provider: string,
    profile: string,
    now: Date,
  ): Promise<RouteResolutionRecord | null>;
  findActiveManualRouteForResolution(
    originLocationId: string,
    destinationLocationId: string,
  ): Promise<RouteResolutionRecord | null>;
}

function escapedSearch(value: string): string {
  return `%${value.replace(/[\\%_]/g, "\\$&")}%`;
}

function pageOptions(query: PageQuery) {
  return { limit: query.limit, offset: query.offset };
}

export function mapLocationRouteTollDatabaseError(error: unknown): never {
  if (error instanceof HttpError) throw error;
  if (error instanceof UniqueConstraintError) {
    throw new HttpError(409, "A record with the supplied values already exists.");
  }
  if (error instanceof ExclusionConstraintError) {
    throw new HttpError(409, "Toll rate periods cannot overlap.");
  }
  if (error instanceof ForeignKeyConstraintError) {
    throw new HttpError(409, "Referenced location or toll data is in use.");
  }
  throw error;
}

async function withMappedDatabaseErrors<T>(
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    return mapLocationRouteTollDatabaseError(error);
  }
}

export function buildUnexpiredRouteCacheWhere(
  cacheKey: string,
  provider: string,
  profile: string,
  now: Date,
) {
  return {
    cacheKey,
    provider,
    profile,
    expiresAt: { [Op.gt]: now },
  };
}

function toPublicLocation(location: Location): PublicLocationRecord {
  return {
    id: location.id,
    name: location.name,
    province: location.province,
    regency: location.regency,
    district: location.district,
    village: location.village,
  };
}

function toAdminLocation(location: Location): AdminLocationRecord {
  return {
    ...toPublicLocation(location),
    address: location.address,
    latitude: location.latitude,
    longitude: location.longitude,
    isActive: location.isActive,
  };
}

function toPublicRoute(route: Route): PublicManualRouteRecord {
  return {
    id: route.id,
    originLocationId: route.originLocationId,
    destinationLocationId: route.destinationLocationId,
    distanceKm: route.distanceKm,
    estimatedDurationMinutes: route.estimatedDurationMinutes,
    originLocation: route.originLocation
      ? toPublicLocation(route.originLocation)
      : undefined,
    destinationLocation: route.destinationLocation
      ? toPublicLocation(route.destinationLocation)
      : undefined,
  };
}

function toAdminRoute(route: Route): AdminManualRouteRecord {
  return {
    id: route.id,
    originLocationId: route.originLocationId,
    destinationLocationId: route.destinationLocationId,
    distanceKm: route.distanceKm,
    estimatedDurationMinutes: route.estimatedDurationMinutes,
    notes: route.notes,
    isActive: route.isActive,
    originLocation: route.originLocation
      ? toAdminLocation(route.originLocation)
      : undefined,
    destinationLocation: route.destinationLocation
      ? toAdminLocation(route.destinationLocation)
      : undefined,
  };
}

function toAdminTollRoute(route: TollRoute): AdminTollRouteRecord {
  return {
    id: route.id,
    originLocationId: route.originLocationId,
    destinationLocationId: route.destinationLocationId,
    name: route.name,
    dataSource: route.dataSource,
    verificationStatus: route.verificationStatus,
    notes: route.notes,
    isActive: route.isActive,
    originLocation: route.originLocation
      ? toAdminLocation(route.originLocation)
      : undefined,
    destinationLocation: route.destinationLocation
      ? toAdminLocation(route.destinationLocation)
      : undefined,
  };
}

function toAdminTollSegment(segment: TollSegment): AdminTollSegmentRecord {
  return {
    id: segment.id,
    tollRouteId: segment.tollRouteId,
    sequence: segment.sequence,
    entryGate: segment.entryGate,
    exitGate: segment.exitGate,
    notes: segment.notes,
  };
}

function toAdminTollRate(rate: TollSegmentRate): AdminTollRateRecord {
  return {
    id: rate.id,
    tollSegmentId: rate.tollSegmentId,
    vehicleClass: rate.vehicleClass,
    price: rate.price,
    effectiveFrom: rate.effectiveFrom,
    effectiveTo: rate.effectiveTo,
    dataSource: rate.dataSource,
    verifiedAt: rate.verifiedAt,
  };
}

const publicLocationAttributes = [
  "id",
  "name",
  "province",
  "regency",
  "district",
  "village",
];
const adminLocationAttributes = [
  ...publicLocationAttributes,
  "address",
  "latitude",
  "longitude",
  "isActive",
];

export function buildLocationWhere(
  query: LocationListQuery,
  publicOnly: boolean,
) {
  return {
    ...(publicOnly ? { isActive: true } : {}),
    ...(!publicOnly && query.isActive !== undefined
      ? { isActive: query.isActive }
      : {}),
    ...(query.search
      ? { name: { [Op.iLike]: escapedSearch(query.search) } }
      : {}),
    ...(query.province
      ? { province: { [Op.iLike]: escapedSearch(query.province) } }
      : {}),
    ...(query.regency
      ? { regency: { [Op.iLike]: escapedSearch(query.regency) } }
      : {}),
    ...(query.district
      ? { district: { [Op.iLike]: escapedSearch(query.district) } }
      : {}),
    ...(query.village
      ? { village: { [Op.iLike]: escapedSearch(query.village) } }
      : {}),
  };
}

export function buildManualRouteWhere(
  query: RouteListQuery,
  publicOnly: boolean,
) {
  return {
    ...(publicOnly ? { isActive: true } : {}),
    ...(!publicOnly && query.isActive !== undefined
      ? { isActive: query.isActive }
      : {}),
    ...(query.originLocationId
      ? { originLocationId: query.originLocationId }
      : {}),
    ...(query.destinationLocationId
      ? { destinationLocationId: query.destinationLocationId }
      : {}),
  };
}

export function buildRouteLocationIncludes(publicOnly: boolean) {
  return [
    {
      model: Location,
      as: "originLocation",
      attributes: publicOnly ? publicLocationAttributes : adminLocationAttributes,
      ...(publicOnly ? { where: { isActive: true } } : {}),
      required: true,
    },
    {
      model: Location,
      as: "destinationLocation",
      attributes: publicOnly ? publicLocationAttributes : adminLocationAttributes,
      ...(publicOnly ? { where: { isActive: true } } : {}),
      required: true,
    },
  ];
}

export class SequelizeLocationRouteTollPersistence
  implements LocationRouteTollPersistence
{
  async listPublicLocations(
    query: LocationListQuery,
  ): Promise<LocationPage<PublicLocationRecord>> {
    getSequelize();
    const result = await Location.findAndCountAll({
      where: buildLocationWhere(query, true),
      attributes: publicLocationAttributes,
      order: this.locationOrder(query.sortBy, query.sortOrder),
      ...pageOptions(query),
    });
    return { items: result.rows.map(toPublicLocation), total: result.count };
  }

  async findPublicLocation(id: string): Promise<PublicLocationRecord | null> {
    getSequelize();
    const location = await Location.findOne({
      where: { id, isActive: true },
      attributes: publicLocationAttributes,
    });
    return location ? toPublicLocation(location) : null;
  }

  async listAdminLocations(
    query: LocationListQuery,
  ): Promise<LocationPage<AdminLocationRecord>> {
    getSequelize();
    const result = await Location.findAndCountAll({
      where: buildLocationWhere(query, false),
      attributes: adminLocationAttributes,
      order: this.locationOrder(query.sortBy, query.sortOrder),
      ...pageOptions(query),
    });
    return { items: result.rows.map(toAdminLocation), total: result.count };
  }

  async findAdminLocation(id: string): Promise<AdminLocationRecord | null> {
    getSequelize();
    const location = await Location.findByPk(id, {
      attributes: adminLocationAttributes,
    });
    return location ? toAdminLocation(location) : null;
  }

  async createLocation(input: LocationInput): Promise<AdminLocationRecord> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const location = await Location.create(input, { transaction });
        return toAdminLocation(location);
      }),
    );
  }

  async updateLocation(
    id: string,
    input: LocationPatchInput,
  ): Promise<AdminLocationRecord | null> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const location = await Location.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!location) return null;
        await location.update(input, { transaction });
        return toAdminLocation(location);
      }),
    );
  }

  async archiveLocation(id: string): Promise<boolean> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const location = await Location.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!location) return false;
        await location.update({ isActive: false }, { transaction });
        return true;
      }),
    );
  }

  async listPublicRoutes(
    query: RouteListQuery,
  ): Promise<LocationPage<PublicManualRouteRecord>> {
    getSequelize();
    const result = await Route.findAndCountAll({
      where: buildManualRouteWhere(query, true),
      attributes: [
        "id",
        "originLocationId",
        "destinationLocationId",
        "distanceKm",
        "estimatedDurationMinutes",
      ],
      include: buildRouteLocationIncludes(true),
      order: this.routeOrder(query.sortBy, query.sortOrder),
      distinct: true,
      ...pageOptions(query),
    });
    return { items: result.rows.map(toPublicRoute), total: result.count };
  }

  async findPublicRoute(id: string): Promise<PublicManualRouteRecord | null> {
    getSequelize();
    const route = await Route.findOne({
      where: { id, isActive: true },
      attributes: [
        "id",
        "originLocationId",
        "destinationLocationId",
        "distanceKm",
        "estimatedDurationMinutes",
      ],
      include: buildRouteLocationIncludes(true),
    });
    return route ? toPublicRoute(route) : null;
  }

  async listAdminRoutes(
    query: RouteListQuery,
  ): Promise<LocationPage<AdminManualRouteRecord>> {
    getSequelize();
    const result = await Route.findAndCountAll({
      where: buildManualRouteWhere(query, false),
      attributes: [
        "id",
        "originLocationId",
        "destinationLocationId",
        "distanceKm",
        "estimatedDurationMinutes",
        "notes",
        "isActive",
      ],
      include: buildRouteLocationIncludes(false),
      order: this.routeOrder(query.sortBy, query.sortOrder),
      distinct: true,
      ...pageOptions(query),
    });
    return { items: result.rows.map(toAdminRoute), total: result.count };
  }

  async findAdminRoute(id: string): Promise<AdminManualRouteRecord | null> {
    getSequelize();
    const route = await Route.findByPk(id, {
      attributes: [
        "id",
        "originLocationId",
        "destinationLocationId",
        "distanceKm",
        "estimatedDurationMinutes",
        "notes",
        "isActive",
      ],
      include: buildRouteLocationIncludes(false),
    });
    return route ? toAdminRoute(route) : null;
  }

  async createManualRoute(
    input: ManualRouteInput,
  ): Promise<AdminManualRouteRecord> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        if (input.originLocationId === input.destinationLocationId) {
          throw new HttpError(400, "Origin and destination must be different locations.");
        }
        await this.lockActiveLocations(
          [input.originLocationId, input.destinationLocationId],
          transaction,
        );
        const route = await Route.create(input, { transaction });
        return this.loadAdminRoute(route.id, transaction);
      }),
    );
  }

  async updateManualRoute(
    id: string,
    input: ManualRoutePatchInput,
  ): Promise<AdminManualRouteRecord | null> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const route = await Route.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!route) return null;
        const originLocationId =
          input.originLocationId ?? route.originLocationId;
        const destinationLocationId =
          input.destinationLocationId ?? route.destinationLocationId;
        if (originLocationId === destinationLocationId) {
          throw new HttpError(400, "Origin and destination must be different locations.");
        }
        if (
          input.originLocationId !== undefined ||
          input.destinationLocationId !== undefined ||
          input.isActive === true
        ) {
          await this.lockActiveLocations(
            [originLocationId, destinationLocationId],
            transaction,
          );
        }
        await route.update(input, { transaction });
        return this.loadAdminRoute(route.id, transaction);
      }),
    );
  }

  async archiveManualRoute(id: string): Promise<boolean> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const route = await Route.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!route) return false;
        await route.update({ isActive: false }, { transaction });
        return true;
      }),
    );
  }

  async listTollRoutes(
    query: TollRouteListQuery,
  ): Promise<LocationPage<AdminTollRouteRecord>> {
    getSequelize();
    const where = {
      ...(query.originLocationId
        ? { originLocationId: query.originLocationId }
        : {}),
      ...(query.destinationLocationId
        ? { destinationLocationId: query.destinationLocationId }
        : {}),
      ...(query.verificationStatus
        ? { verificationStatus: query.verificationStatus }
        : {}),
      ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
    };
    const result = await TollRoute.findAndCountAll({
      where,
      attributes: [
        "id",
        "originLocationId",
        "destinationLocationId",
        "name",
        "dataSource",
        "verificationStatus",
        "notes",
        "isActive",
      ],
      include: this.tollLocationIncludes(),
      order: this.tollRouteOrder(query.sortBy, query.sortOrder),
      distinct: true,
      ...pageOptions(query),
    });
    return { items: result.rows.map(toAdminTollRoute), total: result.count };
  }

  async findTollRoute(id: string): Promise<AdminTollRouteRecord | null> {
    getSequelize();
    const route = await TollRoute.findByPk(id, {
      attributes: [
        "id",
        "originLocationId",
        "destinationLocationId",
        "name",
        "dataSource",
        "verificationStatus",
        "notes",
        "isActive",
      ],
      include: this.tollLocationIncludes(),
    });
    return route ? toAdminTollRoute(route) : null;
  }

  async createTollRoute(input: TollRouteInput): Promise<AdminTollRouteRecord> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        if (input.originLocationId === input.destinationLocationId) {
          throw new HttpError(400, "Origin and destination must be different locations.");
        }
        await this.lockActiveLocations(
          [input.originLocationId, input.destinationLocationId],
          transaction,
        );
        const route = await TollRoute.create(input, { transaction });
        return this.loadAdminTollRoute(route.id, transaction);
      }),
    );
  }

  async updateTollRoute(
    id: string,
    input: TollRoutePatchInput,
  ): Promise<AdminTollRouteRecord | null> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const route = await TollRoute.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!route) return null;
        const originLocationId =
          input.originLocationId ?? route.originLocationId;
        const destinationLocationId =
          input.destinationLocationId ?? route.destinationLocationId;
        if (originLocationId === destinationLocationId) {
          throw new HttpError(400, "Origin and destination must be different locations.");
        }
        if (
          input.originLocationId !== undefined ||
          input.destinationLocationId !== undefined ||
          input.isActive === true
        ) {
          await this.lockActiveLocations(
            [originLocationId, destinationLocationId],
            transaction,
          );
        }
        await route.update(input, { transaction });
        return this.loadAdminTollRoute(route.id, transaction);
      }),
    );
  }

  async archiveTollRoute(id: string): Promise<boolean> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const route = await TollRoute.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!route) return false;
        await route.update({ isActive: false }, { transaction });
        return true;
      }),
    );
  }

  async listTollSegments(
    tollRouteId: string,
    query: PageQuery,
  ): Promise<LocationPage<AdminTollSegmentRecord> | null> {
    getSequelize();
    const parent = await TollRoute.findByPk(tollRouteId, {
      attributes: ["id"],
    });
    if (!parent) return null;
    const result = await TollSegment.findAndCountAll({
      where: { tollRouteId },
      attributes: ["id", "tollRouteId", "sequence", "entryGate", "exitGate", "notes"],
      order: [
        ["sequence", "ASC"],
        ["id", "ASC"],
      ],
      ...pageOptions(query),
    });
    return { items: result.rows.map(toAdminTollSegment), total: result.count };
  }

  async createTollSegment(
    tollRouteId: string,
    input: TollSegmentInput,
  ): Promise<AdminTollSegmentRecord> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const parent = await TollRoute.findByPk(tollRouteId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!parent) throw new HttpError(404, "Toll route was not found.");
        const segment = await TollSegment.create(
          { ...input, tollRouteId },
          { transaction },
        );
        return toAdminTollSegment(segment);
      }),
    );
  }

  async updateTollSegment(
    id: string,
    input: TollSegmentPatchInput,
  ): Promise<AdminTollSegmentRecord | null> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const initial = await TollSegment.findByPk(id, { transaction });
        if (!initial) return null;
        const parent = await TollRoute.findByPk(initial.tollRouteId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!parent) throw new HttpError(404, "Toll route was not found.");
        const segment = await TollSegment.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!segment) return null;
        if (input.sequence !== undefined) {
          const duplicate = await TollSegment.findOne({
            where: {
              tollRouteId: segment.tollRouteId,
              sequence: input.sequence,
              id: { [Op.ne]: segment.id },
            },
            attributes: ["id"],
            transaction,
          });
          if (duplicate) {
            throw new HttpError(
              409,
              "That sequence is already used in this toll route.",
            );
          }
        }
        await segment.update(input, { transaction });
        return toAdminTollSegment(segment);
      }),
    );
  }

  async createTollRate(
    segmentId: string,
    input: TollRateInput,
  ): Promise<AdminTollRateRecord> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const segment = await TollSegment.findByPk(segmentId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!segment) throw new HttpError(404, "Toll segment was not found.");
        const rate = await TollSegmentRate.create(
          {
            ...input,
            verifiedAt:
              input.verifiedAt === null ? null : new Date(input.verifiedAt),
            tollSegmentId: segmentId,
          },
          { transaction },
        );
        return toAdminTollRate(rate);
      }),
    );
  }

  async updateTollRate(
    id: string,
    input: TollRatePatchInput,
  ): Promise<AdminTollRateRecord | null> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const initial = await TollSegmentRate.findByPk(id, { transaction });
        if (!initial) return null;
        const segment = await TollSegment.findByPk(initial.tollSegmentId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!segment) throw new HttpError(404, "Toll segment was not found.");
        const rate = await TollSegmentRate.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!rate) return null;
        const effectiveFrom = input.effectiveFrom ?? rate.effectiveFrom;
        const effectiveTo =
          input.effectiveTo === undefined
            ? rate.effectiveTo
            : input.effectiveTo;
        if (effectiveTo !== null && effectiveTo < effectiveFrom) {
          throw new HttpError(
            400,
            "effective_to must not be before effective_from.",
          );
        }
        await rate.update(
          {
            ...input,
            verifiedAt:
              input.verifiedAt === undefined
                ? undefined
                : input.verifiedAt === null
                  ? null
                  : new Date(input.verifiedAt),
            effectiveFrom,
            effectiveTo,
          },
          { transaction },
        );
        return toAdminTollRate(rate);
      }),
    );
  }

  async findActiveLocationsForResolution(
    originLocationId: string,
    destinationLocationId: string,
  ): Promise<[RouteResolutionLocation, RouteResolutionLocation] | null> {
    getSequelize();
    const locations = await Location.findAll({
      where: {
        id: { [Op.in]: [originLocationId, destinationLocationId] },
        isActive: true,
      },
      attributes: ["id", "latitude", "longitude"],
    });
    const byId = new Map(
      locations.map((location) => [
        location.id,
        {
          id: location.id,
          latitude: location.latitude,
          longitude: location.longitude,
        },
      ]),
    );
    const origin = byId.get(originLocationId);
    const destination = byId.get(destinationLocationId);
    return origin && destination ? [origin, destination] : null;
  }

  async findUnexpiredRouteCache(
    cacheKey: string,
    provider: string,
    profile: string,
    now: Date,
  ): Promise<RouteResolutionRecord | null> {
    getSequelize();
    const cached = await RouteCache.findOne({
      where: buildUnexpiredRouteCacheWhere(cacheKey, provider, profile, now),
      attributes: ["distanceKm", "durationMinutes"],
    });
    return cached
      ? {
          distanceKm: cached.distanceKm,
          durationMinutes: cached.durationMinutes,
        }
      : null;
  }

  async findActiveManualRouteForResolution(
    originLocationId: string,
    destinationLocationId: string,
  ): Promise<RouteResolutionRecord | null> {
    getSequelize();
    const route = await Route.findOne({
      where: {
        originLocationId,
        destinationLocationId,
        isActive: true,
      },
      attributes: ["distanceKm", "estimatedDurationMinutes"],
      include: [
        {
          model: Location,
          as: "originLocation",
          attributes: ["id"],
          where: { isActive: true },
          required: true,
        },
        {
          model: Location,
          as: "destinationLocation",
          attributes: ["id"],
          where: { isActive: true },
          required: true,
        },
      ],
    });
    return route
      ? {
          distanceKm: route.distanceKm,
          durationMinutes: route.estimatedDurationMinutes,
        }
      : null;
  }

  private locationOrder(
    sortBy: LocationListQuery["sortBy"],
    sortOrder: "asc" | "desc",
  ): OrderItem[] {
    const direction = sortOrder === "desc" ? "DESC" : "ASC";
    const column =
      sortBy === "created_at"
        ? "createdAt"
        : sortBy === "province" || sortBy === "regency"
          ? sortBy
          : "name";
    return [
      [column, direction],
      ["id", "ASC"],
    ];
  }

  private routeOrder(
    sortBy: RouteListQuery["sortBy"],
    sortOrder: "asc" | "desc",
  ): OrderItem[] {
    const direction = sortOrder === "desc" ? "DESC" : "ASC";
    const column =
      sortBy === "distance_km"
        ? "distanceKm"
        : sortBy === "duration_minutes"
          ? "estimatedDurationMinutes"
          : "createdAt";
    return [
      [column, direction],
      ["id", "ASC"],
    ];
  }

  private tollLocationIncludes() {
    return [
      {
        model: Location,
        as: "originLocation",
        attributes: adminLocationAttributes,
        required: true,
      },
      {
        model: Location,
        as: "destinationLocation",
        attributes: adminLocationAttributes,
        required: true,
      },
    ];
  }

  private tollRouteOrder(
    sortBy: TollRouteListQuery["sortBy"],
    sortOrder: "asc" | "desc",
  ): OrderItem[] {
    const direction = sortOrder === "desc" ? "DESC" : "ASC";
    return [
      [sortBy === "created_at" ? "createdAt" : "name", direction],
      ["id", "ASC"],
    ];
  }

  private async lockActiveLocations(
    ids: string[],
    transaction: Transaction,
  ): Promise<void> {
    for (const id of [...new Set(ids)].sort()) {
      const location = await Location.findByPk(id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!location || !location.isActive) {
        throw new HttpError(404, "An active location was not found.");
      }
    }
  }

  private async loadAdminRoute(
    id: string,
    transaction: Transaction,
  ): Promise<AdminManualRouteRecord> {
    const route = await Route.findByPk(id, {
      transaction,
      include: buildRouteLocationIncludes(false),
    });
    if (!route) throw new Error("Created route could not be reloaded.");
    return toAdminRoute(route);
  }

  private async loadAdminTollRoute(
    id: string,
    transaction: Transaction,
  ): Promise<AdminTollRouteRecord> {
    const route = await TollRoute.findByPk(id, {
      transaction,
      include: this.tollLocationIncludes(),
    });
    if (!route) throw new Error("Created toll route could not be reloaded.");
    return toAdminTollRoute(route);
  }
}
