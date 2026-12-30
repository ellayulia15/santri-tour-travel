import type { FuelType } from "../models/vehicle-master.models.js";
import type { TollVehicleClass } from "../models/location-route-toll.models.js";
import type { ChargingType } from "../models/operational-cost.models.js";
import type { ParseResult } from "./auth-validation.js";
import { decimalToScaledInteger } from "./decimal-amount.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fuelTypes: readonly FuelType[] = [
  "Solar",
  "Dexlite",
  "Biosolar",
  "Pertalite",
  "Pertamax",
];
const chargingTypes: readonly ChargingType[] = ["per_visit", "per_day"];
const tollClasses: readonly TollVehicleClass[] = ["I", "II", "III", "IV", "V"];
const pageSizeDefault = 20;
const pageSizeMax = 100;

export interface PageQuery {
  page: number;
  limit: number;
  offset: number;
}

export interface VehicleOperationalSettingListQuery extends PageQuery {
  vehicleTypeId?: string;
  isActive?: boolean;
}

export interface FuelPriceListQuery extends PageQuery {
  fuelType?: FuelType;
  isActive?: boolean;
  effectiveOn?: string;
}

export interface ParkingRateListQuery extends PageQuery {
  locationId?: string;
  vehicleCategoryId?: string;
  chargingType?: ChargingType;
  isActive?: boolean;
  effectiveOn?: string;
}

export interface CrewTypeListQuery extends PageQuery {
  search?: string;
  isActive?: boolean;
}

export interface CrewAllowanceRateListQuery extends PageQuery {
  crewTypeId?: string;
  vehicleCategoryId?: string;
  scope?: "general" | "category";
  isActive?: boolean;
  effectiveOn?: string;
}

export interface OperationalCostSettingListQuery extends PageQuery {
  search?: string;
  isActive?: boolean;
}

export interface VehicleTollClassMappingListQuery extends PageQuery {
  vehicleTypeId?: string;
  vehicleClass?: TollVehicleClass;
  isActive?: boolean;
}

export interface VehicleOperationalSettingInput {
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

export type VehicleOperationalSettingPatchInput = Partial<
  Omit<VehicleOperationalSettingInput, "vehicleTypeId">
>;

export interface FuelPriceInput {
  fuelType: FuelType;
  pricePerLiter: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

export type FuelPricePatchInput = Partial<FuelPriceInput>;

export interface ParkingRateInput {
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

export type ParkingRatePatchInput = Partial<ParkingRateInput>;

export interface CrewTypeInput {
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export type CrewTypePatchInput = Partial<CrewTypeInput>;

export interface CrewAllowanceRateInput {
  crewTypeId: string;
  vehicleCategoryId: string | null;
  dailyRate: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  notes: string | null;
  isActive: boolean;
}

export type CrewAllowanceRatePatchInput = Partial<
  Omit<CrewAllowanceRateInput, "crewTypeId">
>;

export interface OperationalCostSettingPatchInput {
  value?: string;
  description?: string | null;
  isActive?: boolean;
}

export interface VehicleTollClassMappingInput {
  vehicleTypeId: string;
  vehicleClass: TollVehicleClass;
  isActive: boolean;
}

export type VehicleTollClassMappingPatchInput = Partial<
  Omit<VehicleTollClassMappingInput, "vehicleTypeId">
>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unsupportedKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  errors: string[],
): void {
  if (Object.keys(value).some((key) => !allowed.includes(key))) {
    errors.push("Request contains unsupported fields.");
  }
}

function parsePage(
  value: Record<string, unknown>,
  errors: string[],
): PageQuery | undefined {
  const parseInteger = (input: unknown, name: string, max: number) => {
    const parsed =
      typeof input === "number"
        ? input
        : typeof input === "string" && /^\d+$/.test(input)
          ? Number(input)
          : Number.NaN;
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
      errors.push(`${name} must be an integer between 1 and ${max}.`);
      return undefined;
    }
    return parsed;
  };
  const page =
    value.page === undefined
      ? 1
      : parseInteger(value.page, "page", Number.MAX_SAFE_INTEGER);
  const limit =
    value.limit === undefined
      ? pageSizeDefault
      : parseInteger(value.limit, "limit", pageSizeMax);
  if (page === undefined || limit === undefined) return undefined;
  const offset = (page - 1) * limit;
  if (!Number.isSafeInteger(offset)) {
    errors.push("page is too large.");
    return undefined;
  }
  return { page, limit, offset };
}

function parseListQuery<T extends PageQuery>(
  value: unknown,
  allowedFilters: readonly string[],
  parseFilters: (
    record: Record<string, unknown>,
    errors: string[],
  ) => Omit<T, keyof PageQuery>,
): ParseResult<T> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Query parameters are invalid."] };
  }
  const errors: string[] = [];
  unsupportedKeys(value, ["page", "limit", ...allowedFilters], errors);
  const page = parsePage(value, errors);
  const filters = parseFilters(value, errors);
  if (errors.length || !page) return { success: false, errors };
  return { success: true, value: { ...page, ...filters } as T };
}

function parseUuid(
  value: unknown,
  field: string,
  errors: string[],
): string | undefined {
  if (typeof value !== "string" || !uuidPattern.test(value)) {
    errors.push(`${field} must be a valid UUID.`);
    return undefined;
  }
  return value.toLowerCase();
}

function optionalUuid(
  value: unknown,
  field: string,
  errors: string[],
): string | undefined {
  return value === undefined ? undefined : parseUuid(value, field, errors);
}

function nullableUuid(
  value: unknown,
  field: string,
  errors: string[],
): string | null | undefined {
  if (value === null) return null;
  return optionalUuid(value, field, errors);
}

function parseBoolean(
  value: unknown,
  field: string,
  errors: string[],
): boolean | undefined {
  if (value === undefined) return undefined;
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  errors.push(`${field} must be true or false.`);
  return undefined;
}

export function isIsoDateOnly(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function parseDate(
  value: unknown,
  field: string,
  errors: string[],
): string | undefined {
  if (!isIsoDateOnly(value)) {
    errors.push(`${field} must be a valid YYYY-MM-DD date.`);
    return undefined;
  }
  return value;
}

function parseText(
  value: unknown,
  field: string,
  maxLength: number,
  errors: string[],
): string | undefined {
  if (typeof value !== "string") {
    errors.push(`${field} must be a string.`);
    return undefined;
  }
  const result = value.trim();
  if (result.length < 1 || result.length > maxLength) {
    errors.push(`${field} must contain 1 to ${maxLength} characters.`);
    return undefined;
  }
  return result;
}

function parseNullableText(
  value: unknown,
  field: string,
  maxLength: number,
  errors: string[],
): string | null | undefined {
  return value === null ? null : parseText(value, field, maxLength, errors);
}

function parseDecimal(
  value: unknown,
  field: string,
  maximumIntegerDigits: number,
  scale: number,
  errors: string[],
  positive = false,
): string | undefined {
  if (
    typeof value !== "string" ||
    !new RegExp(
      `^(?:0|[1-9]\\d{0,${maximumIntegerDigits - 1}})(?:\\.\\d{1,${scale}})?$`,
    ).test(value)
  ) {
    errors.push(`${field} exceeds its DECIMAL precision or scale.`);
    return undefined;
  }
  if (positive && /^0(?:\.0+)?$/.test(value)) {
    errors.push(`${field} must be greater than zero.`);
    return undefined;
  }
  return value;
}

function parseOptionalEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
  errors: string[],
): T | undefined {
  if (value === undefined) return undefined;
  const result = allowed.find((item) => item === value);
  if (!result) errors.push(`${field} is not supported.`);
  return result;
}

function parseRequiredEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
  errors: string[],
): T | undefined {
  if (value === undefined) {
    errors.push(`${field} is required.`);
    return undefined;
  }
  return parseOptionalEnum(value, field, allowed, errors);
}

function parseActiveFilter(
  record: Record<string, unknown>,
  errors: string[],
): boolean | undefined {
  return parseBoolean(record.is_active, "is_active", errors);
}

export function parseVehicleOperationalSettingListQuery(
  value: unknown,
): ParseResult<VehicleOperationalSettingListQuery> {
  return parseListQuery(
    value,
    ["vehicle_type_id", "is_active"],
    (record, errors) => ({
      vehicleTypeId: optionalUuid(
        record.vehicle_type_id,
        "vehicle_type_id",
        errors,
      ),
      isActive: parseActiveFilter(record, errors),
    }),
  );
}

export function parseFuelPriceListQuery(
  value: unknown,
): ParseResult<FuelPriceListQuery> {
  return parseListQuery(value, ["fuel_type", "is_active", "effective_on"], (record, errors) => ({
    fuelType: parseOptionalEnum(record.fuel_type, "fuel_type", fuelTypes, errors),
    isActive: parseActiveFilter(record, errors),
    effectiveOn:
      record.effective_on === undefined
        ? undefined
        : parseDate(record.effective_on, "effective_on", errors),
  }));
}

export function parseParkingRateListQuery(
  value: unknown,
): ParseResult<ParkingRateListQuery> {
  return parseListQuery(
    value,
    [
      "location_id",
      "vehicle_category_id",
      "charging_type",
      "is_active",
      "effective_on",
    ],
    (record, errors) => ({
      locationId: optionalUuid(record.location_id, "location_id", errors),
      vehicleCategoryId: optionalUuid(
        record.vehicle_category_id,
        "vehicle_category_id",
        errors,
      ),
      chargingType: parseOptionalEnum(
        record.charging_type,
        "charging_type",
        chargingTypes,
        errors,
      ),
      isActive: parseActiveFilter(record, errors),
      effectiveOn:
        record.effective_on === undefined
          ? undefined
          : parseDate(record.effective_on, "effective_on", errors),
    }),
  );
}

export function parseCrewTypeListQuery(
  value: unknown,
): ParseResult<CrewTypeListQuery> {
  return parseListQuery(value, ["q", "is_active"], (record, errors) => ({
    search:
      record.q === undefined ? undefined : parseText(record.q, "q", 80, errors),
    isActive: parseActiveFilter(record, errors),
  }));
}

export function parseCrewAllowanceRateListQuery(
  value: unknown,
): ParseResult<CrewAllowanceRateListQuery> {
  return parseListQuery(
    value,
    [
      "crew_type_id",
      "vehicle_category_id",
      "scope",
      "is_active",
      "effective_on",
    ],
    (record, errors) => {
      const scope = parseOptionalEnum(
        record.scope,
        "scope",
        ["general", "category"] as const,
        errors,
      );
      return {
        crewTypeId: optionalUuid(record.crew_type_id, "crew_type_id", errors),
        vehicleCategoryId: optionalUuid(
          record.vehicle_category_id,
          "vehicle_category_id",
          errors,
        ),
        scope,
        isActive: parseActiveFilter(record, errors),
        effectiveOn:
          record.effective_on === undefined
            ? undefined
            : parseDate(record.effective_on, "effective_on", errors),
      };
    },
  );
}

export function parseOperationalCostSettingListQuery(
  value: unknown,
): ParseResult<OperationalCostSettingListQuery> {
  return parseListQuery(value, ["q", "is_active"], (record, errors) => ({
    search:
      record.q === undefined ? undefined : parseText(record.q, "q", 100, errors),
    isActive: parseActiveFilter(record, errors),
  }));
}

export function parseVehicleTollClassMappingListQuery(
  value: unknown,
): ParseResult<VehicleTollClassMappingListQuery> {
  return parseListQuery(value, ["vehicle_type_id", "vehicle_class", "is_active"], (record, errors) => ({
    vehicleTypeId: optionalUuid(
      record.vehicle_type_id,
      "vehicle_type_id",
      errors,
    ),
    vehicleClass: parseOptionalEnum(
      record.vehicle_class,
      "vehicle_class",
      tollClasses,
      errors,
    ),
    isActive: parseActiveFilter(record, errors),
  }));
}

function bodyRecord(
  value: unknown,
  partial: boolean,
  allowed: readonly string[],
): { record: Record<string, unknown>; errors: string[] } | ParseResult<never> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Request body must be an object."] };
  }
  const errors: string[] = [];
  unsupportedKeys(value, allowed, errors);
  if (partial && Object.keys(value).length === 0) {
    errors.push("At least one field must be provided.");
  }
  return { record: value, errors };
}

function required(
  record: Record<string, unknown>,
  key: string,
  partial: boolean,
): boolean {
  return !partial || key in record;
}

export function parseVehicleOperationalSettingBody(
  value: unknown,
): ParseResult<VehicleOperationalSettingInput>;
export function parseVehicleOperationalSettingBody(
  value: unknown,
  partial: true,
): ParseResult<VehicleOperationalSettingPatchInput>;
export function parseVehicleOperationalSettingBody(
  value: unknown,
  partial = false,
): ParseResult<
  VehicleOperationalSettingInput | VehicleOperationalSettingPatchInput
> {
  const base = bodyRecord(
    value,
    partial,
    [
      ...(!partial ? ["vehicle_type_id"] : []),
      "fuel_type",
      "fuel_consumption_km_per_liter",
      "parking_cost_per_day",
      "driver_allowance_per_day",
      "crew_allowance_per_day",
      "operational_buffer_percentage",
      "notes",
      "is_active",
    ],
  );
  if ("success" in base) return base;
  const { record, errors } = base;
  const output: VehicleOperationalSettingPatchInput & {
    vehicleTypeId?: string;
  } = {};
  if (!partial) {
    const id = parseUuid(record.vehicle_type_id, "vehicle_type_id", errors);
    if (id) output.vehicleTypeId = id;
  }
  if (required(record, "fuel_type", partial)) {
    const fuelType = partial
      ? parseOptionalEnum(record.fuel_type, "fuel_type", fuelTypes, errors)
      : parseRequiredEnum(record.fuel_type, "fuel_type", fuelTypes, errors);
    if (fuelType) output.fuelType = fuelType;
  }
  const decimalFields = [
    ["fuel_consumption_km_per_liter", "fuelConsumptionKmPerLiter", 5, 3, true],
    ["parking_cost_per_day", "legacyParkingCostPerDay", 12, 2, false],
    ["driver_allowance_per_day", "legacyDriverAllowancePerDay", 12, 2, false],
    ["crew_allowance_per_day", "legacyCrewAllowancePerDay", 12, 2, false],
    ["operational_buffer_percentage", "operationalBufferPercentage", 3, 2, false],
  ] as const;
  for (const [field, property, integerDigits, scale, positive] of decimalFields) {
    if (!required(record, field, partial)) continue;
    const parsed = parseDecimal(
      record[field],
      field,
      integerDigits,
      scale,
      errors,
      positive,
    );
    if (parsed !== undefined) {
      if (property === "fuelConsumptionKmPerLiter") output.fuelConsumptionKmPerLiter = parsed;
      if (property === "legacyParkingCostPerDay") output.legacyParkingCostPerDay = parsed;
      if (property === "legacyDriverAllowancePerDay") output.legacyDriverAllowancePerDay = parsed;
      if (property === "legacyCrewAllowancePerDay") output.legacyCrewAllowancePerDay = parsed;
      if (property === "operationalBufferPercentage") output.operationalBufferPercentage = parsed;
    }
  }
  if (record.operational_buffer_percentage !== undefined) {
    const percentage = output.operationalBufferPercentage;
    if (
      percentage &&
      decimalToScaledInteger(percentage, 2, 3) > 10_000n
    ) {
      errors.push("operational_buffer_percentage must not exceed 100.");
    }
  }
  if ("notes" in record) {
    const notes = parseNullableText(record.notes, "notes", 5000, errors);
    if (notes !== undefined) output.notes = notes;
  } else if (!partial) {
    output.notes = null;
  }
  if ("is_active" in record) {
    const active = parseBoolean(record.is_active, "is_active", errors);
    if (active !== undefined) output.isActive = active;
  } else if (!partial) {
    output.isActive = true;
  }
  return errors.length
    ? { success: false, errors }
    : { success: true, value: output as VehicleOperationalSettingInput | VehicleOperationalSettingPatchInput };
}

function parseDatePeriod(
  record: Record<string, unknown>,
  errors: string[],
  partial: boolean,
) {
  let effectiveFrom: string | undefined;
  let effectiveTo: string | null | undefined;
  if (required(record, "effective_from", partial)) {
    effectiveFrom = parseDate(record.effective_from, "effective_from", errors);
  }
  if ("effective_to" in record) {
    effectiveTo =
      record.effective_to === null
        ? null
        : parseDate(record.effective_to, "effective_to", errors);
  } else if (!partial) {
    effectiveTo = null;
  }
  if (
    effectiveFrom !== undefined &&
    effectiveTo !== undefined &&
    effectiveTo !== null &&
    effectiveTo < effectiveFrom
  ) {
    errors.push("effective_to must not be before effective_from.");
  }
  return { effectiveFrom, effectiveTo };
}

export function parseFuelPriceBody(value: unknown): ParseResult<FuelPriceInput>;
export function parseFuelPriceBody(
  value: unknown,
  partial: true,
): ParseResult<FuelPricePatchInput>;
export function parseFuelPriceBody(
  value: unknown,
  partial = false,
): ParseResult<FuelPriceInput | FuelPricePatchInput> {
  const base = bodyRecord(
    value,
    partial,
    ["fuel_type", "price_per_liter", "effective_from", "effective_to", "is_active"],
  );
  if ("success" in base) return base;
  const { record, errors } = base;
  const output: FuelPricePatchInput = {};
  if (required(record, "fuel_type", partial)) {
    const fuelType = partial
      ? parseOptionalEnum(record.fuel_type, "fuel_type", fuelTypes, errors)
      : parseRequiredEnum(record.fuel_type, "fuel_type", fuelTypes, errors);
    if (fuelType) output.fuelType = fuelType;
  }
  if (required(record, "price_per_liter", partial)) {
    const price = parseDecimal(record.price_per_liter, "price_per_liter", 10, 2, errors);
    if (price !== undefined) output.pricePerLiter = price;
  }
  Object.assign(output, parseDatePeriod(record, errors, partial));
  if ("is_active" in record) {
    const active = parseBoolean(record.is_active, "is_active", errors);
    if (active !== undefined) output.isActive = active;
  } else if (!partial) {
    output.isActive = true;
  }
  return errors.length
    ? { success: false, errors }
    : { success: true, value: output as FuelPriceInput | FuelPricePatchInput };
}

export function parseParkingRateBody(value: unknown): ParseResult<ParkingRateInput>;
export function parseParkingRateBody(
  value: unknown,
  partial: true,
): ParseResult<ParkingRatePatchInput>;
export function parseParkingRateBody(
  value: unknown,
  partial = false,
): ParseResult<ParkingRateInput | ParkingRatePatchInput> {
  const base = bodyRecord(
    value,
    partial,
    [
      "location_id",
      "name",
      "vehicle_category_id",
      "price",
      "charging_type",
      "effective_from",
      "effective_to",
      "notes",
      "is_active",
    ],
  );
  if ("success" in base) return base;
  const { record, errors } = base;
  const output: ParkingRatePatchInput = {};
  for (const [field, property] of [
    ["location_id", "locationId"],
    ["vehicle_category_id", "vehicleCategoryId"],
  ] as const) {
    if (field in record) {
      const id = nullableUuid(record[field], field, errors);
      if (id !== undefined) output[property] = id;
    } else if (!partial) {
      output[property] = null;
    }
  }
  if (required(record, "name", partial)) {
    const name = parseText(record.name, "name", 180, errors);
    if (name) output.name = name;
  }
  if (required(record, "price", partial)) {
    const price = parseDecimal(record.price, "price", 12, 2, errors);
    if (price !== undefined) output.price = price;
  }
  if (required(record, "charging_type", partial)) {
    const chargingType = partial
      ? parseOptionalEnum(
          record.charging_type,
          "charging_type",
          chargingTypes,
          errors,
        )
      : parseRequiredEnum(
          record.charging_type,
          "charging_type",
          chargingTypes,
          errors,
        );
    if (chargingType) output.chargingType = chargingType;
  }
  Object.assign(output, parseDatePeriod(record, errors, partial));
  if ("notes" in record) {
    const notes = parseNullableText(record.notes, "notes", 5000, errors);
    if (notes !== undefined) output.notes = notes;
  } else if (!partial) {
    output.notes = null;
  }
  if ("is_active" in record) {
    const active = parseBoolean(record.is_active, "is_active", errors);
    if (active !== undefined) output.isActive = active;
  } else if (!partial) {
    output.isActive = true;
  }
  return errors.length
    ? { success: false, errors }
    : { success: true, value: output as ParkingRateInput | ParkingRatePatchInput };
}

export function parseCrewTypeBody(value: unknown): ParseResult<CrewTypeInput>;
export function parseCrewTypeBody(
  value: unknown,
  partial: true,
): ParseResult<CrewTypePatchInput>;
export function parseCrewTypeBody(
  value: unknown,
  partial = false,
): ParseResult<CrewTypeInput | CrewTypePatchInput> {
  const base = bodyRecord(value, partial, ["code", "name", "description", "is_active"]);
  if ("success" in base) return base;
  const { record, errors } = base;
  const output: CrewTypePatchInput = {};
  if (required(record, "code", partial)) {
    const code = parseText(record.code, "code", 80, errors);
    if (code) output.code = code;
  }
  if (required(record, "name", partial)) {
    const name = parseText(record.name, "name", 150, errors);
    if (name) output.name = name;
  }
  if ("description" in record) {
    const description = parseNullableText(record.description, "description", 5000, errors);
    if (description !== undefined) output.description = description;
  } else if (!partial) {
    output.description = null;
  }
  if ("is_active" in record) {
    const active = parseBoolean(record.is_active, "is_active", errors);
    if (active !== undefined) output.isActive = active;
  } else if (!partial) {
    output.isActive = true;
  }
  return errors.length
    ? { success: false, errors }
    : { success: true, value: output as CrewTypeInput | CrewTypePatchInput };
}

export function parseCrewAllowanceRateBody(
  value: unknown,
): ParseResult<CrewAllowanceRateInput>;
export function parseCrewAllowanceRateBody(
  value: unknown,
  partial: true,
): ParseResult<CrewAllowanceRatePatchInput>;
export function parseCrewAllowanceRateBody(
  value: unknown,
  partial = false,
): ParseResult<CrewAllowanceRateInput | CrewAllowanceRatePatchInput> {
  const base = bodyRecord(
    value,
    partial,
    [
      ...(!partial ? ["crew_type_id"] : []),
      "vehicle_category_id",
      "daily_rate",
      "effective_from",
      "effective_to",
      "notes",
      "is_active",
    ],
  );
  if ("success" in base) return base;
  const { record, errors } = base;
  const output: CrewAllowanceRatePatchInput & { crewTypeId?: string } = {};
  if (!partial) {
    const id = parseUuid(record.crew_type_id, "crew_type_id", errors);
    if (id) output.crewTypeId = id;
  }
  if ("vehicle_category_id" in record) {
    const id = nullableUuid(record.vehicle_category_id, "vehicle_category_id", errors);
    if (id !== undefined) output.vehicleCategoryId = id;
  } else if (!partial) {
    output.vehicleCategoryId = null;
  }
  if (required(record, "daily_rate", partial)) {
    const dailyRate = parseDecimal(record.daily_rate, "daily_rate", 12, 2, errors);
    if (dailyRate !== undefined) output.dailyRate = dailyRate;
  }
  Object.assign(output, parseDatePeriod(record, errors, partial));
  if ("notes" in record) {
    const notes = parseNullableText(record.notes, "notes", 5000, errors);
    if (notes !== undefined) output.notes = notes;
  } else if (!partial) {
    output.notes = null;
  }
  if ("is_active" in record) {
    const active = parseBoolean(record.is_active, "is_active", errors);
    if (active !== undefined) output.isActive = active;
  } else if (!partial) {
    output.isActive = true;
  }
  return errors.length
    ? { success: false, errors }
    : { success: true, value: output as CrewAllowanceRateInput | CrewAllowanceRatePatchInput };
}

export function parseOperationalCostSettingPatchBody(
  value: unknown,
): ParseResult<OperationalCostSettingPatchInput> {
  const base = bodyRecord(value, true, ["value", "description", "is_active"]);
  if ("success" in base) return base;
  const { record, errors } = base;
  const output: OperationalCostSettingPatchInput = {};
  if ("value" in record) {
    const parsed = parseDecimal(record.value, "value", 10, 4, errors);
    if (parsed !== undefined) output.value = parsed;
  }
  if ("description" in record) {
    const description = parseNullableText(record.description, "description", 5000, errors);
    if (description !== undefined) output.description = description;
  }
  if ("is_active" in record) {
    const active = parseBoolean(record.is_active, "is_active", errors);
    if (active !== undefined) output.isActive = active;
  }
  return errors.length
    ? { success: false, errors }
    : { success: true, value: output };
}

export function parseVehicleTollClassMappingBody(
  value: unknown,
): ParseResult<VehicleTollClassMappingInput>;
export function parseVehicleTollClassMappingBody(
  value: unknown,
  partial: true,
): ParseResult<VehicleTollClassMappingPatchInput>;
export function parseVehicleTollClassMappingBody(
  value: unknown,
  partial = false,
): ParseResult<
  VehicleTollClassMappingInput | VehicleTollClassMappingPatchInput
> {
  const base = bodyRecord(
    value,
    partial,
    [...(!partial ? ["vehicle_type_id"] : []), "vehicle_class", "is_active"],
  );
  if ("success" in base) return base;
  const { record, errors } = base;
  const output: VehicleTollClassMappingPatchInput & {
    vehicleTypeId?: string;
  } = {};
  if (!partial) {
    const id = parseUuid(record.vehicle_type_id, "vehicle_type_id", errors);
    if (id) output.vehicleTypeId = id;
  }
  if (required(record, "vehicle_class", partial)) {
    const vehicleClass = partial
      ? parseOptionalEnum(
          record.vehicle_class,
          "vehicle_class",
          tollClasses,
          errors,
        )
      : parseRequiredEnum(
          record.vehicle_class,
          "vehicle_class",
          tollClasses,
          errors,
        );
    if (vehicleClass) output.vehicleClass = vehicleClass;
  }
  if ("is_active" in record) {
    const active = parseBoolean(record.is_active, "is_active", errors);
    if (active !== undefined) output.isActive = active;
  } else if (!partial) {
    output.isActive = true;
  }
  return errors.length
    ? { success: false, errors }
    : {
        success: true,
        value: output as
          | VehicleTollClassMappingInput
          | VehicleTollClassMappingPatchInput,
      };
}
