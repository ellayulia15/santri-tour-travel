import {
  ExclusionConstraintError,
  ForeignKeyConstraintError,
  Op,
  UniqueConstraintError,
  type Transaction,
  type OrderItem,
} from "sequelize";
import { getSequelize } from "../config/database.js";
import {
  Vehicle,
  VehicleCategory,
  VehicleRate,
  VehicleType,
  type FuelType,
  type RentalMode,
  type VehicleStatus,
} from "../models/vehicle-master.models.js";
import { HttpError } from "../utils/http-error.js";
import type {
  CategoryListQuery,
  PageQuery,
  VehicleCategoryInput,
  VehicleCategoryPatchInput,
  VehicleInput,
  VehicleListQuery,
  VehiclePatchInput,
  VehicleRateInput,
  VehicleRatePatchInput,
  VehicleTypeInput,
  VehicleTypeListQuery,
  VehicleTypePatchInput,
} from "../utils/vehicle-validation.js";

export interface VehicleRateRecord {
  id: string;
  vehicleTypeId: string;
  rentalMode: RentalMode;
  dailyRate: string;
  driverDailyRate: string;
  crewDailyRate: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface VehicleCategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
}

export interface VehicleTypeRecord {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  seatCapacity: number;
  description: string | null;
  isActive: boolean;
  category?: Pick<VehicleCategoryRecord, "id" | "name" | "slug">;
  rates?: VehicleRateRecord[];
  supportedModes?: RentalMode[];
}

export interface VehicleRecord {
  id: string;
  vehicleTypeId: string;
  plateNumber: string | null;
  vehicleName: string | null;
  fuelType: FuelType;
  kmPerLiter: string;
  supportsWithDriver: boolean;
  supportsSelfDrive: boolean;
  status: VehicleStatus;
  isActive: boolean;
  vehicleType?: VehicleTypeRecord;
}

export interface PublicVehicleRecord {
  id: string;
  vehicleTypeId: string;
  fuelType: FuelType;
  supportsWithDriver: boolean;
  supportsSelfDrive: boolean;
  vehicleType?: VehicleTypeRecord;
}

export interface VehiclePage<T> {
  items: T[];
  total: number;
}

export interface VehiclePersistence {
  listPublicCategories(
    query: CategoryListQuery,
  ): Promise<VehiclePage<VehicleCategoryRecord>>;
  listPublicVehicleTypes(
    query: VehicleTypeListQuery,
  ): Promise<VehiclePage<VehicleTypeRecord>>;
  listPublicVehicles(
    query: VehicleListQuery,
  ): Promise<VehiclePage<PublicVehicleRecord>>;
  createCategory(input: VehicleCategoryInput): Promise<VehicleCategoryRecord>;
  updateCategory(
    id: string,
    input: VehicleCategoryPatchInput,
  ): Promise<VehicleCategoryRecord | null>;
  archiveCategory(id: string): Promise<boolean>;
  createVehicleType(input: VehicleTypeInput): Promise<VehicleTypeRecord>;
  updateVehicleType(
    id: string,
    input: VehicleTypePatchInput,
  ): Promise<VehicleTypeRecord | null>;
  archiveVehicleType(id: string): Promise<boolean>;
  createVehicle(input: VehicleInput): Promise<VehicleRecord>;
  updateVehicle(
    id: string,
    input: VehiclePatchInput,
  ): Promise<VehicleRecord | null>;
  archiveVehicle(id: string): Promise<boolean>;
  createVehicleRate(
    vehicleTypeId: string,
    input: VehicleRateInput,
  ): Promise<VehicleRateRecord>;
  updateVehicleRate(
    id: string,
    input: VehicleRatePatchInput,
  ): Promise<VehicleRateRecord | null>;
  archiveVehicleRate(id: string): Promise<boolean>;
}

function searchCondition(search: string, fields: string[]) {
  const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  return {
    [Op.or]: fields.map((field) => ({
      [field]: { [Op.iLike]: pattern },
    })),
  };
}

function toCategoryRecord(category: VehicleCategory): VehicleCategoryRecord {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    isActive: category.isActive,
  };
}

function toRateRecord(rate: VehicleRate): VehicleRateRecord {
  return {
    id: rate.id,
    vehicleTypeId: rate.vehicleTypeId,
    rentalMode: rate.rentalMode,
    dailyRate: rate.dailyRate,
    driverDailyRate: rate.driverDailyRate,
    crewDailyRate: rate.crewDailyRate,
    effectiveFrom: rate.effectiveFrom,
    effectiveTo: rate.effectiveTo,
    isActive: rate.isActive,
  };
}

function toVehicleTypeRecord(
  type: VehicleType,
  includeRates = false,
): VehicleTypeRecord {
  const record: VehicleTypeRecord = {
    id: type.id,
    categoryId: type.categoryId,
    name: type.name,
    slug: type.slug,
    seatCapacity: type.seatCapacity,
    description: type.description,
    isActive: type.isActive,
  };
  if (type.category) {
    record.category = {
      id: type.category.id,
      name: type.category.name,
      slug: type.category.slug,
    };
  }
  if (includeRates) {
    record.rates = (type.rates ?? []).map(toRateRecord);
  }
  return record;
}

function toVehicleRecord(vehicle: Vehicle): VehicleRecord {
  return {
    id: vehicle.id,
    vehicleTypeId: vehicle.vehicleTypeId,
    plateNumber: vehicle.plateNumber,
    vehicleName: vehicle.vehicleName,
    fuelType: vehicle.fuelType,
    kmPerLiter: vehicle.kmPerLiter,
    supportsWithDriver: vehicle.supportsWithDriver,
    supportsSelfDrive: vehicle.supportsSelfDrive,
    status: vehicle.status,
    isActive: vehicle.isActive,
    vehicleType: vehicle.vehicleType
      ? toVehicleTypeRecord(vehicle.vehicleType, true)
      : undefined,
  };
}

function toPublicVehicleRecord(vehicle: Vehicle): PublicVehicleRecord {
  return {
    id: vehicle.id,
    vehicleTypeId: vehicle.vehicleTypeId,
    fuelType: vehicle.fuelType,
    supportsWithDriver: vehicle.supportsWithDriver,
    supportsSelfDrive: vehicle.supportsSelfDrive,
    vehicleType: vehicle.vehicleType
      ? toVehicleTypeRecord(vehicle.vehicleType)
      : undefined,
  };
}

function toAdminVehicleRateRecord(rate: VehicleRate): VehicleRateRecord {
  return toRateRecord(rate);
}

export function mapVehicleDatabaseError(error: unknown): never {
  if (error instanceof HttpError) {
    throw error;
  }
  if (error instanceof UniqueConstraintError) {
    throw new HttpError(409, "Vehicle data conflicts with an existing record.");
  }
  if (error instanceof ExclusionConstraintError) {
    throw new HttpError(
      409,
      "An active rate already exists for an overlapping effective period.",
    );
  }
  if (error instanceof ForeignKeyConstraintError) {
    throw new HttpError(
      409,
      "The referenced vehicle data cannot be changed or removed.",
    );
  }
  throw error;
}

async function withMappedDatabaseErrors<T>(
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    return mapVehicleDatabaseError(error);
  }
}

function pageOptions(query: PageQuery) {
  return { limit: query.limit, offset: query.offset };
}

export function buildApplicableVehicleRatesWhere(
  vehicleTypeIds: string[],
  effectiveOn: string,
) {
  return {
    vehicleTypeId: { [Op.in]: vehicleTypeIds },
    isActive: true,
    effectiveFrom: { [Op.lte]: effectiveOn },
    [Op.or]: [
      { effectiveTo: null },
      { effectiveTo: { [Op.gte]: effectiveOn } },
    ],
  };
}

export class SequelizeVehiclePersistence implements VehiclePersistence {
  async listPublicCategories(
    query: CategoryListQuery,
  ): Promise<VehiclePage<VehicleCategoryRecord>> {
    const where = {
      isActive: true,
      ...(query.search
        ? searchCondition(query.search, ["name", "slug"])
        : {}),
    };
    const direction = query.sortOrder === "desc" ? "DESC" : "ASC";
    const result = await VehicleCategory.findAndCountAll({
      where,
      attributes: ["id", "name", "slug", "description", "isActive"],
      order: [
        [query.sortBy === "created_at" ? "createdAt" : "name", direction],
        ["id", "ASC"],
      ],
      ...pageOptions(query),
    });

    return {
      items: result.rows.map(toCategoryRecord),
      total: result.count,
    };
  }

  async listPublicVehicleTypes(
    query: VehicleTypeListQuery,
  ): Promise<VehiclePage<VehicleTypeRecord>> {
    const categoryWhere = {
      isActive: true,
      ...(query.categoryId ? { id: query.categoryId } : {}),
    };
    const typeWhere = {
      isActive: true,
      ...(query.minSeats !== undefined || query.maxSeats !== undefined
        ? {
            seatCapacity: {
              ...(query.minSeats !== undefined
                ? { [Op.gte]: query.minSeats }
                : {}),
              ...(query.maxSeats !== undefined
                ? { [Op.lte]: query.maxSeats }
                : {}),
            },
          }
        : {}),
      ...(query.search ? searchCondition(query.search, ["name", "slug"]) : {}),
    };
    const direction = query.sortOrder === "desc" ? "DESC" : "ASC";
    const result = await VehicleType.findAndCountAll({
      where: typeWhere,
      attributes: [
        "id",
        "categoryId",
        "name",
        "slug",
        "seatCapacity",
        "description",
        "isActive",
      ],
      include: [
        {
          model: VehicleCategory,
          as: "category",
          attributes: ["id", "name", "slug"],
          where: categoryWhere,
          required: true,
        },
      ],
      distinct: true,
      order: [
        [
          query.sortBy === "seat_capacity" ? "seatCapacity" : "name",
          direction,
        ],
        ["id", "ASC"],
      ],
      ...pageOptions(query),
    });

    const typeIds = result.rows.map((type) => type.id);
    if (typeIds.length === 0) {
      return { items: [], total: result.count };
    }

    const [rates, supportedVehicles] = await Promise.all([
      this.findApplicableRates(typeIds, query.effectiveOn),
      Vehicle.findAll({
        where: {
          vehicleTypeId: { [Op.in]: typeIds },
          isActive: true,
          status: { [Op.ne]: "inactive" },
        },
        attributes: [
          "vehicleTypeId",
          "supportsWithDriver",
          "supportsSelfDrive",
        ],
      }),
    ]);

    const rateGroups = this.groupRates(rates);
    const supportedModes = new Map<string, Set<RentalMode>>();
    for (const vehicle of supportedVehicles) {
      const modes = supportedModes.get(vehicle.vehicleTypeId) ?? new Set();
      if (vehicle.supportsWithDriver) modes.add("with_driver");
      if (vehicle.supportsSelfDrive) modes.add("self_drive");
      supportedModes.set(vehicle.vehicleTypeId, modes);
    }

    return {
      items: result.rows.map((type) => {
        const supported = supportedModes.get(type.id) ?? new Set<RentalMode>();
        return {
          ...toVehicleTypeRecord(type),
          category: type.category
            ? {
                id: type.category.id,
                name: type.category.name,
                slug: type.category.slug,
              }
            : undefined,
          supportedModes: [...supported],
          rates: (rateGroups.get(type.id) ?? []).filter((rate) =>
            supported.has(rate.rentalMode),
          ),
        };
      }),
      total: result.count,
    };
  }

  async listPublicVehicles(
    query: VehicleListQuery,
  ): Promise<VehiclePage<PublicVehicleRecord>> {
    const typeWhere = {
      isActive: true,
      ...(query.typeId ? { id: query.typeId } : {}),
      ...(query.minSeats !== undefined || query.maxSeats !== undefined
        ? {
            seatCapacity: {
              ...(query.minSeats !== undefined
                ? { [Op.gte]: query.minSeats }
                : {}),
              ...(query.maxSeats !== undefined
                ? { [Op.lte]: query.maxSeats }
                : {}),
            },
          }
        : {}),
      ...(query.search ? searchCondition(query.search, ["name", "slug"]) : {}),
    };
    const categoryWhere = {
      isActive: true,
      ...(query.categoryId ? { id: query.categoryId } : {}),
    };
    const vehicleWhere = {
      isActive: true,
      status: "available" as const,
      ...(query.fuelType ? { fuelType: query.fuelType } : {}),
      ...(query.rentalMode === "with_driver"
        ? { supportsWithDriver: true }
        : {}),
      ...(query.rentalMode === "self_drive"
        ? { supportsSelfDrive: true }
        : {}),
    };
    const direction = query.sortOrder === "desc" ? "DESC" : "ASC";
    const order: OrderItem[] =
      query.sortBy === "type_name"
        ? [[{ model: VehicleType, as: "vehicleType" }, "name", direction]]
        : query.sortBy === "seat_capacity"
          ? [
              [
                { model: VehicleType, as: "vehicleType" },
                "seatCapacity",
                direction,
              ],
            ]
          : [["fuelType", direction]];

    const result = await Vehicle.findAndCountAll({
      where: vehicleWhere,
      attributes: [
        "id",
        "vehicleTypeId",
        "fuelType",
        "supportsWithDriver",
        "supportsSelfDrive",
      ],
      include: [
        {
          model: VehicleType,
          as: "vehicleType",
          attributes: [
            "id",
            "categoryId",
            "name",
            "slug",
            "seatCapacity",
            "description",
            "isActive",
          ],
          where: typeWhere,
          required: true,
          include: [
            {
              model: VehicleCategory,
              as: "category",
              attributes: ["id", "name", "slug"],
              where: categoryWhere,
              required: true,
            },
          ],
        },
      ],
      distinct: true,
      order: [...order, ["id", "ASC"]],
      ...pageOptions(query),
    });

    const typeIds = [
      ...new Set(result.rows.map((vehicle) => vehicle.vehicleTypeId)),
    ];
    if (typeIds.length === 0) {
      return { items: [], total: result.count };
    }
    const rates = await this.findApplicableRates(typeIds, query.effectiveOn);
    const rateGroups = this.groupRates(rates);

    return {
      items: result.rows.map((vehicle) => {
        const type = vehicle.vehicleType;
        const supportedModes = new Set<RentalMode>();
        if (vehicle.supportsWithDriver) supportedModes.add("with_driver");
        if (vehicle.supportsSelfDrive) supportedModes.add("self_drive");
        return {
          ...toPublicVehicleRecord(vehicle),
          vehicleType: type
            ? {
                ...toVehicleTypeRecord(type),
                category: type.category
                  ? {
                      id: type.category.id,
                      name: type.category.name,
                      slug: type.category.slug,
                    }
                  : undefined,
                rates: (rateGroups.get(type.id) ?? []).filter((rate) =>
                  supportedModes.has(rate.rentalMode),
                ),
              }
            : undefined,
        };
      }),
      total: result.count,
    };
  }

  async createCategory(
    input: VehicleCategoryInput,
  ): Promise<VehicleCategoryRecord> {
    return withMappedDatabaseErrors(async () => {
      const category = await VehicleCategory.create(input);
      return toCategoryRecord(category);
    });
  }

  async updateCategory(
    id: string,
    input: VehicleCategoryPatchInput,
  ): Promise<VehicleCategoryRecord | null> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const category = await VehicleCategory.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!category) return null;
        await category.update(input, { transaction });
        return toCategoryRecord(category);
      }),
    );
  }

  async archiveCategory(id: string): Promise<boolean> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const category = await VehicleCategory.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!category) return false;
        await category.update({ isActive: false }, { transaction });
        return true;
      }),
    );
  }

  async createVehicleType(
    input: VehicleTypeInput,
  ): Promise<VehicleTypeRecord> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const category = await VehicleCategory.findByPk(input.categoryId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!category) {
          throw new HttpError(404, "Vehicle category was not found.");
        }
        const type = await VehicleType.create(input, { transaction });
        return toVehicleTypeRecord(type);
      }),
    );
  }

  async updateVehicleType(
    id: string,
    input: VehicleTypePatchInput,
  ): Promise<VehicleTypeRecord | null> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const type = await VehicleType.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!type) return null;
        if (input.categoryId) {
          const category = await VehicleCategory.findByPk(input.categoryId, {
            transaction,
            lock: transaction.LOCK.UPDATE,
          });
          if (!category) {
            throw new HttpError(404, "Vehicle category was not found.");
          }
        }
        await type.update(input, { transaction });
        return toVehicleTypeRecord(type);
      }),
    );
  }

  async archiveVehicleType(id: string): Promise<boolean> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const type = await VehicleType.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!type) return false;
        await type.update({ isActive: false }, { transaction });
        return true;
      }),
    );
  }

  async createVehicle(input: VehicleInput): Promise<VehicleRecord> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const type = await VehicleType.findByPk(input.vehicleTypeId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!type) {
          throw new HttpError(404, "Vehicle type was not found.");
        }
        const vehicle = await Vehicle.create(input, { transaction });
        return toVehicleRecord(vehicle);
      }),
    );
  }

  async updateVehicle(
    id: string,
    input: VehiclePatchInput,
  ): Promise<VehicleRecord | null> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const vehicle = await Vehicle.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!vehicle) return null;

        const typeId = input.vehicleTypeId ?? vehicle.vehicleTypeId;
        const type = await VehicleType.findByPk(typeId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!type) {
          throw new HttpError(404, "Vehicle type was not found.");
        }

        const supportsWithDriver =
          input.supportsWithDriver ?? vehicle.supportsWithDriver;
        const supportsSelfDrive =
          input.supportsSelfDrive ?? vehicle.supportsSelfDrive;
        if (!supportsWithDriver && !supportsSelfDrive) {
          throw new HttpError(400, "At least one rental mode must be supported.");
        }

        await vehicle.update(input, { transaction });
        return toVehicleRecord(vehicle);
      }),
    );
  }

  async archiveVehicle(id: string): Promise<boolean> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const vehicle = await Vehicle.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!vehicle) return false;
        await VehicleType.findByPk(vehicle.vehicleTypeId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        await vehicle.update(
          { isActive: false, status: "inactive" },
          { transaction },
        );
        return true;
      }),
    );
  }

  async createVehicleRate(
    vehicleTypeId: string,
    input: VehicleRateInput,
  ): Promise<VehicleRateRecord> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const type = await VehicleType.findByPk(vehicleTypeId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!type) {
          throw new HttpError(404, "Vehicle type was not found.");
        }
        await this.assertModeSupported(
          vehicleTypeId,
          input.rentalMode,
          transaction,
        );
        const rate = await VehicleRate.create(
          { ...input, vehicleTypeId },
          { transaction },
        );
        return toAdminVehicleRateRecord(rate);
      }),
    );
  }

  async updateVehicleRate(
    id: string,
    input: VehicleRatePatchInput,
  ): Promise<VehicleRateRecord | null> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const initialRate = await VehicleRate.findByPk(id, { transaction });
        if (!initialRate) return null;
        const initialTypeId = initialRate.vehicleTypeId;
        const vehicleTypeId = input.vehicleTypeId ?? initialTypeId;
        const types = await this.lockVehicleTypes(
          [initialTypeId, vehicleTypeId],
          transaction,
        );
        if (!types.has(vehicleTypeId)) {
          throw new HttpError(404, "Vehicle type was not found.");
        }
        const rate = await VehicleRate.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!rate) return null;
        if (rate.vehicleTypeId !== initialTypeId) {
          throw new HttpError(
            409,
            "Vehicle rate changed concurrently. Retry the request.",
          );
        }

        const rentalMode = input.rentalMode ?? rate.rentalMode;
        const nextValues = {
          effectiveFrom: input.effectiveFrom ?? rate.effectiveFrom,
          effectiveTo:
            input.effectiveTo === undefined
              ? rate.effectiveTo
              : input.effectiveTo,
        };
        if (
          nextValues.effectiveTo !== null &&
          nextValues.effectiveTo < nextValues.effectiveFrom
        ) {
          throw new HttpError(
            400,
            "effective_to must not be before effective_from.",
          );
        }
        const isActive = input.isActive ?? rate.isActive;
        if (isActive) {
          await this.assertModeSupported(
            vehicleTypeId,
            rentalMode,
            transaction,
          );
        }
        await rate.update(
          {
            ...input,
            vehicleTypeId,
            rentalMode,
            ...nextValues,
          },
          { transaction },
        );
        return toAdminVehicleRateRecord(rate);
      }),
    );
  }

  async archiveVehicleRate(id: string): Promise<boolean> {
    return withMappedDatabaseErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const initialRate = await VehicleRate.findByPk(id, { transaction });
        if (!initialRate) return false;
        const initialTypeId = initialRate.vehicleTypeId;
        await this.lockVehicleTypes([initialTypeId], transaction);
        const rate = await VehicleRate.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!rate) return false;
        if (rate.vehicleTypeId !== initialTypeId) {
          throw new HttpError(
            409,
            "Vehicle rate changed concurrently. Retry the request.",
          );
        }
        await rate.update({ isActive: false }, { transaction });
        return true;
      }),
    );
  }

  private async findApplicableRates(
    vehicleTypeIds: string[],
    effectiveOn: string,
  ): Promise<VehicleRate[]> {
    if (vehicleTypeIds.length === 0) return [];
    return VehicleRate.findAll({
      where: buildApplicableVehicleRatesWhere(vehicleTypeIds, effectiveOn),
      attributes: [
        "id",
        "vehicleTypeId",
        "rentalMode",
        "dailyRate",
        "driverDailyRate",
        "crewDailyRate",
        "effectiveFrom",
        "effectiveTo",
        "isActive",
      ],
      order: [
        ["vehicleTypeId", "ASC"],
        ["rentalMode", "ASC"],
        ["effectiveFrom", "DESC"],
      ],
    });
  }

  private groupRates(rates: VehicleRate[]): Map<string, VehicleRateRecord[]> {
    const grouped = new Map<string, VehicleRateRecord[]>();
    for (const rate of rates) {
      const records = grouped.get(rate.vehicleTypeId) ?? [];
      records.push(toRateRecord(rate));
      grouped.set(rate.vehicleTypeId, records);
    }
    return grouped;
  }

  private async assertModeSupported(
    vehicleTypeId: string,
    rentalMode: RentalMode,
    transaction: Transaction,
  ): Promise<void> {
    const supportWhere =
      rentalMode === "with_driver"
        ? { supportsWithDriver: true }
        : { supportsSelfDrive: true };
    const vehicle = await Vehicle.findOne({
      where: {
        vehicleTypeId,
        isActive: true,
        status: { [Op.ne]: "inactive" },
        ...supportWhere,
      },
      attributes: ["id"],
      transaction,
    });
    if (!vehicle) {
      throw new HttpError(
        400,
        "No active vehicle of this type supports the selected rental mode.",
      );
    }
  }

  private async lockVehicleTypes(
    vehicleTypeIds: string[],
    transaction: Transaction,
  ): Promise<Map<string, VehicleType>> {
    const lockedTypes = new Map<string, VehicleType>();
    for (const id of [...new Set(vehicleTypeIds)].sort()) {
      const type = await VehicleType.findByPk(id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (type) lockedTypes.set(id, type);
    }
    return lockedTypes;
  }
}
