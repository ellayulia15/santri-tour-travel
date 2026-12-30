import type {
  CrewAllowanceRateRecord,
  CrewTypeRecord,
  FuelPriceRecord,
  OperationalCostPersistence,
  OperationalCostSettingRecord,
  Page,
  ParkingRateRecord,
  VehicleOperationalSettingRecord,
  VehicleTollClassMappingRecord,
} from "../repositories/operational-cost.persistence.js";
import { HttpError } from "../utils/http-error.js";
import { calculateBufferAmounts } from "../utils/decimal-amount.js";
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
import type { ChargingType } from "../models/operational-cost.models.js";
import type { TollVehicleClass } from "../models/location-route-toll.models.js";
import { isIsoDateOnly } from "../utils/operational-cost-validation.js";

function pagination(page: number, limit: number, total: number) {
  return {
    page,
    limit,
    total,
    total_pages: Math.ceil(total / limit),
  };
}

function requireEffectiveDate(value: string): void {
  if (!isIsoDateOnly(value)) {
    throw new HttpError(400, "effective_on must be a valid YYYY-MM-DD date.");
  }
}

function pageResult<T, U>(
  query: PageQuery,
  result: Page<T>,
  map: (item: T) => U,
) {
  return {
    items: result.items.map(map),
    pagination: pagination(query.page, query.limit, result.total),
  };
}

function vehicleOperationalSettingDto(
  setting: VehicleOperationalSettingRecord,
) {
  return {
    id: setting.id,
    vehicle_type_id: setting.vehicleTypeId,
    fuel_type: setting.fuelType,
    fuel_consumption_km_per_liter: setting.fuelConsumptionKmPerLiter,
    legacy_fields: {
      parking_cost_per_day: setting.legacyParkingCostPerDay,
      driver_allowance_per_day: setting.legacyDriverAllowancePerDay,
      crew_allowance_per_day: setting.legacyCrewAllowancePerDay,
    },
    operational_buffer_percentage: setting.operationalBufferPercentage,
    notes: setting.notes,
    is_active: setting.isActive,
  };
}

function fuelPriceDto(rate: FuelPriceRecord) {
  return {
    id: rate.id,
    fuel_type: rate.fuelType,
    price_per_liter: rate.pricePerLiter,
    effective_from: rate.effectiveFrom,
    effective_to: rate.effectiveTo,
    is_active: rate.isActive,
  };
}

function parkingRateDto(rate: ParkingRateRecord) {
  return {
    id: rate.id,
    location_id: rate.locationId,
    name: rate.name,
    vehicle_category_id: rate.vehicleCategoryId,
    price: rate.price,
    charging_type: rate.chargingType,
    effective_from: rate.effectiveFrom,
    effective_to: rate.effectiveTo,
    notes: rate.notes,
    is_active: rate.isActive,
  };
}

function crewTypeDto(type: CrewTypeRecord) {
  return {
    id: type.id,
    code: type.code,
    name: type.name,
    description: type.description,
    is_active: type.isActive,
  };
}

function crewAllowanceRateDto(rate: CrewAllowanceRateRecord) {
  return {
    id: rate.id,
    crew_type_id: rate.crewTypeId,
    vehicle_category_id: rate.vehicleCategoryId,
    daily_rate: rate.dailyRate,
    effective_from: rate.effectiveFrom,
    effective_to: rate.effectiveTo,
    notes: rate.notes,
    is_active: rate.isActive,
  };
}

function operationalCostSettingDto(setting: OperationalCostSettingRecord) {
  return {
    id: setting.id,
    key: setting.key,
    value: setting.value,
    unit: setting.unit,
    description: setting.description,
    is_active: setting.isActive,
  };
}

function vehicleTollClassMappingDto(
  mapping: VehicleTollClassMappingRecord,
) {
  return {
    id: mapping.id,
    vehicle_type_id: mapping.vehicleTypeId,
    vehicle_class: mapping.vehicleClass,
    is_active: mapping.isActive,
  };
}

export class OperationalCostService {
  constructor(private readonly persistence: OperationalCostPersistence) {}

  async listVehicleOperationalSettings(query: VehicleOperationalSettingListQuery) {
    return pageResult(
      query,
      await this.persistence.listVehicleOperationalSettings(query),
      vehicleOperationalSettingDto,
    );
  }

  async getVehicleOperationalSetting(id: string) {
    const setting = await this.persistence.findVehicleOperationalSetting(id);
    if (!setting) throw new HttpError(404, "Vehicle operational setting was not found.");
    return vehicleOperationalSettingDto(setting);
  }

  async createOrReactivateVehicleOperationalSetting(
    input: VehicleOperationalSettingInput,
  ) {
    return vehicleOperationalSettingDto(
      await this.persistence.createOrReactivateVehicleOperationalSetting(input),
    );
  }

  async updateVehicleOperationalSetting(
    id: string,
    input: VehicleOperationalSettingPatchInput,
  ) {
    const setting = await this.persistence.updateVehicleOperationalSetting(id, input);
    if (!setting) throw new HttpError(404, "Vehicle operational setting was not found.");
    return vehicleOperationalSettingDto(setting);
  }

  async archiveVehicleOperationalSetting(id: string): Promise<void> {
    if (!(await this.persistence.archiveVehicleOperationalSetting(id))) {
      throw new HttpError(404, "Vehicle operational setting was not found.");
    }
  }

  async listFuelPrices(query: FuelPriceListQuery) {
    return pageResult(query, await this.persistence.listFuelPrices(query), fuelPriceDto);
  }

  async getFuelPrice(id: string) {
    const rate = await this.persistence.findFuelPrice(id);
    if (!rate) throw new HttpError(404, "Fuel price was not found.");
    return fuelPriceDto(rate);
  }

  async createFuelPrice(input: FuelPriceInput) {
    return fuelPriceDto(await this.persistence.createFuelPrice(input));
  }

  async updateFuelPrice(id: string, input: FuelPricePatchInput) {
    const rate = await this.persistence.updateFuelPrice(id, input);
    if (!rate) throw new HttpError(404, "Fuel price was not found.");
    return fuelPriceDto(rate);
  }

  async archiveFuelPrice(id: string): Promise<void> {
    if (!(await this.persistence.archiveFuelPrice(id))) {
      throw new HttpError(404, "Fuel price was not found.");
    }
  }

  async listParkingRates(query: ParkingRateListQuery) {
    return pageResult(
      query,
      await this.persistence.listParkingRates(query),
      parkingRateDto,
    );
  }

  async getParkingRate(id: string) {
    const rate = await this.persistence.findParkingRate(id);
    if (!rate) throw new HttpError(404, "Parking rate was not found.");
    return parkingRateDto(rate);
  }

  async createParkingRate(input: ParkingRateInput) {
    return parkingRateDto(await this.persistence.createParkingRate(input));
  }

  async updateParkingRate(id: string, input: ParkingRatePatchInput) {
    const rate = await this.persistence.updateParkingRate(id, input);
    if (!rate) throw new HttpError(404, "Parking rate was not found.");
    return parkingRateDto(rate);
  }

  async archiveParkingRate(id: string): Promise<void> {
    if (!(await this.persistence.archiveParkingRate(id))) {
      throw new HttpError(404, "Parking rate was not found.");
    }
  }

  async listCrewTypes(query: CrewTypeListQuery) {
    return pageResult(query, await this.persistence.listCrewTypes(query), crewTypeDto);
  }

  async getCrewType(id: string) {
    const type = await this.persistence.findCrewType(id);
    if (!type) throw new HttpError(404, "Crew type was not found.");
    return crewTypeDto(type);
  }

  async createCrewType(input: CrewTypeInput) {
    return crewTypeDto(await this.persistence.createCrewType(input));
  }

  async updateCrewType(id: string, input: CrewTypePatchInput) {
    const type = await this.persistence.updateCrewType(id, input);
    if (!type) throw new HttpError(404, "Crew type was not found.");
    return crewTypeDto(type);
  }

  async archiveCrewType(id: string): Promise<void> {
    if (!(await this.persistence.archiveCrewType(id))) {
      throw new HttpError(404, "Crew type was not found.");
    }
  }

  async listCrewAllowanceRates(query: CrewAllowanceRateListQuery) {
    return pageResult(
      query,
      await this.persistence.listCrewAllowanceRates(query),
      crewAllowanceRateDto,
    );
  }

  async getCrewAllowanceRate(id: string) {
    const rate = await this.persistence.findCrewAllowanceRate(id);
    if (!rate) throw new HttpError(404, "Crew allowance rate was not found.");
    return crewAllowanceRateDto(rate);
  }

  async createCrewAllowanceRate(input: CrewAllowanceRateInput) {
    return crewAllowanceRateDto(
      await this.persistence.createCrewAllowanceRate(input),
    );
  }

  async updateCrewAllowanceRate(
    id: string,
    input: CrewAllowanceRatePatchInput,
  ) {
    const rate = await this.persistence.updateCrewAllowanceRate(id, input);
    if (!rate) throw new HttpError(404, "Crew allowance rate was not found.");
    return crewAllowanceRateDto(rate);
  }

  async archiveCrewAllowanceRate(id: string): Promise<void> {
    if (!(await this.persistence.archiveCrewAllowanceRate(id))) {
      throw new HttpError(404, "Crew allowance rate was not found.");
    }
  }

  async listOperationalCostSettings(query: OperationalCostSettingListQuery) {
    return pageResult(
      query,
      await this.persistence.listOperationalCostSettings(query),
      operationalCostSettingDto,
    );
  }

  async getOperationalCostSetting(id: string) {
    const setting = await this.persistence.findOperationalCostSetting(id);
    if (!setting) throw new HttpError(404, "Operational cost setting was not found.");
    return operationalCostSettingDto(setting);
  }

  async updateOperationalCostSetting(
    id: string,
    input: OperationalCostSettingPatchInput,
  ) {
    const setting = await this.persistence.updateOperationalCostSetting(id, input);
    if (!setting) throw new HttpError(404, "Operational cost setting was not found.");
    return operationalCostSettingDto(setting);
  }

  async listVehicleTollClassMappings(query: VehicleTollClassMappingListQuery) {
    return pageResult(
      query,
      await this.persistence.listVehicleTollClassMappings(query),
      vehicleTollClassMappingDto,
    );
  }

  async getVehicleTollClassMapping(id: string) {
    const mapping = await this.persistence.findVehicleTollClassMapping(id);
    if (!mapping) throw new HttpError(404, "Vehicle toll class mapping was not found.");
    return vehicleTollClassMappingDto(mapping);
  }

  async createOrReactivateVehicleTollClassMapping(
    input: VehicleTollClassMappingInput,
  ) {
    return vehicleTollClassMappingDto(
      await this.persistence.createOrReactivateVehicleTollClassMapping(input),
    );
  }

  async updateVehicleTollClassMapping(
    id: string,
    input: VehicleTollClassMappingPatchInput,
  ) {
    const mapping = await this.persistence.updateVehicleTollClassMapping(id, input);
    if (!mapping) throw new HttpError(404, "Vehicle toll class mapping was not found.");
    return vehicleTollClassMappingDto(mapping);
  }

  async archiveVehicleTollClassMapping(id: string): Promise<void> {
    if (!(await this.persistence.archiveVehicleTollClassMapping(id))) {
      throw new HttpError(404, "Vehicle toll class mapping was not found.");
    }
  }

  async requireVehicleOperationalLookup(vehicleTypeId: string) {
    const result = await this.persistence.findActiveVehicleOperationalLookup(vehicleTypeId);
    if (!result) {
      throw new HttpError(
        422,
        "Active vehicle operational settings are not configured for this vehicle type.",
      );
    }
    return {
      vehicle_type_id: result.vehicleTypeId,
      fuel_type: result.fuelType,
      fuel_consumption_km_per_liter: result.fuelConsumptionKmPerLiter,
      operational_buffer_percentage: result.operationalBufferPercentage,
    };
  }

  async requireFuelPrice(vehicleTypeId: string, effectiveOn: string) {
    requireEffectiveDate(effectiveOn);
    const result = await this.persistence.findApplicableFuelPriceForVehicle(
      vehicleTypeId,
      effectiveOn,
    );
    if (!result.operationalSetting) {
      throw new HttpError(
        422,
        "Active vehicle type and operational settings are not configured.",
      );
    }
    if (!result.fuelPrice) {
      throw new HttpError(
        422,
        `No active fuel price is configured for ${result.operationalSetting.fuelType} on ${effectiveOn}.`,
      );
    }
    return fuelPriceDto(result.fuelPrice);
  }

  async requireParkingRate(
    locationId: string,
    vehicleCategoryId: string,
    chargingType: ChargingType,
    effectiveOn: string,
  ) {
    requireEffectiveDate(effectiveOn);
    const result = await this.persistence.findApplicableParkingRate({
      locationId,
      vehicleCategoryId,
      chargingType,
      effectiveOn,
    });
    if (!result) {
      throw new HttpError(
        422,
        "No applicable active parking rate is configured; confirmation is required.",
      );
    }
    return parkingRateDto(result);
  }

  async requireCrewAllowance(
    crewTypeId: string,
    vehicleCategoryId: string | null,
    effectiveOn: string,
  ) {
    requireEffectiveDate(effectiveOn);
    const result = await this.persistence.findApplicableAllowance(
      crewTypeId,
      vehicleCategoryId,
      effectiveOn,
    );
    if (!result) {
      throw new HttpError(
        422,
        "No applicable crew allowance rate is configured.",
      );
    }
    return crewAllowanceRateDto(result);
  }

  async requireVehicleTollClass(vehicleTypeId: string) {
    const vehicleClass = await this.persistence.findActiveVehicleTollClass(vehicleTypeId);
    if (!vehicleClass) {
      throw new HttpError(
        422,
        "An active toll vehicle class mapping is not configured for this vehicle type.",
      );
    }
    return { vehicle_type_id: vehicleTypeId, vehicle_class: vehicleClass };
  }

  /**
   * Applies buffer arithmetic only; callers must supply the approved cost subtotal.
   */
  calculateBuffer(subtotal: string, operationalBufferPercentage: string) {
    try {
      return calculateBufferAmounts(subtotal, operationalBufferPercentage);
    } catch (error) {
      if (error instanceof TypeError || error instanceof RangeError) {
        throw new HttpError(400, error.message);
      }
      throw error;
    }
  }
}
