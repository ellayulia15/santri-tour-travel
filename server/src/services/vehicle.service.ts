import { HttpError } from "../utils/http-error.js";
import type {
  CategoryListQuery,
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
import type {
  PublicVehicleRecord,
  VehicleCategoryRecord,
  VehiclePersistence,
  VehicleRateRecord,
  VehicleRecord,
  VehicleTypeRecord,
} from "../repositories/vehicle.persistence.js";
import type { RentalMode } from "../models/vehicle-master.models.js";

function toPagination(
  page: number,
  limit: number,
  total: number,
): { page: number; limit: number; total: number; total_pages: number } {
  return {
    page,
    limit,
    total,
    total_pages: Math.ceil(total / limit),
  };
}

function categoryDto(category: VehicleCategoryRecord) {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
  };
}

function vehicleRateDto(rate: VehicleRateRecord) {
  return {
    id: rate.id,
    rental_mode: rate.rentalMode,
    daily_rate: rate.dailyRate,
    driver_daily_rate: rate.driverDailyRate,
    crew_daily_rate: rate.crewDailyRate,
    effective_from: rate.effectiveFrom,
    effective_to: rate.effectiveTo,
  };
}

function vehicleTypeDto(type: VehicleTypeRecord) {
  return {
    id: type.id,
    category_id: type.categoryId,
    name: type.name,
    slug: type.slug,
    seat_capacity: type.seatCapacity,
    description: type.description,
    ...(type.category
      ? {
          category: {
            id: type.category.id,
            name: type.category.name,
            slug: type.category.slug,
          },
        }
      : {}),
    rental_modes: type.supportedModes ?? [],
    rates: (type.rates ?? []).map(vehicleRateDto),
  };
}

function vehicleDto(vehicle: PublicVehicleRecord) {
  const rentalModes: RentalMode[] = [];
  if (vehicle.supportsWithDriver) rentalModes.push("with_driver");
  if (vehicle.supportsSelfDrive) rentalModes.push("self_drive");
  return {
    id: vehicle.id,
    vehicle_type_id: vehicle.vehicleTypeId,
    fuel_type: vehicle.fuelType,
    rental_modes: rentalModes,
    ...(vehicle.vehicleType
      ? {
          vehicle_type: vehicleTypeDto({
            ...vehicle.vehicleType,
            supportedModes: rentalModes,
          }),
        }
      : {}),
  };
}

function adminCategoryDto(category: VehicleCategoryRecord) {
  return {
    ...categoryDto(category),
    is_active: category.isActive,
  };
}

function adminTypeDto(type: VehicleTypeRecord) {
  return {
    id: type.id,
    category_id: type.categoryId,
    name: type.name,
    slug: type.slug,
    seat_capacity: type.seatCapacity,
    description: type.description,
    is_active: type.isActive,
  };
}

function adminVehicleDto(vehicle: VehicleRecord) {
  return {
    id: vehicle.id,
    vehicle_type_id: vehicle.vehicleTypeId,
    plate_number: vehicle.plateNumber,
    vehicle_name: vehicle.vehicleName,
    fuel_type: vehicle.fuelType,
    km_per_liter: vehicle.kmPerLiter,
    supports_with_driver: vehicle.supportsWithDriver,
    supports_self_drive: vehicle.supportsSelfDrive,
    status: vehicle.status,
    is_active: vehicle.isActive,
  };
}

function adminRateDto(rate: VehicleRateRecord) {
  return {
    id: rate.id,
    vehicle_type_id: rate.vehicleTypeId,
    rental_mode: rate.rentalMode,
    daily_rate: rate.dailyRate,
    driver_daily_rate: rate.driverDailyRate,
    crew_daily_rate: rate.crewDailyRate,
    effective_from: rate.effectiveFrom,
    effective_to: rate.effectiveTo,
    is_active: rate.isActive,
  };
}

export class VehicleService {
  constructor(private readonly persistence: VehiclePersistence) {}

  async listPublicCategories(query: CategoryListQuery) {
    const result = await this.persistence.listPublicCategories(query);
    return {
      items: result.items.map(categoryDto),
      pagination: toPagination(query.page, query.limit, result.total),
    };
  }

  async listPublicVehicleTypes(query: VehicleTypeListQuery) {
    const result = await this.persistence.listPublicVehicleTypes(query);
    return {
      items: result.items.map(vehicleTypeDto),
      pagination: toPagination(query.page, query.limit, result.total),
    };
  }

  async listPublicVehicles(query: VehicleListQuery) {
    const result = await this.persistence.listPublicVehicles(query);
    return {
      items: result.items.map(vehicleDto),
      pagination: toPagination(query.page, query.limit, result.total),
    };
  }

  async createCategory(input: VehicleCategoryInput) {
    return adminCategoryDto(await this.persistence.createCategory(input));
  }

  async updateCategory(id: string, input: VehicleCategoryPatchInput) {
    const result = await this.persistence.updateCategory(id, input);
    if (!result) throw new HttpError(404, "Vehicle category was not found.");
    return adminCategoryDto(result);
  }

  async archiveCategory(id: string): Promise<void> {
    if (!(await this.persistence.archiveCategory(id))) {
      throw new HttpError(404, "Vehicle category was not found.");
    }
  }

  async createVehicleType(input: VehicleTypeInput) {
    return adminTypeDto(await this.persistence.createVehicleType(input));
  }

  async updateVehicleType(id: string, input: VehicleTypePatchInput) {
    const result = await this.persistence.updateVehicleType(id, input);
    if (!result) throw new HttpError(404, "Vehicle type was not found.");
    return adminTypeDto(result);
  }

  async archiveVehicleType(id: string): Promise<void> {
    if (!(await this.persistence.archiveVehicleType(id))) {
      throw new HttpError(404, "Vehicle type was not found.");
    }
  }

  async createVehicle(input: VehicleInput) {
    return adminVehicleDto(await this.persistence.createVehicle(input));
  }

  async updateVehicle(id: string, input: VehiclePatchInput) {
    const result = await this.persistence.updateVehicle(id, input);
    if (!result) throw new HttpError(404, "Vehicle was not found.");
    return adminVehicleDto(result);
  }

  async archiveVehicle(id: string): Promise<void> {
    if (!(await this.persistence.archiveVehicle(id))) {
      throw new HttpError(404, "Vehicle was not found.");
    }
  }

  async createVehicleRate(vehicleTypeId: string, input: VehicleRateInput) {
    return adminRateDto(
      await this.persistence.createVehicleRate(vehicleTypeId, input),
    );
  }

  async updateVehicleRate(id: string, input: VehicleRatePatchInput) {
    const result = await this.persistence.updateVehicleRate(id, input);
    if (!result) throw new HttpError(404, "Vehicle rate was not found.");
    return adminRateDto(result);
  }

  async archiveVehicleRate(id: string): Promise<void> {
    if (!(await this.persistence.archiveVehicleRate(id))) {
      throw new HttpError(404, "Vehicle rate was not found.");
    }
  }
}
