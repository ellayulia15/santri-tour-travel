import {
  fuelTypes,
  type FuelType,
  type RentalMode,
  type VehicleStatus,
} from "../models/vehicle-master.models.js";
import type { ParseResult } from "./auth-validation.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const rentalModes = ["with_driver", "self_drive"] as const;
const vehicleStatuses = ["available", "maintenance", "inactive"] as const;
const defaultPageSize = 20;
const maxPageSize = 100;

export interface PageQuery {
  page: number;
  limit: number;
  offset: number;
  sortOrder: "asc" | "desc";
}

export interface CategoryListQuery extends PageQuery {
  search?: string;
  sortBy: "name" | "created_at";
}

export interface VehicleTypeListQuery extends PageQuery {
  search?: string;
  categoryId?: string;
  minSeats?: number;
  maxSeats?: number;
  effectiveOn: string;
  sortBy: "name" | "seat_capacity";
}

export interface VehicleListQuery extends PageQuery {
  search?: string;
  categoryId?: string;
  typeId?: string;
  minSeats?: number;
  maxSeats?: number;
  fuelType?: FuelType;
  rentalMode?: RentalMode;
  effectiveOn: string;
  sortBy: "type_name" | "seat_capacity" | "fuel_type";
}

export interface VehicleCategoryInput {
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
}

export interface VehicleTypeInput {
  categoryId: string;
  name: string;
  slug: string;
  seatCapacity: number;
  description: string | null;
  isActive: boolean;
}

export interface VehicleInput {
  vehicleTypeId: string;
  plateNumber: string | null;
  vehicleName: string | null;
  fuelType: FuelType;
  kmPerLiter: string;
  supportsWithDriver: boolean;
  supportsSelfDrive: boolean;
  status: VehicleStatus;
  isActive: boolean;
}

export interface VehicleRateInput {
  rentalMode: RentalMode;
  dailyRate: string;
  driverDailyRate: string;
  crewDailyRate: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface VehicleRatePatchInput {
  vehicleTypeId?: string;
  rentalMode?: RentalMode;
  dailyRate?: string;
  driverDailyRate?: string;
  crewDailyRate?: string;
  effectiveFrom?: string;
  effectiveTo?: string | null;
  isActive?: boolean;
}

export type VehicleCategoryPatchInput = Partial<VehicleCategoryInput>;
export type VehicleTypePatchInput = Partial<VehicleTypeInput>;
export type VehiclePatchInput = Partial<VehicleInput>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function onlyAllowedKeys(
  body: Record<string, unknown>,
  allowed: readonly string[],
): boolean {
  return Object.keys(body).every((key) => allowed.includes(key));
}

function parseInteger(
  value: unknown,
  field: string,
  errors: string[],
  minimum: number,
  maximum: number,
): number | undefined {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : Number.NaN;
  if (!Number.isSafeInteger(parsed)) {
    errors.push(`${field} must be an integer.`);
    return undefined;
  }
  if (parsed < minimum || parsed > maximum) {
    errors.push(`${field} must be between ${minimum} and ${maximum}.`);
    return undefined;
  }
  return parsed;
}

function parsePageFields(
  query: Record<string, unknown>,
  errors: string[],
): Pick<PageQuery, "page" | "limit" | "offset" | "sortOrder"> | undefined {
  const page =
    query.page === undefined
      ? 1
      : parseInteger(query.page, "page", errors, 1, Number.MAX_SAFE_INTEGER);
  const limit =
    query.limit === undefined
      ? defaultPageSize
      : parseInteger(query.limit, "limit", errors, 1, maxPageSize);
  const sortOrderValue =
    query.sort_order === undefined ? "asc" : query.sort_order;

  if (sortOrderValue !== "asc" && sortOrderValue !== "desc") {
    errors.push("sort_order must be asc or desc.");
  }
  if (page === undefined || limit === undefined) {
    return undefined;
  }
  const offset = (page - 1) * limit;
  if (!Number.isSafeInteger(offset)) {
    errors.push("page is too large.");
    return undefined;
  }

  return {
    page,
    limit,
    offset,
    sortOrder: sortOrderValue === "desc" ? "desc" : "asc",
  };
}

function parseSearch(
  value: unknown,
  field: string,
  errors: string[],
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push(`${field} must be a non-empty string.`);
    return undefined;
  }
  const search = value.trim();
  if (search.length > 120) {
    errors.push(`${field} must be at most 120 characters.`);
    return undefined;
  }
  return search;
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

function parseUuidFilter(
  value: unknown,
  field: string,
  errors: string[],
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!isUuid(value)) {
    errors.push(`${field} must be a valid UUID.`);
    return undefined;
  }
  return value.toLowerCase();
}

function parseSeatRange(
  query: Record<string, unknown>,
  errors: string[],
): { minSeats?: number; maxSeats?: number } {
  const minSeats =
    query.min_seats === undefined
      ? undefined
      : parseInteger(
          query.min_seats,
          "min_seats",
          errors,
          1,
          2_147_483_647,
        );
  const maxSeats =
    query.max_seats === undefined
      ? undefined
      : parseInteger(
          query.max_seats,
          "max_seats",
          errors,
          1,
          2_147_483_647,
        );
  if (
    minSeats !== undefined &&
    maxSeats !== undefined &&
    minSeats > maxSeats
  ) {
    errors.push("min_seats must not exceed max_seats.");
  }
  return { minSeats, maxSeats };
}

function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function parseEffectiveOn(
  value: unknown,
  today: string,
  errors: string[],
): string {
  if (value === undefined) {
    return today;
  }
  if (typeof value !== "string" || !isDateOnly(value)) {
    errors.push("effective_on must be a valid YYYY-MM-DD date.");
    return today;
  }
  if (value < today) {
    errors.push("effective_on must not be before today.");
    return today;
  }
  return value;
}

export function parseCategoryListQuery(
  value: unknown,
): ParseResult<CategoryListQuery> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Query parameters are invalid."] };
  }
  const errors: string[] = [];
  if (
    !onlyAllowedKeys(value, [
      "page",
      "limit",
      "q",
      "sort_by",
      "sort_order",
    ])
  ) {
    errors.push("Query contains unsupported parameters.");
  }
  const pageFields = parsePageFields(value, errors);
  const search = parseSearch(value.q, "q", errors);
  const sortBy = value.sort_by === undefined ? "name" : value.sort_by;
  if (sortBy !== "name" && sortBy !== "created_at") {
    errors.push("sort_by is not supported for categories.");
  }
  if (errors.length || !pageFields) {
    return { success: false, errors };
  }
  return {
    success: true,
    value: {
      ...pageFields,
      search,
      sortBy: sortBy === "created_at" ? "created_at" : "name",
    },
  };
}

export function parseVehicleTypeListQuery(
  value: unknown,
  today = new Date().toISOString().slice(0, 10),
): ParseResult<VehicleTypeListQuery> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Query parameters are invalid."] };
  }
  const errors: string[] = [];
  if (
    !onlyAllowedKeys(value, [
      "page",
      "limit",
      "q",
      "sort_by",
      "sort_order",
      "category_id",
      "min_seats",
      "max_seats",
      "effective_on",
    ])
  ) {
    errors.push("Query contains unsupported parameters.");
  }
  const pageFields = parsePageFields(value, errors);
  const search = parseSearch(value.q, "q", errors);
  const categoryId = parseUuidFilter(value.category_id, "category_id", errors);
  const seatRange = parseSeatRange(value, errors);
  const effectiveOn = parseEffectiveOn(value.effective_on, today, errors);
  const sortBy = value.sort_by === undefined ? "name" : value.sort_by;
  if (sortBy !== "name" && sortBy !== "seat_capacity") {
    errors.push("sort_by is not supported for vehicle types.");
  }
  if (errors.length || !pageFields) {
    return { success: false, errors };
  }
  return {
    success: true,
    value: {
      ...pageFields,
      search,
      categoryId,
      ...seatRange,
      effectiveOn,
      sortBy: sortBy === "seat_capacity" ? "seat_capacity" : "name",
    },
  };
}

export function parseVehicleListQuery(
  value: unknown,
  today = new Date().toISOString().slice(0, 10),
): ParseResult<VehicleListQuery> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Query parameters are invalid."] };
  }
  const errors: string[] = [];
  if (
    !onlyAllowedKeys(value, [
      "page",
      "limit",
      "q",
      "sort_by",
      "sort_order",
      "category_id",
      "type_id",
      "min_seats",
      "max_seats",
      "fuel_type",
      "rental_mode",
      "effective_on",
    ])
  ) {
    errors.push("Query contains unsupported parameters.");
  }
  const pageFields = parsePageFields(value, errors);
  const search = parseSearch(value.q, "q", errors);
  const categoryId = parseUuidFilter(value.category_id, "category_id", errors);
  const typeId = parseUuidFilter(value.type_id, "type_id", errors);
  const seatRange = parseSeatRange(value, errors);
  const effectiveOn = parseEffectiveOn(value.effective_on, today, errors);
  const fuelType =
    value.fuel_type === undefined
      ? undefined
      : fuelTypes.find((fuel) => fuel === value.fuel_type);
  if (value.fuel_type !== undefined && !fuelType) {
    errors.push("fuel_type is not supported.");
  }
  const rentalMode =
    value.rental_mode === undefined
      ? undefined
      : rentalModes.find((mode) => mode === value.rental_mode);
  if (value.rental_mode !== undefined && !rentalMode) {
    errors.push("rental_mode is not supported.");
  }
  const sortBy = value.sort_by === undefined ? "type_name" : value.sort_by;
  if (
    sortBy !== "type_name" &&
    sortBy !== "seat_capacity" &&
    sortBy !== "fuel_type"
  ) {
    errors.push("sort_by is not supported for vehicles.");
  }
  if (errors.length || !pageFields) {
    return { success: false, errors };
  }
  return {
    success: true,
    value: {
      ...pageFields,
      search,
      categoryId,
      typeId,
      ...seatRange,
      fuelType,
      rentalMode,
      effectiveOn,
      sortBy:
        sortBy === "seat_capacity" || sortBy === "fuel_type"
          ? sortBy
          : "type_name",
    },
  };
}

function parseName(
  value: unknown,
  field: string,
  errors: string[],
): string | undefined {
  if (typeof value !== "string" || !value.trim()) {
    errors.push(`${field} is required.`);
    return undefined;
  }
  const name = value.trim();
  if (name.length > 150) {
    errors.push(`${field} must be at most 150 characters.`);
    return undefined;
  }
  return name;
}

function parseSlug(
  value: unknown,
  errors: string[],
): string | undefined {
  if (typeof value !== "string" || !slugPattern.test(value)) {
    errors.push("slug must contain lowercase letters, numbers, and hyphens.");
    return undefined;
  }
  if (value.length > 120) {
    errors.push("slug must be at most 120 characters.");
    return undefined;
  }
  return value;
}

function parseDescription(
  value: unknown,
  errors: string[],
): string | null | undefined {
  if (value === null) {
    return null;
  }
  if (typeof value !== "string") {
    errors.push("description must be a string or null.");
    return undefined;
  }
  const description = value.trim();
  if (description.length > 5000) {
    errors.push("description must be at most 5000 characters.");
    return undefined;
  }
  return description || null;
}

function parseBoolean(
  value: unknown,
  field: string,
  errors: string[],
): boolean | undefined {
  if (typeof value !== "boolean") {
    errors.push(`${field} must be a boolean.`);
    return undefined;
  }
  return value;
}

function parseDecimalString(
  value: unknown,
  field: string,
  maxIntegerDigits: number,
  maxDecimalDigits: number,
  errors: string[],
  requirePositive = false,
): string | undefined {
  if (typeof value !== "string") {
    errors.push(`${field} must be provided as a decimal string.`);
    return undefined;
  }
  const pattern = new RegExp(
    `^(?:0|[1-9]\\d{0,${maxIntegerDigits - 1}})(?:\\.\\d{1,${maxDecimalDigits}})?$`,
  );
  if (!pattern.test(value)) {
    errors.push(`${field} has an invalid decimal format.`);
    return undefined;
  }
  if (requirePositive && Number(value) <= 0) {
    errors.push(`${field} must be greater than zero.`);
    return undefined;
  }
  return value;
}

function parseDateField(
  value: unknown,
  field: string,
  errors: string[],
): string | undefined {
  if (typeof value !== "string" || !isDateOnly(value)) {
    errors.push(`${field} must be a valid YYYY-MM-DD date.`);
    return undefined;
  }
  return value;
}

function parseOptionalDateField(
  value: unknown,
  field: string,
  errors: string[],
): string | null | undefined {
  return value === null ? null : parseDateField(value, field, errors);
}

function hasNoUnsupportedBodyFields(
  body: Record<string, unknown>,
  allowed: readonly string[],
  errors: string[],
): void {
  if (!onlyAllowedKeys(body, allowed)) {
    errors.push("Request contains unsupported fields.");
  }
}

export function parseVehicleCategoryBody(
  value: unknown,
): ParseResult<VehicleCategoryInput>;
export function parseVehicleCategoryBody(
  value: unknown,
  partial: true,
): ParseResult<VehicleCategoryPatchInput>;
export function parseVehicleCategoryBody(
  value: unknown,
  partial: false,
): ParseResult<VehicleCategoryInput>;
export function parseVehicleCategoryBody(
  value: unknown,
  partial = false,
): ParseResult<VehicleCategoryInput | VehicleCategoryPatchInput> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Request body must be an object."] };
  }
  const errors: string[] = [];
  const allowed = ["name", "slug", "description", "is_active"];
  hasNoUnsupportedBodyFields(value, allowed, errors);
  if (partial && Object.keys(value).length === 0) {
    errors.push("At least one field must be provided.");
  }

  const output: VehicleCategoryPatchInput = {};
  if (!partial || "name" in value) {
    const name = parseName(value.name, "name", errors);
    if (name !== undefined) output.name = name;
  }
  if (!partial || "slug" in value) {
    const slug = parseSlug(value.slug, errors);
    if (slug !== undefined) output.slug = slug;
  }
  if ("description" in value) {
    const description = parseDescription(value.description, errors);
    if (description !== undefined) output.description = description;
  } else if (!partial) {
    output.description = null;
  }
  if ("is_active" in value) {
    const isActive = parseBoolean(value.is_active, "is_active", errors);
    if (isActive !== undefined) output.isActive = isActive;
  } else if (!partial) {
    output.isActive = true;
  }

  return errors.length
    ? { success: false, errors }
    : { success: true, value: output };
}

export function parseVehicleTypeBody(
  value: unknown,
): ParseResult<VehicleTypeInput>;
export function parseVehicleTypeBody(
  value: unknown,
  partial: true,
): ParseResult<VehicleTypePatchInput>;
export function parseVehicleTypeBody(
  value: unknown,
  partial: false,
): ParseResult<VehicleTypeInput>;
export function parseVehicleTypeBody(
  value: unknown,
  partial = false,
): ParseResult<VehicleTypeInput | VehicleTypePatchInput> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Request body must be an object."] };
  }
  const errors: string[] = [];
  const allowed = [
    "category_id",
    "name",
    "slug",
    "seat_capacity",
    "description",
    "is_active",
  ];
  hasNoUnsupportedBodyFields(value, allowed, errors);
  if (partial && Object.keys(value).length === 0) {
    errors.push("At least one field must be provided.");
  }

  const output: VehicleTypePatchInput = {};
  if (!partial || "category_id" in value) {
    const categoryId = parseUuidFilter(
      value.category_id,
      "category_id",
      errors,
    );
    if (categoryId !== undefined) output.categoryId = categoryId;
  }
  if (!partial || "name" in value) {
    const name = parseName(value.name, "name", errors);
    if (name !== undefined) output.name = name;
  }
  if (!partial || "slug" in value) {
    const slug = parseSlug(value.slug, errors);
    if (slug !== undefined) output.slug = slug;
  }
  if (!partial || "seat_capacity" in value) {
    const seatCapacity = parseInteger(
      value.seat_capacity,
      "seat_capacity",
      errors,
      1,
      2_147_483_647,
    );
    if (seatCapacity !== undefined) output.seatCapacity = seatCapacity;
  }
  if ("description" in value) {
    const description = parseDescription(value.description, errors);
    if (description !== undefined) output.description = description;
  } else if (!partial) {
    output.description = null;
  }
  if ("is_active" in value) {
    const isActive = parseBoolean(value.is_active, "is_active", errors);
    if (isActive !== undefined) output.isActive = isActive;
  } else if (!partial) {
    output.isActive = true;
  }

  return errors.length
    ? { success: false, errors }
    : { success: true, value: output };
}

function parseNullableString(
  value: unknown,
  field: string,
  maxLength: number,
  errors: string[],
): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string") {
    errors.push(`${field} must be a string or null.`);
    return undefined;
  }
  const text = value.trim();
  if (text.length > maxLength) {
    errors.push(`${field} must be at most ${maxLength} characters.`);
    return undefined;
  }
  return text || null;
}

export function parseVehicleBody(value: unknown): ParseResult<VehicleInput>;
export function parseVehicleBody(
  value: unknown,
  partial: true,
): ParseResult<VehiclePatchInput>;
export function parseVehicleBody(
  value: unknown,
  partial: false,
): ParseResult<VehicleInput>;
export function parseVehicleBody(
  value: unknown,
  partial = false,
): ParseResult<VehicleInput | VehiclePatchInput> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Request body must be an object."] };
  }
  const errors: string[] = [];
  const allowed = [
    "vehicle_type_id",
    "plate_number",
    "vehicle_name",
    "fuel_type",
    "km_per_liter",
    "supports_with_driver",
    "supports_self_drive",
    "status",
    "is_active",
  ];
  hasNoUnsupportedBodyFields(value, allowed, errors);
  if (partial && Object.keys(value).length === 0) {
    errors.push("At least one field must be provided.");
  }

  const output: VehiclePatchInput = {};
  if (!partial || "vehicle_type_id" in value) {
    const vehicleTypeId = parseUuidFilter(
      value.vehicle_type_id,
      "vehicle_type_id",
      errors,
    );
    if (vehicleTypeId !== undefined) output.vehicleTypeId = vehicleTypeId;
  }
  if ("plate_number" in value) {
    const plateNumber = parseNullableString(
      value.plate_number,
      "plate_number",
      20,
      errors,
    );
    if (plateNumber !== undefined) output.plateNumber = plateNumber;
  } else if (!partial) {
    output.plateNumber = null;
  }
  if ("vehicle_name" in value) {
    const vehicleName = parseNullableString(
      value.vehicle_name,
      "vehicle_name",
      150,
      errors,
    );
    if (vehicleName !== undefined) output.vehicleName = vehicleName;
  } else if (!partial) {
    output.vehicleName = null;
  }
  if (!partial || "fuel_type" in value) {
    const fuelType = fuelTypes.find((fuel) => fuel === value.fuel_type);
    if (!fuelType) {
      errors.push("fuel_type is not supported.");
    } else {
      output.fuelType = fuelType;
    }
  }
  if (!partial || "km_per_liter" in value) {
    const kmPerLiter = parseDecimalString(
      value.km_per_liter,
      "km_per_liter",
      5,
      3,
      errors,
      true,
    );
    if (kmPerLiter !== undefined) output.kmPerLiter = kmPerLiter;
  }
  if ("supports_with_driver" in value) {
    const supportsWithDriver = parseBoolean(
      value.supports_with_driver,
      "supports_with_driver",
      errors,
    );
    if (supportsWithDriver !== undefined) {
      output.supportsWithDriver = supportsWithDriver;
    }
  } else if (!partial) {
    errors.push("supports_with_driver is required.");
  }
  if ("supports_self_drive" in value) {
    const supportsSelfDrive = parseBoolean(
      value.supports_self_drive,
      "supports_self_drive",
      errors,
    );
    if (supportsSelfDrive !== undefined) {
      output.supportsSelfDrive = supportsSelfDrive;
    }
  } else if (!partial) {
    errors.push("supports_self_drive is required.");
  }
  if (
    output.supportsWithDriver === false &&
    output.supportsSelfDrive === false
  ) {
    errors.push("At least one rental mode must be supported.");
  }
  if ("status" in value) {
    const status = vehicleStatuses.find((item) => item === value.status);
    if (!status) {
      errors.push("status is not supported.");
    } else {
      output.status = status;
    }
  } else if (!partial) {
    output.status = "available";
  }
  if ("is_active" in value) {
    const isActive = parseBoolean(value.is_active, "is_active", errors);
    if (isActive !== undefined) output.isActive = isActive;
  } else if (!partial) {
    output.isActive = true;
  }

  return errors.length
    ? { success: false, errors }
    : { success: true, value: output };
}

export function parseVehicleRateBody(
  value: unknown,
): ParseResult<VehicleRateInput>;
export function parseVehicleRateBody(
  value: unknown,
  partial: true,
): ParseResult<VehicleRatePatchInput>;
export function parseVehicleRateBody(
  value: unknown,
  partial: false,
): ParseResult<VehicleRateInput>;
export function parseVehicleRateBody(
  value: unknown,
  partial = false,
): ParseResult<VehicleRateInput | VehicleRatePatchInput> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Request body must be an object."] };
  }
  const errors: string[] = [];
  const allowed = [
    "rental_mode",
    "daily_rate",
    "driver_daily_rate",
    "crew_daily_rate",
    "effective_from",
    "effective_to",
    "is_active",
  ];
  hasNoUnsupportedBodyFields(
    value,
    partial ? ["vehicle_type_id", ...allowed] : allowed,
    errors,
  );
  if (partial && Object.keys(value).length === 0) {
    errors.push("At least one field must be provided.");
  }

  const output: VehicleRatePatchInput = {};
  if (partial && "vehicle_type_id" in value) {
    const vehicleTypeId = parseUuidFilter(
      value.vehicle_type_id,
      "vehicle_type_id",
      errors,
    );
    if (vehicleTypeId !== undefined) output.vehicleTypeId = vehicleTypeId;
  }
  if (!partial || "rental_mode" in value) {
    const rentalMode = rentalModes.find((mode) => mode === value.rental_mode);
    if (!rentalMode) {
      errors.push("rental_mode is not supported.");
    } else {
      output.rentalMode = rentalMode;
    }
  }
  const decimals = [
    ["daily_rate", "dailyRate", 12, true],
    ["driver_daily_rate", "driverDailyRate", 12, false],
    ["crew_daily_rate", "crewDailyRate", 12, false],
  ] as const;
  for (const [field, property, integerDigits, required] of decimals) {
    if (field in value || (!partial && required)) {
      const parsed = parseDecimalString(
        value[field],
        field,
        integerDigits,
        2,
        errors,
      );
      if (parsed !== undefined) output[property] = parsed;
    } else if (!partial && !required) {
      output[property] = "0.00";
    }
  }
  if (!partial || "effective_from" in value) {
    const effectiveFrom = parseDateField(
      value.effective_from,
      "effective_from",
      errors,
    );
    if (effectiveFrom !== undefined) output.effectiveFrom = effectiveFrom;
  }
  if ("effective_to" in value) {
    const effectiveTo = parseOptionalDateField(
      value.effective_to,
      "effective_to",
      errors,
    );
    if (effectiveTo !== undefined) output.effectiveTo = effectiveTo;
  } else if (!partial) {
    output.effectiveTo = null;
  }
  if ("is_active" in value) {
    const isActive = parseBoolean(value.is_active, "is_active", errors);
    if (isActive !== undefined) output.isActive = isActive;
  } else if (!partial) {
    output.isActive = true;
  }

  if (
    output.effectiveFrom !== undefined &&
    output.effectiveTo !== undefined &&
    output.effectiveTo !== null &&
    output.effectiveTo < output.effectiveFrom
  ) {
    errors.push("effective_to must not be before effective_from.");
  }

  return errors.length
    ? { success: false, errors }
    : { success: true, value: output };
}
