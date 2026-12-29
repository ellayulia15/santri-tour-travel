import type {
  TollVerificationStatus,
  TollVehicleClass,
} from "../models/location-route-toll.models.js";
import type { ParseResult } from "./auth-validation.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const verificationStatuses = ["verified", "needs_confirmation"] as const;
const tollVehicleClasses = ["I", "II", "III", "IV", "V"] as const;
const defaultPageSize = 20;
const maximumPageSize = 100;

export interface PageQuery {
  page: number;
  limit: number;
  offset: number;
  sortOrder: "asc" | "desc";
}

export interface LocationListQuery extends PageQuery {
  search?: string;
  province?: string;
  regency?: string;
  district?: string;
  village?: string;
  isActive?: boolean;
  sortBy: "name" | "province" | "regency" | "created_at";
}

export interface RouteListQuery extends PageQuery {
  originLocationId?: string;
  destinationLocationId?: string;
  isActive?: boolean;
  sortBy: "created_at" | "distance_km" | "duration_minutes";
}

export interface TollRouteListQuery extends PageQuery {
  originLocationId?: string;
  destinationLocationId?: string;
  verificationStatus?: TollVerificationStatus;
  isActive?: boolean;
  sortBy: "name" | "created_at";
}

export interface LocationInput {
  name: string;
  province: string;
  regency: string;
  district: string | null;
  village: string | null;
  address: string | null;
  latitude: string | null;
  longitude: string | null;
  isActive: boolean;
}

export type LocationPatchInput = Partial<LocationInput>;

export interface ManualRouteInput {
  originLocationId: string;
  destinationLocationId: string;
  distanceKm: string;
  estimatedDurationMinutes: number | null;
  notes: string | null;
  isActive: boolean;
}

export type ManualRoutePatchInput = Partial<ManualRouteInput>;

export interface TollRouteInput {
  originLocationId: string;
  destinationLocationId: string;
  name: string;
  dataSource: string;
  verificationStatus: TollVerificationStatus;
  notes: string | null;
  isActive: boolean;
}

export type TollRoutePatchInput = Partial<TollRouteInput>;

export interface TollSegmentInput {
  sequence: number;
  entryGate: string;
  exitGate: string;
  notes: string | null;
}

export type TollSegmentPatchInput = Partial<TollSegmentInput>;

export interface TollRateInput {
  vehicleClass: TollVehicleClass;
  price: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  dataSource: string;
  verifiedAt: string | null;
}

export type TollRatePatchInput = Partial<TollRateInput>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function addUnsupportedKeyError(
  value: Record<string, unknown>,
  allowed: readonly string[],
  errors: string[],
): void {
  if (!hasOnlyKeys(value, allowed)) {
    errors.push("Request contains unsupported fields.");
  }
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
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
    errors.push(`${field} must be an integer between ${minimum} and ${maximum}.`);
    return undefined;
  }
  return parsed;
}

function parsePage(
  value: Record<string, unknown>,
  errors: string[],
): PageQuery | undefined {
  const page =
    value.page === undefined
      ? 1
      : parseInteger(value.page, "page", errors, 1, Number.MAX_SAFE_INTEGER);
  const limit =
    value.limit === undefined
      ? defaultPageSize
      : parseInteger(value.limit, "limit", errors, 1, maximumPageSize);
  const sortOrder = value.sort_order === undefined ? "asc" : value.sort_order;
  if (sortOrder !== "asc" && sortOrder !== "desc") {
    errors.push("sort_order must be asc or desc.");
  }
  if (page === undefined || limit === undefined) return undefined;
  const offset = (page - 1) * limit;
  if (!Number.isSafeInteger(offset)) {
    errors.push("page is too large.");
    return undefined;
  }
  return {
    page,
    limit,
    offset,
    sortOrder: sortOrder === "desc" ? "desc" : "asc",
  };
}

function parseOptionalText(
  value: unknown,
  field: string,
  maxLength: number,
  errors: string[],
): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    errors.push(`${field} must be a string.`);
    return undefined;
  }
  const result = value.trim();
  if (result.length === 0 || result.length > maxLength) {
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
  if (value === null) return null;
  return parseOptionalText(value, field, maxLength, errors);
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

function parseActiveFilter(
  value: unknown,
  errors: string[],
): boolean | undefined {
  if (value === undefined) return undefined;
  if (value === "true" || value === true) return true;
  if (value === "false" || value === false) return false;
  errors.push("is_active must be true or false.");
  return undefined;
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

function parseUuid(
  value: unknown,
  field: string,
  errors: string[],
): string | undefined {
  if (value === undefined) return undefined;
  if (!isUuid(value)) {
    errors.push(`${field} must be a valid UUID.`);
    return undefined;
  }
  return value.toLowerCase();
}

function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parseDate(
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

function parseNullableDate(
  value: unknown,
  field: string,
  errors: string[],
): string | null | undefined {
  if (value === null) return null;
  return parseDate(value, field, errors);
}

function parseDecimal(
  value: unknown,
  field: string,
  integerDigits: number,
  decimalDigits: number,
  errors: string[],
  positive = false,
): string | undefined {
  const text =
    typeof value === "number" && Number.isFinite(value)
      ? String(value)
      : typeof value === "string"
        ? value
        : "";
  const pattern = new RegExp(
    `^-?(?:0|[1-9]\\d{0,${integerDigits - 1}})(?:\\.\\d{1,${decimalDigits}})?$`,
  );
  if (!pattern.test(text)) {
    errors.push(`${field} has an invalid decimal format.`);
    return undefined;
  }
  const number = Number(text);
  if (!Number.isFinite(number) || (positive && number <= 0)) {
    errors.push(`${field} must be greater than zero.`);
    return undefined;
  }
  return text;
}

function parseCoordinate(
  value: unknown,
  field: string,
  minimum: number,
  maximum: number,
  errors: string[],
): string | null | undefined {
  if (value === null) return null;
  const decimal = parseDecimal(value, field, 3, 7, errors);
  if (decimal === undefined) return undefined;
  const number = Number(decimal);
  if (number < minimum || number > maximum) {
    errors.push(`${field} must be between ${minimum} and ${maximum}.`);
    return undefined;
  }
  return decimal;
}

function parseIsoDateTime(
  value: unknown,
  field: string,
  errors: string[],
): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(value)) {
    errors.push(`${field} must be an ISO date-time or null.`);
    return undefined;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    errors.push(`${field} must be a valid ISO date-time or null.`);
    return undefined;
  }
  return date.toISOString();
}

export function parseLocationListQuery(
  value: unknown,
  admin = false,
): ParseResult<LocationListQuery> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Query parameters are invalid."] };
  }
  const allowed = [
    "page",
    "limit",
    "q",
    "province",
    "regency",
    "district",
    "village",
    "sort_by",
    "sort_order",
    ...(admin ? ["is_active"] : []),
  ];
  const errors: string[] = [];
  addUnsupportedKeyError(value, allowed, errors);
  const page = parsePage(value, errors);
  const search = parseOptionalText(value.q, "q", 120, errors);
  const province = parseOptionalText(value.province, "province", 120, errors);
  const regency = parseOptionalText(value.regency, "regency", 120, errors);
  const district = parseOptionalText(value.district, "district", 120, errors);
  const village = parseOptionalText(value.village, "village", 120, errors);
  const isActive = admin ? parseActiveFilter(value.is_active, errors) : undefined;
  const sortBy = value.sort_by ?? "name";
  if (
    sortBy !== "name" &&
    sortBy !== "province" &&
    sortBy !== "regency" &&
    sortBy !== "created_at"
  ) {
    errors.push("sort_by is not supported for locations.");
  }
  if (errors.length || !page) {
    return { success: false, errors };
  }
  return {
    success: true,
    value: {
      ...page,
      search,
      province,
      regency,
      district,
      village,
      isActive,
      sortBy:
        sortBy === "province" || sortBy === "regency" || sortBy === "created_at"
          ? sortBy
          : "name",
    },
  };
}

export function parsePageQuery(value: unknown): ParseResult<PageQuery> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Query parameters are invalid."] };
  }
  const errors: string[] = [];
  addUnsupportedKeyError(value, ["page", "limit", "sort_order"], errors);
  const page = parsePage(value, errors);
  return errors.length || !page
    ? { success: false, errors }
    : { success: true, value: page };
}

export function parseRouteListQuery(
  value: unknown,
  admin = false,
): ParseResult<RouteListQuery> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Query parameters are invalid."] };
  }
  const allowed = [
    "page",
    "limit",
    "origin_location_id",
    "destination_location_id",
    "sort_by",
    "sort_order",
    ...(admin ? ["is_active"] : []),
  ];
  const errors: string[] = [];
  addUnsupportedKeyError(value, allowed, errors);
  const page = parsePage(value, errors);
  const originLocationId = parseUuid(
    value.origin_location_id,
    "origin_location_id",
    errors,
  );
  const destinationLocationId = parseUuid(
    value.destination_location_id,
    "destination_location_id",
    errors,
  );
  if (
    originLocationId !== undefined &&
    originLocationId === destinationLocationId
  ) {
    errors.push("Origin and destination must be different locations.");
  }
  const isActive = admin ? parseActiveFilter(value.is_active, errors) : undefined;
  const sortBy = value.sort_by ?? "created_at";
  if (
    sortBy !== "created_at" &&
    sortBy !== "distance_km" &&
    sortBy !== "duration_minutes"
  ) {
    errors.push("sort_by is not supported for routes.");
  }
  if (errors.length || !page) {
    return { success: false, errors };
  }
  return {
    success: true,
    value: {
      ...page,
      originLocationId,
      destinationLocationId,
      isActive,
      sortBy:
        sortBy === "distance_km" || sortBy === "duration_minutes"
          ? sortBy
          : "created_at",
    },
  };
}

export function parseTollRouteListQuery(
  value: unknown,
): ParseResult<TollRouteListQuery> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Query parameters are invalid."] };
  }
  const allowed = [
    "page",
    "limit",
    "origin_location_id",
    "destination_location_id",
    "verification_status",
    "is_active",
    "sort_by",
    "sort_order",
  ];
  const errors: string[] = [];
  addUnsupportedKeyError(value, allowed, errors);
  const page = parsePage(value, errors);
  const originLocationId = parseUuid(
    value.origin_location_id,
    "origin_location_id",
    errors,
  );
  const destinationLocationId = parseUuid(
    value.destination_location_id,
    "destination_location_id",
    errors,
  );
  if (
    originLocationId !== undefined &&
    originLocationId === destinationLocationId
  ) {
    errors.push("Origin and destination must be different locations.");
  }
  const isActive = parseActiveFilter(value.is_active, errors);
  const verificationStatus =
    value.verification_status === undefined
      ? undefined
      : verificationStatuses.find(
          (status) => status === value.verification_status,
        );
  if (value.verification_status !== undefined && !verificationStatus) {
    errors.push("verification_status is not supported.");
  }
  const sortBy = value.sort_by ?? "name";
  if (sortBy !== "name" && sortBy !== "created_at") {
    errors.push("sort_by is not supported for toll routes.");
  }
  if (errors.length || !page) {
    return { success: false, errors };
  }
  return {
    success: true,
    value: {
      ...page,
      originLocationId,
      destinationLocationId,
      verificationStatus,
      isActive,
      sortBy: sortBy === "created_at" ? "created_at" : "name",
    },
  };
}

export function parseUuidParam(
  value: unknown,
  field: string,
): ParseResult<string> {
  const errors: string[] = [];
  const id = parseUuid(value, field, errors);
  return id === undefined
    ? { success: false, errors }
    : { success: true, value: id };
}

export function parseLocationBody(value: unknown): ParseResult<LocationInput>;
export function parseLocationBody(
  value: unknown,
  partial: true,
): ParseResult<LocationPatchInput>;
export function parseLocationBody(
  value: unknown,
  partial = false,
): ParseResult<LocationInput | LocationPatchInput> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Request body must be an object."] };
  }
  const errors: string[] = [];
  const allowed = [
    "name",
    "province",
    "regency",
    "district",
    "village",
    "address",
    "latitude",
    "longitude",
    "is_active",
  ];
  addUnsupportedKeyError(value, allowed, errors);
  if (partial && Object.keys(value).length === 0) {
    errors.push("At least one field must be provided.");
  }
  if (
    partial &&
    (("latitude" in value) !== ("longitude" in value))
  ) {
    errors.push("latitude and longitude must be updated together.");
  }

  const output: LocationPatchInput = {};
  const name = partial && !("name" in value)
    ? undefined
    : parseOptionalText(value.name, "name", 180, errors);
  const province =
    partial && !("province" in value)
      ? undefined
      : parseOptionalText(value.province, "province", 120, errors);
  const regency =
    partial && !("regency" in value)
      ? undefined
      : parseOptionalText(value.regency, "regency", 120, errors);
  if (!partial || "name" in value) {
    if (name !== undefined) output.name = name;
  }
  if (!partial || "province" in value) {
    if (province !== undefined) output.province = province;
  }
  if (!partial || "regency" in value) {
    if (regency !== undefined) output.regency = regency;
  }

  for (const [field, maximum] of [
    ["district", 120],
    ["village", 120],
    ["address", 4000],
  ] as const) {
    if (field in value) {
      const parsed = parseNullableText(value[field], field, maximum, errors);
      if (parsed !== undefined) {
        if (field === "district") output.district = parsed;
        if (field === "village") output.village = parsed;
        if (field === "address") output.address = parsed;
      }
    } else if (!partial) {
      if (field === "district") output.district = null;
      if (field === "village") output.village = null;
      if (field === "address") output.address = null;
    }
  }

  if (!partial || "latitude" in value) {
    const latitude = parseCoordinate(
      value.latitude === undefined && !partial ? null : value.latitude,
      "latitude",
      -90,
      90,
      errors,
    );
    if (latitude !== undefined) output.latitude = latitude;
  }
  if (!partial || "longitude" in value) {
    const longitude = parseCoordinate(
      value.longitude === undefined && !partial ? null : value.longitude,
      "longitude",
      -180,
      180,
      errors,
    );
    if (longitude !== undefined) output.longitude = longitude;
  }
  if ("is_active" in value) {
    const isActive = parseBoolean(value.is_active, "is_active", errors);
    if (isActive !== undefined) output.isActive = isActive;
  } else if (!partial) {
    output.isActive = true;
  }

  if (
    (output.latitude === null && output.longitude !== null) ||
    (output.longitude === null && output.latitude !== null)
  ) {
    errors.push("latitude and longitude must both be provided or both be null.");
  }
  return errors.length
    ? { success: false, errors }
    : { success: true, value: output };
}

export function parseManualRouteBody(
  value: unknown,
): ParseResult<ManualRouteInput>;
export function parseManualRouteBody(
  value: unknown,
  partial: true,
): ParseResult<ManualRoutePatchInput>;
export function parseManualRouteBody(
  value: unknown,
  partial = false,
): ParseResult<ManualRouteInput | ManualRoutePatchInput> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Request body must be an object."] };
  }
  const errors: string[] = [];
  addUnsupportedKeyError(
    value,
    [
      "origin_location_id",
      "destination_location_id",
      "distance_km",
      "estimated_duration_minutes",
      "notes",
      "is_active",
    ],
    errors,
  );
  if (partial && Object.keys(value).length === 0) {
    errors.push("At least one field must be provided.");
  }
  const output: ManualRoutePatchInput = {};
  for (const [field, property] of [
    ["origin_location_id", "originLocationId"],
    ["destination_location_id", "destinationLocationId"],
  ] as const) {
    if (!partial || field in value) {
      const id = parseUuid(value[field], field, errors);
      if (id !== undefined) output[property] = id;
    }
  }
  if (!partial || "distance_km" in value) {
    const distance = parseDecimal(value.distance_km, "distance_km", 9, 3, errors, true);
    if (distance !== undefined) output.distanceKm = distance;
  }
  if ("estimated_duration_minutes" in value) {
    const duration =
      value.estimated_duration_minutes === null
        ? null
        : parseInteger(
            value.estimated_duration_minutes,
            "estimated_duration_minutes",
            errors,
            1,
            2_147_483_647,
          );
    if (duration !== undefined) output.estimatedDurationMinutes = duration;
  } else if (!partial) {
    output.estimatedDurationMinutes = null;
  }
  if ("notes" in value) {
    const notes = parseNullableText(value.notes, "notes", 5000, errors);
    if (notes !== undefined) output.notes = notes;
  } else if (!partial) {
    output.notes = null;
  }
  if ("is_active" in value) {
    const isActive = parseBoolean(value.is_active, "is_active", errors);
    if (isActive !== undefined) output.isActive = isActive;
  } else if (!partial) {
    output.isActive = true;
  }
  const origin = output.originLocationId;
  const destination = output.destinationLocationId;
  if (origin && destination && origin === destination) {
    errors.push("Origin and destination must be different locations.");
  }
  return errors.length
    ? { success: false, errors }
    : { success: true, value: output };
}

export function parseTollRouteBody(
  value: unknown,
): ParseResult<TollRouteInput>;
export function parseTollRouteBody(
  value: unknown,
  partial: true,
): ParseResult<TollRoutePatchInput>;
export function parseTollRouteBody(
  value: unknown,
  partial = false,
): ParseResult<TollRouteInput | TollRoutePatchInput> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Request body must be an object."] };
  }
  const errors: string[] = [];
  addUnsupportedKeyError(
    value,
    [
      "origin_location_id",
      "destination_location_id",
      "name",
      "data_source",
      "verification_status",
      "notes",
      "is_active",
    ],
    errors,
  );
  if (partial && Object.keys(value).length === 0) {
    errors.push("At least one field must be provided.");
  }
  const output: TollRoutePatchInput = {};
  for (const [field, property] of [
    ["origin_location_id", "originLocationId"],
    ["destination_location_id", "destinationLocationId"],
  ] as const) {
    if (!partial || field in value) {
      const id = parseUuid(value[field], field, errors);
      if (id !== undefined) output[property] = id;
    }
  }
  if (!partial || "name" in value) {
    const name = parseOptionalText(value.name, "name", 180, errors);
    if (name !== undefined) output.name = name;
  }
  if (!partial || "data_source" in value) {
    const dataSource = parseOptionalText(
      value.data_source,
      "data_source",
      180,
      errors,
    );
    if (dataSource !== undefined) output.dataSource = dataSource;
  }
  if (!partial || "verification_status" in value) {
    const status = verificationStatuses.find(
      (item) => item === value.verification_status,
    );
    if (!status) {
      errors.push("verification_status is not supported.");
    } else {
      output.verificationStatus = status;
    }
  }
  if ("notes" in value) {
    const notes = parseNullableText(value.notes, "notes", 5000, errors);
    if (notes !== undefined) output.notes = notes;
  } else if (!partial) {
    output.notes = null;
  }
  if ("is_active" in value) {
    const isActive = parseBoolean(value.is_active, "is_active", errors);
    if (isActive !== undefined) output.isActive = isActive;
  } else if (!partial) {
    output.isActive = true;
  }
  if (
    output.originLocationId &&
    output.destinationLocationId &&
    output.originLocationId === output.destinationLocationId
  ) {
    errors.push("Origin and destination must be different locations.");
  }
  return errors.length
    ? { success: false, errors }
    : { success: true, value: output };
}

export function parseTollSegmentBody(
  value: unknown,
): ParseResult<TollSegmentInput>;
export function parseTollSegmentBody(
  value: unknown,
  partial: true,
): ParseResult<TollSegmentPatchInput>;
export function parseTollSegmentBody(
  value: unknown,
  partial = false,
): ParseResult<TollSegmentInput | TollSegmentPatchInput> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Request body must be an object."] };
  }
  const errors: string[] = [];
  addUnsupportedKeyError(value, ["sequence", "entry_gate", "exit_gate", "notes"], errors);
  if (partial && Object.keys(value).length === 0) {
    errors.push("At least one field must be provided.");
  }
  const output: TollSegmentPatchInput = {};
  if (!partial || "sequence" in value) {
    const sequence = parseInteger(value.sequence, "sequence", errors, 1, 2_147_483_647);
    if (sequence !== undefined) output.sequence = sequence;
  }
  if (!partial || "entry_gate" in value) {
    const entryGate = parseOptionalText(value.entry_gate, "entry_gate", 180, errors);
    if (entryGate !== undefined) output.entryGate = entryGate;
  }
  if (!partial || "exit_gate" in value) {
    const exitGate = parseOptionalText(value.exit_gate, "exit_gate", 180, errors);
    if (exitGate !== undefined) output.exitGate = exitGate;
  }
  if ("notes" in value) {
    const notes = parseNullableText(value.notes, "notes", 5000, errors);
    if (notes !== undefined) output.notes = notes;
  } else if (!partial) {
    output.notes = null;
  }
  return errors.length
    ? { success: false, errors }
    : { success: true, value: output };
}

export function parseTollRateBody(value: unknown): ParseResult<TollRateInput>;
export function parseTollRateBody(
  value: unknown,
  partial: true,
): ParseResult<TollRatePatchInput>;
export function parseTollRateBody(
  value: unknown,
  partial = false,
): ParseResult<TollRateInput | TollRatePatchInput> {
  if (!isRecord(value)) {
    return { success: false, errors: ["Request body must be an object."] };
  }
  const errors: string[] = [];
  addUnsupportedKeyError(
    value,
    [
      "vehicle_class",
      "price",
      "effective_from",
      "effective_to",
      "data_source",
      "verified_at",
    ],
    errors,
  );
  if (partial && Object.keys(value).length === 0) {
    errors.push("At least one field must be provided.");
  }
  const output: TollRatePatchInput = {};
  if (!partial || "vehicle_class" in value) {
    const vehicleClass = tollVehicleClasses.find(
      (item) => item === value.vehicle_class,
    );
    if (!vehicleClass) {
      errors.push("vehicle_class is not supported.");
    } else {
      output.vehicleClass = vehicleClass;
    }
  }
  if (!partial || "price" in value) {
    const price = parseDecimal(value.price, "price", 12, 2, errors);
    if (price !== undefined) {
      if (Number(price) < 0) errors.push("price must not be negative.");
      else output.price = price;
    }
  }
  if (!partial || "effective_from" in value) {
    const effectiveFrom = parseDate(value.effective_from, "effective_from", errors);
    if (effectiveFrom !== undefined) output.effectiveFrom = effectiveFrom;
  }
  if ("effective_to" in value) {
    const effectiveTo = parseNullableDate(value.effective_to, "effective_to", errors);
    if (effectiveTo !== undefined) output.effectiveTo = effectiveTo;
  } else if (!partial) {
    output.effectiveTo = null;
  }
  if (!partial || "data_source" in value) {
    const dataSource = parseOptionalText(value.data_source, "data_source", 180, errors);
    if (dataSource !== undefined) output.dataSource = dataSource;
  }
  if ("verified_at" in value) {
    const verifiedAt = parseIsoDateTime(value.verified_at, "verified_at", errors);
    if (verifiedAt !== undefined) output.verifiedAt = verifiedAt;
  } else if (!partial) {
    output.verifiedAt = null;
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
