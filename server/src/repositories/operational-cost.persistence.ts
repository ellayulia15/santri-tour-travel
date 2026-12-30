import {
  ExclusionConstraintError,
  ForeignKeyConstraintError,
  Op,
  UniqueConstraintError,
  type Transaction,
} from "sequelize";
import { getSequelize } from "../config/database.js";
import {
  CrewAllowanceRate,
  CrewType,
  OperationalCostSetting,
  ParkingRate,
  VehicleOperationalSetting,
  VehicleTollClassMapping,
} from "../models/operational-cost.models.js";
import {
  FuelPrice,
  VehicleCategory,
  VehicleType,
  type FuelType,
} from "../models/vehicle-master.models.js";
import { Location } from "../models/location-route-toll.models.js";
import { findApplicableCrewAllowanceRate } from "../models/operational-cost.models.js";
import { HttpError } from "../utils/http-error.js";
import type {
  CrewAllowanceRateInput,
  CrewAllowanceRateListQuery,
  CrewAllowanceRatePatchInput,
  CrewTypeInput,
  CrewTypeListQuery,
  CrewTypePatchInput,
  FuelPriceInput,
  FuelPriceListQuery,
  FuelPricePatchInput,
  OperationalCostSettingListQuery,
  OperationalCostSettingPatchInput,
  PageQuery,
  ParkingRateInput,
  ParkingRateListQuery,
  ParkingRatePatchInput,
  VehicleOperationalSettingInput,
  VehicleOperationalSettingListQuery,
  VehicleOperationalSettingPatchInput,
  VehicleTollClassMappingInput,
  VehicleTollClassMappingListQuery,
  VehicleTollClassMappingPatchInput,
} from "../utils/operational-cost-validation.js";
import type {
  ChargingType,
} from "../models/operational-cost.models.js";
import type {
  TollVehicleClass,
} from "../models/location-route-toll.models.js";

export interface Page<T> {
  items: T[];
  total: number;
}

export interface VehicleOperationalSettingRecord {
  id: string;
  vehicleTypeId: string;
  fuelType: FuelType;
  fuelConsumptionKmPerLiter: string;
  legacyParkingCostPerDay: string;
  legacyDriverAllowancePerDay: string;
  legacyCrewAllowancePerDay: string;
  operationalBufferPercentage: string;
  notes: string | null;
  isActive: boolean;
}

export interface VehicleOperationalLookup {
  vehicleTypeId: string;
  fuelType: FuelType;
  fuelConsumptionKmPerLiter: string;
  operationalBufferPercentage: string;
}

export interface FuelPriceRecord {
  id: string;
  fuelType: FuelType;
  pricePerLiter: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface VehicleFuelPriceLookup {
  operationalSetting: VehicleOperationalLookup | null;
  fuelPrice: FuelPriceRecord | null;
}

export interface ParkingRateRecord {
  id: string;
  locationId: string | null;
  name: string;
  vehicleCategoryId: string | null;
  price: string;
  chargingType: ChargingType;
  effectiveFrom: string;
  effectiveTo: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface CrewTypeRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface CrewAllowanceRateRecord {
  id: string;
  crewTypeId: string;
  vehicleCategoryId: string | null;
  dailyRate: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface OperationalCostSettingRecord {
  id: string;
  key: string;
  value: string;
  unit: string;
  description: string | null;
  isActive: boolean;
}

export interface VehicleTollClassMappingRecord {
  id: string;
  vehicleTypeId: string;
  vehicleClass: TollVehicleClass;
  isActive: boolean;
}

export interface OperationalCostPersistence {
  listVehicleOperationalSettings(query: VehicleOperationalSettingListQuery): Promise<Page<VehicleOperationalSettingRecord>>;
  findVehicleOperationalSetting(id: string): Promise<VehicleOperationalSettingRecord | null>;
  createOrReactivateVehicleOperationalSetting(input: VehicleOperationalSettingInput): Promise<VehicleOperationalSettingRecord>;
  updateVehicleOperationalSetting(id: string, input: VehicleOperationalSettingPatchInput): Promise<VehicleOperationalSettingRecord | null>;
  archiveVehicleOperationalSetting(id: string): Promise<boolean>;

  listFuelPrices(query: FuelPriceListQuery): Promise<Page<FuelPriceRecord>>;
  findFuelPrice(id: string): Promise<FuelPriceRecord | null>;
  createFuelPrice(input: FuelPriceInput): Promise<FuelPriceRecord>;
  updateFuelPrice(id: string, input: FuelPricePatchInput): Promise<FuelPriceRecord | null>;
  archiveFuelPrice(id: string): Promise<boolean>;

  listParkingRates(query: ParkingRateListQuery): Promise<Page<ParkingRateRecord>>;
  findParkingRate(id: string): Promise<ParkingRateRecord | null>;
  createParkingRate(input: ParkingRateInput): Promise<ParkingRateRecord>;
  updateParkingRate(id: string, input: ParkingRatePatchInput): Promise<ParkingRateRecord | null>;
  archiveParkingRate(id: string): Promise<boolean>;

  listCrewTypes(query: CrewTypeListQuery): Promise<Page<CrewTypeRecord>>;
  findCrewType(id: string): Promise<CrewTypeRecord | null>;
  createCrewType(input: CrewTypeInput): Promise<CrewTypeRecord>;
  updateCrewType(id: string, input: CrewTypePatchInput): Promise<CrewTypeRecord | null>;
  archiveCrewType(id: string): Promise<boolean>;

  listCrewAllowanceRates(query: CrewAllowanceRateListQuery): Promise<Page<CrewAllowanceRateRecord>>;
  findCrewAllowanceRate(id: string): Promise<CrewAllowanceRateRecord | null>;
  createCrewAllowanceRate(input: CrewAllowanceRateInput): Promise<CrewAllowanceRateRecord>;
  updateCrewAllowanceRate(id: string, input: CrewAllowanceRatePatchInput): Promise<CrewAllowanceRateRecord | null>;
  archiveCrewAllowanceRate(id: string): Promise<boolean>;

  listOperationalCostSettings(query: OperationalCostSettingListQuery): Promise<Page<OperationalCostSettingRecord>>;
  findOperationalCostSetting(id: string): Promise<OperationalCostSettingRecord | null>;
  updateOperationalCostSetting(id: string, input: OperationalCostSettingPatchInput): Promise<OperationalCostSettingRecord | null>;

  listVehicleTollClassMappings(query: VehicleTollClassMappingListQuery): Promise<Page<VehicleTollClassMappingRecord>>;
  findVehicleTollClassMapping(id: string): Promise<VehicleTollClassMappingRecord | null>;
  createOrReactivateVehicleTollClassMapping(input: VehicleTollClassMappingInput): Promise<VehicleTollClassMappingRecord>;
  updateVehicleTollClassMapping(id: string, input: VehicleTollClassMappingPatchInput): Promise<VehicleTollClassMappingRecord | null>;
  archiveVehicleTollClassMapping(id: string): Promise<boolean>;

  findActiveVehicleOperationalLookup(vehicleTypeId: string): Promise<VehicleOperationalLookup | null>;
  findApplicableFuelPriceForVehicle(
    vehicleTypeId: string,
    effectiveOn: string,
  ): Promise<VehicleFuelPriceLookup>;
  findApplicableParkingRate(input: {
    locationId: string;
    vehicleCategoryId: string;
    chargingType: ChargingType;
    effectiveOn: string;
  }): Promise<ParkingRateRecord | null>;
  findApplicableAllowance(
    crewTypeId: string,
    vehicleCategoryId: string | null,
    effectiveOn: string,
  ): Promise<CrewAllowanceRateRecord | null>;
  findActiveVehicleTollClass(vehicleTypeId: string): Promise<TollVehicleClass | null>;
}

export function mapOperationalCostDatabaseError(error: unknown): never {
  if (error instanceof HttpError) throw error;
  if (error instanceof UniqueConstraintError) {
    throw new HttpError(409, "Operational cost data conflicts with an existing record.");
  }
  if (error instanceof ExclusionConstraintError) {
    throw new HttpError(409, "An active rate overlaps an existing effective period.");
  }
  if (error instanceof ForeignKeyConstraintError) {
    throw new HttpError(409, "Referenced operational cost data is in use.");
  }
  throw error;
}

async function withMappedErrors<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    return mapOperationalCostDatabaseError(error);
  }
}

function pageOptions(query: PageQuery) {
  return { limit: query.limit, offset: query.offset };
}

export function buildApplicableRateDateWhere(effectiveOn: string) {
  return {
    isActive: true,
    effectiveFrom: { [Op.lte]: effectiveOn },
    [Op.or]: [
      { effectiveTo: null },
      { effectiveTo: { [Op.gte]: effectiveOn } },
    ],
  };
}

export function buildParkingRateScopeOrder(
  locationId: string,
  vehicleCategoryId: string,
): Array<{ locationId: string | null; vehicleCategoryId: string | null }> {
  return [
    { locationId, vehicleCategoryId },
    { locationId, vehicleCategoryId: null },
    { locationId: null, vehicleCategoryId },
    { locationId: null, vehicleCategoryId: null },
  ];
}

export function buildCrewAllowanceRateWhere(
  query: CrewAllowanceRateListQuery,
): Record<PropertyKey, unknown> {
  return {
    ...filterActive(query.isActive),
    ...(query.crewTypeId ? { crewTypeId: query.crewTypeId } : {}),
    ...(query.scope === "general"
      ? { vehicleCategoryId: null }
      : query.scope === "category"
        ? query.vehicleCategoryId
          ? { vehicleCategoryId: query.vehicleCategoryId }
          : { vehicleCategoryId: { [Op.ne]: null } }
        : query.vehicleCategoryId
          ? { vehicleCategoryId: query.vehicleCategoryId }
          : {}),
    ...effectiveOnCondition(query.effectiveOn),
  };
}

function validatePeriod(
  effectiveFrom: string,
  effectiveTo: string | null,
): void {
  if (effectiveTo !== null && effectiveTo < effectiveFrom) {
    throw new HttpError(400, "effective_to must not be before effective_from.");
  }
}

function toVehicleOperationalSetting(
  setting: VehicleOperationalSetting,
): VehicleOperationalSettingRecord {
  return {
    id: setting.id,
    vehicleTypeId: setting.vehicleTypeId,
    fuelType: setting.fuelType,
    fuelConsumptionKmPerLiter: setting.fuelConsumptionKmPerLiter,
    legacyParkingCostPerDay: setting.parkingCostPerDay,
    legacyDriverAllowancePerDay: setting.driverAllowancePerDay,
    legacyCrewAllowancePerDay: setting.crewAllowancePerDay,
    operationalBufferPercentage: setting.operationalBufferPercentage,
    notes: setting.notes,
    isActive: setting.isActive,
  };
}

function toFuelPrice(rate: FuelPrice): FuelPriceRecord {
  return {
    id: rate.id,
    fuelType: rate.fuelType,
    pricePerLiter: rate.pricePerLiter,
    effectiveFrom: rate.effectiveFrom,
    effectiveTo: rate.effectiveTo,
    isActive: rate.isActive,
  };
}

function toParkingRate(rate: ParkingRate): ParkingRateRecord {
  return {
    id: rate.id,
    locationId: rate.locationId,
    name: rate.name,
    vehicleCategoryId: rate.vehicleCategoryId,
    price: rate.price,
    chargingType: rate.chargingType,
    effectiveFrom: rate.effectiveFrom,
    effectiveTo: rate.effectiveTo,
    notes: rate.notes,
    isActive: rate.isActive,
  };
}

function toCrewType(type: CrewType): CrewTypeRecord {
  return {
    id: type.id,
    code: type.code,
    name: type.name,
    description: type.description,
    isActive: type.isActive,
  };
}

function toCrewAllowanceRate(rate: CrewAllowanceRate): CrewAllowanceRateRecord {
  return {
    id: rate.id,
    crewTypeId: rate.crewTypeId,
    vehicleCategoryId: rate.vehicleCategoryId,
    dailyRate: rate.dailyRate,
    effectiveFrom: rate.effectiveFrom,
    effectiveTo: rate.effectiveTo,
    notes: rate.notes,
    isActive: rate.isActive,
  };
}

function toOperationalCostSetting(
  setting: OperationalCostSetting,
): OperationalCostSettingRecord {
  return {
    id: setting.id,
    key: setting.key,
    value: setting.value,
    unit: setting.unit,
    description: setting.description,
    isActive: setting.isActive,
  };
}

function toVehicleTollClassMapping(
  mapping: VehicleTollClassMapping,
): VehicleTollClassMappingRecord {
  return {
    id: mapping.id,
    vehicleTypeId: mapping.vehicleTypeId,
    vehicleClass: mapping.vehicleClass,
    isActive: mapping.isActive,
  };
}

function effectiveOnCondition(effectiveOn: string | undefined) {
  return effectiveOn
    ? {
        effectiveFrom: { [Op.lte]: effectiveOn },
        [Op.or]: [
          { effectiveTo: null },
          { effectiveTo: { [Op.gte]: effectiveOn } },
        ],
      }
    : {};
}

function filterActive(isActive: boolean | undefined) {
  return isActive === undefined ? {} : { isActive };
}

export class SequelizeOperationalCostPersistence
  implements OperationalCostPersistence
{
  async listVehicleOperationalSettings(
    query: VehicleOperationalSettingListQuery,
  ): Promise<Page<VehicleOperationalSettingRecord>> {
    getSequelize();
    const result = await VehicleOperationalSetting.findAndCountAll({
      where: {
        ...filterActive(query.isActive),
        ...(query.vehicleTypeId ? { vehicleTypeId: query.vehicleTypeId } : {}),
      },
      order: [["createdAt", "DESC"], ["id", "ASC"]],
      ...pageOptions(query),
    });
    return { items: result.rows.map(toVehicleOperationalSetting), total: result.count };
  }

  async findVehicleOperationalSetting(
    id: string,
  ): Promise<VehicleOperationalSettingRecord | null> {
    getSequelize();
    const setting = await VehicleOperationalSetting.findByPk(id);
    return setting ? toVehicleOperationalSetting(setting) : null;
  }

  async createOrReactivateVehicleOperationalSetting(
    input: VehicleOperationalSettingInput,
  ): Promise<VehicleOperationalSettingRecord> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        await this.requireActiveVehicleType(input.vehicleTypeId, transaction);
        const existing = await VehicleOperationalSetting.findOne({
          where: { vehicleTypeId: input.vehicleTypeId },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (existing?.isActive) {
          throw new HttpError(
            409,
            "An operational setting already exists for this vehicle type.",
          );
        }
        const attributes = this.settingAttributes(input);
        if (existing) {
          await existing.update(attributes, { transaction });
          return toVehicleOperationalSetting(existing);
        }
        const created = await VehicleOperationalSetting.create(
          {
            vehicleTypeId: input.vehicleTypeId,
            fuelType: input.fuelType,
            fuelConsumptionKmPerLiter: input.fuelConsumptionKmPerLiter,
            parkingCostPerDay: input.legacyParkingCostPerDay,
            driverAllowancePerDay: input.legacyDriverAllowancePerDay,
            crewAllowancePerDay: input.legacyCrewAllowancePerDay,
            operationalBufferPercentage: input.operationalBufferPercentage,
            notes: input.notes,
            isActive: input.isActive,
          },
          { transaction },
        );
        return toVehicleOperationalSetting(created);
      }),
    );
  }

  async updateVehicleOperationalSetting(
    id: string,
    input: VehicleOperationalSettingPatchInput,
  ): Promise<VehicleOperationalSettingRecord | null> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const initialSetting = await VehicleOperationalSetting.findByPk(id, {
          attributes: ["vehicleTypeId"],
          transaction,
        });
        if (!initialSetting) return null;
        if (input.isActive === true) {
          await this.requireActiveVehicleType(
            initialSetting.vehicleTypeId,
            transaction,
          );
        } else {
          await this.lockVehicleType(initialSetting.vehicleTypeId, transaction);
        }
        const setting = await VehicleOperationalSetting.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!setting) return null;
        await setting.update(this.settingAttributes(input), { transaction });
        return toVehicleOperationalSetting(setting);
      }),
    );
  }

  async archiveVehicleOperationalSetting(id: string): Promise<boolean> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const initialSetting = await VehicleOperationalSetting.findByPk(id, {
          attributes: ["vehicleTypeId"],
          transaction,
        });
        if (!initialSetting) return false;
        await this.lockVehicleType(initialSetting.vehicleTypeId, transaction);
        const setting = await VehicleOperationalSetting.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!setting) return false;
        await setting.update({ isActive: false }, { transaction });
        return true;
      }),
    );
  }

  async listFuelPrices(query: FuelPriceListQuery): Promise<Page<FuelPriceRecord>> {
    getSequelize();
    const result = await FuelPrice.findAndCountAll({
      where: {
        ...filterActive(query.isActive),
        ...(query.fuelType ? { fuelType: query.fuelType } : {}),
        ...effectiveOnCondition(query.effectiveOn),
      },
      order: [["effectiveFrom", "DESC"], ["id", "ASC"]],
      ...pageOptions(query),
    });
    return { items: result.rows.map(toFuelPrice), total: result.count };
  }

  async findFuelPrice(id: string): Promise<FuelPriceRecord | null> {
    getSequelize();
    const rate = await FuelPrice.findByPk(id);
    return rate ? toFuelPrice(rate) : null;
  }

  async createFuelPrice(input: FuelPriceInput): Promise<FuelPriceRecord> {
    validatePeriod(input.effectiveFrom, input.effectiveTo);
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const rate = await FuelPrice.create(input, { transaction });
        return toFuelPrice(rate);
      }),
    );
  }

  async updateFuelPrice(
    id: string,
    input: FuelPricePatchInput,
  ): Promise<FuelPriceRecord | null> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const rate = await FuelPrice.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!rate) return null;
        const effectiveFrom = input.effectiveFrom ?? rate.effectiveFrom;
        const effectiveTo =
          input.effectiveTo === undefined ? rate.effectiveTo : input.effectiveTo;
        validatePeriod(effectiveFrom, effectiveTo);
        await rate.update({ ...input, effectiveFrom, effectiveTo }, { transaction });
        return toFuelPrice(rate);
      }),
    );
  }

  async archiveFuelPrice(id: string): Promise<boolean> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const rate = await FuelPrice.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!rate) return false;
        await rate.update({ isActive: false }, { transaction });
        return true;
      }),
    );
  }

  async listParkingRates(query: ParkingRateListQuery): Promise<Page<ParkingRateRecord>> {
    getSequelize();
    const result = await ParkingRate.findAndCountAll({
      where: {
        ...filterActive(query.isActive),
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.vehicleCategoryId
          ? { vehicleCategoryId: query.vehicleCategoryId }
          : {}),
        ...(query.chargingType ? { chargingType: query.chargingType } : {}),
        ...effectiveOnCondition(query.effectiveOn),
      },
      order: [["effectiveFrom", "DESC"], ["name", "ASC"], ["id", "ASC"]],
      ...pageOptions(query),
    });
    return { items: result.rows.map(toParkingRate), total: result.count };
  }

  async findParkingRate(id: string): Promise<ParkingRateRecord | null> {
    getSequelize();
    const rate = await ParkingRate.findByPk(id);
    return rate ? toParkingRate(rate) : null;
  }

  async createParkingRate(input: ParkingRateInput): Promise<ParkingRateRecord> {
    validatePeriod(input.effectiveFrom, input.effectiveTo);
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        await this.requireActiveParkingScope(
          input.locationId,
          input.vehicleCategoryId,
          transaction,
        );
        const rate = await ParkingRate.create(input, { transaction });
        return toParkingRate(rate);
      }),
    );
  }

  async updateParkingRate(
    id: string,
    input: ParkingRatePatchInput,
  ): Promise<ParkingRateRecord | null> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const rate = await ParkingRate.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!rate) return null;
        const locationId =
          input.locationId === undefined ? rate.locationId : input.locationId;
        const vehicleCategoryId =
          input.vehicleCategoryId === undefined
            ? rate.vehicleCategoryId
            : input.vehicleCategoryId;
        const effectiveFrom = input.effectiveFrom ?? rate.effectiveFrom;
        const effectiveTo =
          input.effectiveTo === undefined ? rate.effectiveTo : input.effectiveTo;
        validatePeriod(effectiveFrom, effectiveTo);
        await this.requireActiveParkingScope(
          locationId,
          vehicleCategoryId,
          transaction,
        );
        await rate.update(
          { ...input, locationId, vehicleCategoryId, effectiveFrom, effectiveTo },
          { transaction },
        );
        return toParkingRate(rate);
      }),
    );
  }

  async archiveParkingRate(id: string): Promise<boolean> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const rate = await ParkingRate.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!rate) return false;
        await rate.update({ isActive: false }, { transaction });
        return true;
      }),
    );
  }

  async listCrewTypes(query: CrewTypeListQuery): Promise<Page<CrewTypeRecord>> {
    getSequelize();
    const result = await CrewType.findAndCountAll({
      where: {
        ...filterActive(query.isActive),
        ...(query.search
          ? { [Op.or]: [
              { code: { [Op.iLike]: `%${query.search.replace(/[\\%_]/g, "\\$&")}%` } },
              { name: { [Op.iLike]: `%${query.search.replace(/[\\%_]/g, "\\$&")}%` } },
            ] }
          : {}),
      },
      order: [["name", "ASC"], ["id", "ASC"]],
      ...pageOptions(query),
    });
    return { items: result.rows.map(toCrewType), total: result.count };
  }

  async findCrewType(id: string): Promise<CrewTypeRecord | null> {
    getSequelize();
    const type = await CrewType.findByPk(id);
    return type ? toCrewType(type) : null;
  }

  async createCrewType(input: CrewTypeInput): Promise<CrewTypeRecord> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const type = await CrewType.create(input, { transaction });
        return toCrewType(type);
      }),
    );
  }

  async updateCrewType(
    id: string,
    input: CrewTypePatchInput,
  ): Promise<CrewTypeRecord | null> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const type = await CrewType.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!type) return null;
        await type.update(input, { transaction });
        return toCrewType(type);
      }),
    );
  }

  async archiveCrewType(id: string): Promise<boolean> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const type = await CrewType.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!type) return false;
        await type.update({ isActive: false }, { transaction });
        return true;
      }),
    );
  }

  async listCrewAllowanceRates(
    query: CrewAllowanceRateListQuery,
  ): Promise<Page<CrewAllowanceRateRecord>> {
    getSequelize();
    const where = buildCrewAllowanceRateWhere(query);
    const result = await CrewAllowanceRate.findAndCountAll({
      where,
      order: [["effectiveFrom", "DESC"], ["crewTypeId", "ASC"], ["id", "ASC"]],
      ...pageOptions(query),
    });
    return { items: result.rows.map(toCrewAllowanceRate), total: result.count };
  }

  async findCrewAllowanceRate(
    id: string,
  ): Promise<CrewAllowanceRateRecord | null> {
    getSequelize();
    const rate = await CrewAllowanceRate.findByPk(id);
    return rate ? toCrewAllowanceRate(rate) : null;
  }

  async createCrewAllowanceRate(
    input: CrewAllowanceRateInput,
  ): Promise<CrewAllowanceRateRecord> {
    validatePeriod(input.effectiveFrom, input.effectiveTo);
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        await this.requireActiveCrewType(input.crewTypeId, transaction);
        await this.requireActiveCategory(input.vehicleCategoryId, transaction);
        const rate = await CrewAllowanceRate.create(input, { transaction });
        return toCrewAllowanceRate(rate);
      }),
    );
  }

  async updateCrewAllowanceRate(
    id: string,
    input: CrewAllowanceRatePatchInput,
  ): Promise<CrewAllowanceRateRecord | null> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const rate = await CrewAllowanceRate.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!rate) return null;
        const categoryId =
          input.vehicleCategoryId === undefined
            ? rate.vehicleCategoryId
            : input.vehicleCategoryId;
        const effectiveFrom = input.effectiveFrom ?? rate.effectiveFrom;
        const effectiveTo =
          input.effectiveTo === undefined ? rate.effectiveTo : input.effectiveTo;
        validatePeriod(effectiveFrom, effectiveTo);
        await this.requireActiveCrewType(rate.crewTypeId, transaction);
        await this.requireActiveCategory(categoryId, transaction);
        await rate.update(
          { ...input, vehicleCategoryId: categoryId, effectiveFrom, effectiveTo },
          { transaction },
        );
        return toCrewAllowanceRate(rate);
      }),
    );
  }

  async archiveCrewAllowanceRate(id: string): Promise<boolean> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const rate = await CrewAllowanceRate.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!rate) return false;
        await rate.update({ isActive: false }, { transaction });
        return true;
      }),
    );
  }

  async listOperationalCostSettings(
    query: OperationalCostSettingListQuery,
  ): Promise<Page<OperationalCostSettingRecord>> {
    getSequelize();
    const result = await OperationalCostSetting.findAndCountAll({
      where: {
        ...filterActive(query.isActive),
        ...(query.search
          ? { key: { [Op.iLike]: `%${query.search.replace(/[\\%_]/g, "\\$&")}%` } }
          : {}),
      },
      order: [["key", "ASC"], ["id", "ASC"]],
      ...pageOptions(query),
    });
    return {
      items: result.rows.map(toOperationalCostSetting),
      total: result.count,
    };
  }

  async findOperationalCostSetting(
    id: string,
  ): Promise<OperationalCostSettingRecord | null> {
    getSequelize();
    const setting = await OperationalCostSetting.findByPk(id);
    return setting ? toOperationalCostSetting(setting) : null;
  }

  async updateOperationalCostSetting(
    id: string,
    input: OperationalCostSettingPatchInput,
  ): Promise<OperationalCostSettingRecord | null> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const setting = await OperationalCostSetting.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!setting) return null;
        await setting.update(input, { transaction });
        return toOperationalCostSetting(setting);
      }),
    );
  }

  async listVehicleTollClassMappings(
    query: VehicleTollClassMappingListQuery,
  ): Promise<Page<VehicleTollClassMappingRecord>> {
    getSequelize();
    const result = await VehicleTollClassMapping.findAndCountAll({
      where: {
        ...filterActive(query.isActive),
        ...(query.vehicleTypeId ? { vehicleTypeId: query.vehicleTypeId } : {}),
        ...(query.vehicleClass ? { vehicleClass: query.vehicleClass } : {}),
      },
      order: [["createdAt", "DESC"], ["id", "ASC"]],
      ...pageOptions(query),
    });
    return {
      items: result.rows.map(toVehicleTollClassMapping),
      total: result.count,
    };
  }

  async findVehicleTollClassMapping(
    id: string,
  ): Promise<VehicleTollClassMappingRecord | null> {
    getSequelize();
    const mapping = await VehicleTollClassMapping.findByPk(id);
    return mapping ? toVehicleTollClassMapping(mapping) : null;
  }

  async createOrReactivateVehicleTollClassMapping(
    input: VehicleTollClassMappingInput,
  ): Promise<VehicleTollClassMappingRecord> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        await this.requireActiveVehicleType(input.vehicleTypeId, transaction);
        const mappings = await VehicleTollClassMapping.findAll({
          where: { vehicleTypeId: input.vehicleTypeId },
          order: [["updatedAt", "DESC"], ["id", "ASC"]],
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        const activeMapping = mappings.find((mapping) => mapping.isActive);
        if (activeMapping) {
          throw new HttpError(409, "An active toll class mapping already exists for this vehicle type.");
        }
        const reusable = mappings[0];
        if (reusable) {
          await reusable.update(
            { vehicleClass: input.vehicleClass, isActive: input.isActive },
            { transaction },
          );
          return toVehicleTollClassMapping(reusable);
        }
        const created = await VehicleTollClassMapping.create(input, { transaction });
        return toVehicleTollClassMapping(created);
      }),
    );
  }

  async updateVehicleTollClassMapping(
    id: string,
    input: VehicleTollClassMappingPatchInput,
  ): Promise<VehicleTollClassMappingRecord | null> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const initialMapping = await VehicleTollClassMapping.findByPk(id, {
          attributes: ["vehicleTypeId"],
          transaction,
        });
        if (!initialMapping) return null;
        if (input.isActive === true) {
          await this.requireActiveVehicleType(
            initialMapping.vehicleTypeId,
            transaction,
          );
        } else {
          await this.lockVehicleType(initialMapping.vehicleTypeId, transaction);
        }
        const mapping = await VehicleTollClassMapping.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!mapping) return null;
        if (input.isActive === true) {
          const otherActive = await VehicleTollClassMapping.findOne({
            where: {
              vehicleTypeId: mapping.vehicleTypeId,
              isActive: true,
              id: { [Op.ne]: mapping.id },
            },
            attributes: ["id"],
            transaction,
          });
          if (otherActive) {
            throw new HttpError(
              409,
              "An active toll class mapping already exists for this vehicle type.",
            );
          }
        }
        await mapping.update(input, { transaction });
        return toVehicleTollClassMapping(mapping);
      }),
    );
  }

  async archiveVehicleTollClassMapping(id: string): Promise<boolean> {
    return withMappedErrors(() =>
      getSequelize().transaction(async (transaction) => {
        const initialMapping = await VehicleTollClassMapping.findByPk(id, {
          attributes: ["vehicleTypeId"],
          transaction,
        });
        if (!initialMapping) return false;
        await this.lockVehicleType(initialMapping.vehicleTypeId, transaction);
        const mapping = await VehicleTollClassMapping.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!mapping) return false;
        await mapping.update({ isActive: false }, { transaction });
        return true;
      }),
    );
  }

  async findActiveVehicleOperationalLookup(
    vehicleTypeId: string,
  ): Promise<VehicleOperationalLookup | null> {
    getSequelize();
    const setting = await VehicleOperationalSetting.findOne({
      where: { vehicleTypeId, isActive: true },
      attributes: [
        "vehicleTypeId",
        "fuelType",
        "fuelConsumptionKmPerLiter",
        "operationalBufferPercentage",
      ],
      include: [
        {
          model: VehicleType,
          as: "vehicleType",
          attributes: ["id"],
          where: { isActive: true },
          required: true,
        },
      ],
    });
    return setting
      ? {
          vehicleTypeId: setting.vehicleTypeId,
          fuelType: setting.fuelType,
          fuelConsumptionKmPerLiter: setting.fuelConsumptionKmPerLiter,
          operationalBufferPercentage: setting.operationalBufferPercentage,
        }
      : null;
  }

  async findApplicableFuelPriceForVehicle(
    vehicleTypeId: string,
    effectiveOn: string,
  ): Promise<VehicleFuelPriceLookup> {
    getSequelize();
    const setting = await VehicleOperationalSetting.findOne({
      where: { vehicleTypeId, isActive: true },
      attributes: [
        "vehicleTypeId",
        "fuelType",
        "fuelConsumptionKmPerLiter",
        "operationalBufferPercentage",
      ],
      include: [
        {
          model: VehicleType,
          as: "vehicleType",
          attributes: ["id"],
          where: { isActive: true },
          required: true,
        },
      ],
    });
    if (!setting) {
      return { operationalSetting: null, fuelPrice: null };
    }

    const operationalSetting: VehicleOperationalLookup = {
      vehicleTypeId: setting.vehicleTypeId,
      fuelType: setting.fuelType,
      fuelConsumptionKmPerLiter: setting.fuelConsumptionKmPerLiter,
      operationalBufferPercentage: setting.operationalBufferPercentage,
    };
    const rate = await FuelPrice.findOne({
      where: {
        fuelType: operationalSetting.fuelType,
        ...buildApplicableRateDateWhere(effectiveOn),
      },
      order: [["effectiveFrom", "DESC"], ["id", "ASC"]],
    });
    return {
      operationalSetting,
      fuelPrice: rate ? toFuelPrice(rate) : null,
    };
  }

  async findApplicableParkingRate(input: {
    locationId: string;
    vehicleCategoryId: string;
    chargingType: ChargingType;
    effectiveOn: string;
  }): Promise<ParkingRateRecord | null> {
    getSequelize();
    const [location, category] = await Promise.all([
      Location.findByPk(input.locationId, { attributes: ["id", "isActive"] }),
      VehicleCategory.findByPk(input.vehicleCategoryId, {
        attributes: ["id", "isActive"],
      }),
    ]);
    if (!location?.isActive || !category?.isActive) return null;

    for (const scope of buildParkingRateScopeOrder(
      input.locationId,
      input.vehicleCategoryId,
    )) {
      const rate = await ParkingRate.findOne({
        where: {
          ...scope,
          chargingType: input.chargingType,
          ...buildApplicableRateDateWhere(input.effectiveOn),
        },
        order: [["effectiveFrom", "DESC"], ["id", "ASC"]],
      });
      if (rate) return toParkingRate(rate);
    }
    return null;
  }

  async findApplicableAllowance(
    crewTypeId: string,
    vehicleCategoryId: string | null,
    effectiveOn: string,
  ): Promise<CrewAllowanceRateRecord | null> {
    getSequelize();
    const crewType = await CrewType.findByPk(crewTypeId, {
      attributes: ["id", "isActive"],
    });
    if (!crewType?.isActive) return null;
    if (vehicleCategoryId) {
      const category = await VehicleCategory.findByPk(vehicleCategoryId, {
        attributes: ["id", "isActive"],
      });
      if (!category?.isActive) return null;
    }
    const rate = await findApplicableCrewAllowanceRate(
      crewTypeId,
      vehicleCategoryId,
      effectiveOn,
    );
    return rate ? toCrewAllowanceRate(rate) : null;
  }

  async findActiveVehicleTollClass(
    vehicleTypeId: string,
  ): Promise<TollVehicleClass | null> {
    getSequelize();
    const mapping = await VehicleTollClassMapping.findOne({
      where: { vehicleTypeId, isActive: true },
      attributes: ["vehicleClass"],
      include: [
        {
          model: VehicleType,
          as: "vehicleType",
          attributes: ["id"],
          where: { isActive: true },
          required: true,
        },
      ],
    });
    return mapping?.vehicleClass ?? null;
  }

  private settingAttributes(
    input:
      | VehicleOperationalSettingInput
      | VehicleOperationalSettingPatchInput,
  ) {
    return {
      ...(input.fuelType === undefined ? {} : { fuelType: input.fuelType }),
      ...(input.fuelConsumptionKmPerLiter === undefined
        ? {}
        : { fuelConsumptionKmPerLiter: input.fuelConsumptionKmPerLiter }),
      ...(input.legacyParkingCostPerDay === undefined
        ? {}
        : { parkingCostPerDay: input.legacyParkingCostPerDay }),
      ...(input.legacyDriverAllowancePerDay === undefined
        ? {}
        : { driverAllowancePerDay: input.legacyDriverAllowancePerDay }),
      ...(input.legacyCrewAllowancePerDay === undefined
        ? {}
        : { crewAllowancePerDay: input.legacyCrewAllowancePerDay }),
      ...(input.operationalBufferPercentage === undefined
        ? {}
        : { operationalBufferPercentage: input.operationalBufferPercentage }),
      ...(input.notes === undefined ? {} : { notes: input.notes }),
      ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
    };
  }

  private async requireActiveVehicleType(
    id: string,
    transaction: Transaction,
  ): Promise<void> {
    const type = await this.lockVehicleType(id, transaction);
    if (!type?.isActive) {
      throw new HttpError(404, "Active vehicle type was not found.");
    }
  }

  private async lockVehicleType(
    id: string,
    transaction: Transaction,
  ): Promise<VehicleType | null> {
    return VehicleType.findByPk(id, {
      attributes: ["id", "isActive"],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
  }

  private async requireActiveCategory(
    id: string | null,
    transaction: Transaction,
  ): Promise<void> {
    if (id === null) return;
    const category = await VehicleCategory.findByPk(id, {
      attributes: ["id", "isActive"],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!category?.isActive) {
      throw new HttpError(404, "Active vehicle category was not found.");
    }
  }

  private async requireActiveParkingScope(
    locationId: string | null,
    categoryId: string | null,
    transaction: Transaction,
  ): Promise<void> {
    if (locationId !== null) {
      const location = await Location.findByPk(locationId, {
        attributes: ["id", "isActive"],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!location?.isActive) {
        throw new HttpError(404, "Active parking location was not found.");
      }
    }
    await this.requireActiveCategory(categoryId, transaction);
  }

  private async requireActiveCrewType(
    id: string,
    transaction: Transaction,
  ): Promise<void> {
    const crewType = await CrewType.findByPk(id, {
      attributes: ["id", "isActive"],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!crewType?.isActive) {
      throw new HttpError(404, "Active crew type was not found.");
    }
  }
}
