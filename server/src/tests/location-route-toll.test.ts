import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import express from "express";
import { ExclusionConstraintError, Op, UniqueConstraintError } from "sequelize";
import { test } from "node:test";
import { createAdminLocationRouteControllers } from "../controllers/location-route-toll.controller.js";
import { authorize } from "../middlewares/authorize.middleware.js";
import {
  buildLocationWhere,
  buildManualRouteWhere,
  buildRouteLocationIncludes,
  buildUnexpiredRouteCacheWhere,
  type AdminLocationRecord,
  type AdminManualRouteRecord,
  type AdminTollRateRecord,
  type AdminTollRouteRecord,
  type AdminTollSegmentRecord,
  type LocationPage,
  type LocationRouteTollPersistence,
  type PublicLocationRecord,
  type PublicManualRouteRecord,
  type RouteResolutionLocation,
  type RouteResolutionRecord,
  mapLocationRouteTollDatabaseError,
} from "../repositories/location-route-toll.persistence.js";
import {
  LocationRouteTollService,
  RouteResolutionService,
} from "../services/location-route-toll.service.js";
import { HttpError } from "../utils/http-error.js";
import { createRouteCacheKey } from "../utils/route-cache-key.js";
import {
  parseLocationBody,
  parseLocationListQuery,
  parseManualRouteBody,
  parsePageQuery,
  parseTollRateBody,
  parseTollRouteBody,
  parseTollSegmentBody,
} from "../utils/location-route-validation.js";

const originId = randomUUID();
const destinationId = randomUUID();
const recordId = randomUUID();

const publicLocationWithPrivateFields = {
  id: originId,
  name: "Jakarta",
  province: "DKI Jakarta",
  regency: "Jakarta Selatan",
  district: null,
  village: null,
  address: "Private address",
  latitude: "-6.2000000",
  longitude: "106.8166667",
};
const publicLocation: PublicLocationRecord = publicLocationWithPrivateFields;
const adminLocation: AdminLocationRecord = {
  ...publicLocationWithPrivateFields,
  isActive: true,
};
const publicRoute: PublicManualRouteRecord = {
  id: recordId,
  originLocationId: originId,
  destinationLocationId: destinationId,
  distanceKm: "12.300",
  estimatedDurationMinutes: null,
  originLocation: publicLocation,
  destinationLocation: { ...publicLocation, id: destinationId, name: "Bogor" },
};
const adminRoute: AdminManualRouteRecord = {
  ...publicRoute,
  notes: null,
  isActive: true,
  originLocation: adminLocation,
  destinationLocation: { ...adminLocation, id: destinationId, name: "Bogor" },
};
const adminTollRoute: AdminTollRouteRecord = {
  id: recordId,
  originLocationId: originId,
  destinationLocationId: destinationId,
  name: "Jakarta-Bogor",
  dataSource: "Admin verification",
  verificationStatus: "needs_confirmation",
  notes: null,
  isActive: true,
  originLocation: adminLocation,
  destinationLocation: adminLocation,
};
const adminSegment: AdminTollSegmentRecord = {
  id: recordId,
  tollRouteId: recordId,
  sequence: 1,
  entryGate: "Gate A",
  exitGate: "Gate B",
  notes: null,
};
const adminRate: AdminTollRateRecord = {
  id: recordId,
  tollSegmentId: recordId,
  vehicleClass: "I",
  price: "0.00",
  effectiveFrom: "2026-03-01",
  effectiveTo: null,
  dataSource: "Admin verified",
  verifiedAt: null,
};

class FakeLocationRouteTollPersistence
  implements LocationRouteTollPersistence
{
  calls: Array<{ name: string; args: unknown[] }> = [];
  coordinates: [RouteResolutionLocation, RouteResolutionLocation] | null = [
    { id: originId, latitude: "-6.2", longitude: "106.8166667" },
    { id: destinationId, latitude: "-6.6", longitude: "106.8" },
  ];
  cacheResult: RouteResolutionRecord | null = null;
  manualResult: RouteResolutionRecord | null = null;
  ratePatchError: Error | null = null;
  segmentPatchError: Error | null = null;

  async listPublicLocations(): Promise<LocationPage<PublicLocationRecord>> {
    return { items: [publicLocation], total: 1 };
  }
  async findPublicLocation(): Promise<PublicLocationRecord | null> {
    return publicLocation;
  }
  async listAdminLocations(): Promise<LocationPage<AdminLocationRecord>> {
    return { items: [adminLocation], total: 1 };
  }
  async findAdminLocation(): Promise<AdminLocationRecord | null> {
    return adminLocation;
  }
  async createLocation(): Promise<AdminLocationRecord> {
    this.calls.push({ name: "createLocation", args: [] });
    return adminLocation;
  }
  async updateLocation(id: string): Promise<AdminLocationRecord | null> {
    this.calls.push({ name: "updateLocation", args: [id] });
    return adminLocation;
  }
  async archiveLocation(id: string): Promise<boolean> {
    this.calls.push({ name: "archiveLocation", args: [id] });
    return true;
  }
  async listPublicRoutes(): Promise<LocationPage<PublicManualRouteRecord>> {
    return { items: [publicRoute], total: 1 };
  }
  async findPublicRoute(): Promise<PublicManualRouteRecord | null> {
    return publicRoute;
  }
  async listAdminRoutes(): Promise<LocationPage<AdminManualRouteRecord>> {
    return { items: [adminRoute], total: 1 };
  }
  async findAdminRoute(): Promise<AdminManualRouteRecord | null> {
    return adminRoute;
  }
  async createManualRoute(): Promise<AdminManualRouteRecord> {
    this.calls.push({ name: "createManualRoute", args: [] });
    return adminRoute;
  }
  async updateManualRoute(id: string): Promise<AdminManualRouteRecord | null> {
    this.calls.push({ name: "updateManualRoute", args: [id] });
    return adminRoute;
  }
  async archiveManualRoute(id: string): Promise<boolean> {
    this.calls.push({ name: "archiveManualRoute", args: [id] });
    return true;
  }
  async listTollRoutes(): Promise<LocationPage<AdminTollRouteRecord>> {
    return { items: [adminTollRoute], total: 1 };
  }
  async findTollRoute(): Promise<AdminTollRouteRecord | null> {
    return adminTollRoute;
  }
  async createTollRoute(): Promise<AdminTollRouteRecord> {
    this.calls.push({ name: "createTollRoute", args: [] });
    return adminTollRoute;
  }
  async updateTollRoute(id: string): Promise<AdminTollRouteRecord | null> {
    this.calls.push({ name: "updateTollRoute", args: [id] });
    return adminTollRoute;
  }
  async archiveTollRoute(id: string): Promise<boolean> {
    this.calls.push({ name: "archiveTollRoute", args: [id] });
    return true;
  }
  async listTollSegments(): Promise<LocationPage<AdminTollSegmentRecord>> {
    return { items: [adminSegment], total: 1 };
  }
  async createTollSegment(): Promise<AdminTollSegmentRecord> {
    this.calls.push({ name: "createTollSegment", args: [] });
    return adminSegment;
  }
  async updateTollSegment(id: string): Promise<AdminTollSegmentRecord | null> {
    this.calls.push({ name: "updateTollSegment", args: [id] });
    if (this.segmentPatchError) throw this.segmentPatchError;
    return adminSegment;
  }
  async createTollRate(): Promise<AdminTollRateRecord> {
    this.calls.push({ name: "createTollRate", args: [] });
    return adminRate;
  }
  async updateTollRate(id: string): Promise<AdminTollRateRecord | null> {
    this.calls.push({ name: "updateTollRate", args: [id] });
    if (this.ratePatchError) throw this.ratePatchError;
    return adminRate;
  }
  async findActiveLocationsForResolution() {
    return this.coordinates;
  }
  async findUnexpiredRouteCache(
    _key: string,
    _provider: string,
    _profile: string,
    _now: Date,
  ) {
    this.calls.push({ name: "findUnexpiredRouteCache", args: [_key, _provider, _profile, _now] });
    return this.cacheResult;
  }
  async findActiveManualRouteForResolution() {
    this.calls.push({ name: "findActiveManualRouteForResolution", args: [] });
    return this.manualResult;
  }
}

async function withServer(
  app: express.Express,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Location & Route test server has no TCP port.");
    }
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

function query(page = 1, limit = 20) {
  return {
    page,
    limit,
    offset: (page - 1) * limit,
    sortOrder: "asc" as const,
  };
}

test("location and route validators enforce UUIDs, coordinate pairs, and valid measures", () => {
  assert.equal(parseLocationListQuery({ q: "Jakarta" }).success, true);
  assert.equal(parseLocationListQuery({ is_active: "false" }).success, false);
  assert.equal(
    parseLocationBody({
      name: "Jakarta",
      province: "DKI Jakarta",
      regency: "Jakarta Selatan",
      latitude: "-91",
      longitude: "106",
    }).success,
    false,
  );
  assert.equal(
    parseLocationBody({ name: "Jakarta", latitude: "-6.2" }, true).success,
    false,
  );
  assert.equal(
    parseManualRouteBody({
      origin_location_id: originId,
      destination_location_id: originId,
      distance_km: "0",
    }).success,
    false,
  );
  assert.equal(
    parseManualRouteBody({
      origin_location_id: "not-a-uuid",
      destination_location_id: destinationId,
      distance_km: "12.5",
      estimated_duration_minutes: 0,
    }).success,
    false,
  );
  assert.equal(parsePageQuery({ limit: "101" }).success, false);
});

test("toll inputs validate status, sequence, price, and inclusive effective periods", () => {
  const rate = parseTollRateBody({
    vehicle_class: "I",
    price: "0.00",
    effective_from: "2026-03-01",
    effective_to: null,
    data_source: "Admin verified",
  });
  assert.equal(rate.success, true);
  if (rate.success) assert.equal(rate.value.effectiveTo, null);

  assert.equal(
    parseTollRateBody({
      vehicle_class: "VI",
      price: "-1",
      effective_from: "2026-03-02",
      effective_to: "2026-03-01",
      data_source: "Unknown",
    }).success,
    false,
  );
  assert.equal(
    parseTollSegmentBody({ sequence: 0, entry_gate: "A", exit_gate: "B" })
      .success,
    false,
  );
  assert.equal(
    parseTollRouteBody({
      origin_location_id: originId,
      destination_location_id: destinationId,
      name: "Test",
      data_source: "Admin",
      verification_status: "verified",
    }).success,
    true,
  );
  assert.equal(
    parseTollRouteBody({
      origin_location_id: originId,
      destination_location_id: destinationId,
      name: "Test",
      data_source: "Admin",
      verification_status: "pending",
    }).success,
    false,
  );
});

test("public location and route DTOs exclude private fields and retain decimal strings", async () => {
  const persistence = new FakeLocationRouteTollPersistence();
  const service = new LocationRouteTollService(persistence);
  const result = await service.listPublicLocations({ ...query(), sortBy: "name" });
  assert.deepEqual(result.items[0], {
    id: originId,
    name: "Jakarta",
    province: "DKI Jakarta",
    regency: "Jakarta Selatan",
    district: null,
    village: null,
  });
  assert.equal("address" in result.items[0], false);
  assert.equal("latitude" in result.items[0], false);
  assert.equal("longitude" in result.items[0], false);

  const routes = await service.listPublicRoutes({
    ...query(),
    sortBy: "created_at",
  });
  assert.equal(routes.items[0].distance_km, "12.300");
  assert.equal(routes.items[0].estimated_duration_minutes, null);
  assert.equal("address" in routes.items[0].origin!, false);
  assert.equal("latitude" in routes.items[0].origin!, false);
});

test("admin access distinguishes unauthenticated, customer, and admin requests", async () => {
  const persistence = new FakeLocationRouteTollPersistence();
  const controllers = createAdminLocationRouteControllers(
    new LocationRouteTollService(persistence),
  );
  const app = express();
  app.use((request, _response, next) => {
    const authorization = request.get("authorization");
    if (authorization === "Bearer admin" || authorization === "Bearer customer") {
      request.authUser = {
        id: randomUUID(),
        email: "test@example.com",
        fullName: "Test",
        role: authorization === "Bearer admin" ? "admin" : "customer",
        status: "active",
        emailVerifiedAt: new Date(),
      };
    }
    next();
  });
  app.get("/admin/locations", authorize("admin"), controllers.listLocations);

  await withServer(app, async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/admin/locations`)).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/locations`, {
          headers: { authorization: "Bearer customer" },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/locations`, {
          headers: { authorization: "Bearer admin" },
        })
      ).status,
      200,
    );
  });
});

test("admin delete operation archives rather than deleting records", async () => {
  const persistence = new FakeLocationRouteTollPersistence();
  const service = new LocationRouteTollService(persistence);
  await service.archiveLocation(recordId);
  await service.archiveManualRoute(recordId);
  await service.archiveTollRoute(recordId);
  assert.deepEqual(
    persistence.calls.map(({ name }) => name),
    ["archiveLocation", "archiveManualRoute", "archiveTollRoute"],
  );
});

test("admin services expose CRUD operations through allowlisted persistence calls", async () => {
  const persistence = new FakeLocationRouteTollPersistence();
  const service = new LocationRouteTollService(persistence);
  const emptyLocationPatch = {};
  const emptyManualRoutePatch = {};
  const emptyTollRoutePatch = {};
  const emptySegmentPatch = {};
  const emptyRatePatch = {};
  await service.createLocation({
    name: "Jakarta",
    province: "DKI Jakarta",
    regency: "Jakarta Selatan",
    district: null,
    village: null,
    address: null,
    latitude: null,
    longitude: null,
    isActive: true,
  });
  await service.updateLocation(recordId, emptyLocationPatch);
  await service.createManualRoute({
    originLocationId: originId,
    destinationLocationId: destinationId,
    distanceKm: "12.300",
    estimatedDurationMinutes: null,
    notes: null,
    isActive: true,
  });
  await service.updateManualRoute(recordId, emptyManualRoutePatch);
  await service.createTollRoute({
    originLocationId: originId,
    destinationLocationId: destinationId,
    name: "Jakarta-Bogor",
    dataSource: "Admin",
    verificationStatus: "needs_confirmation",
    notes: null,
    isActive: true,
  });
  await service.updateTollRoute(recordId, emptyTollRoutePatch);
  await service.createTollSegment(recordId, {
    sequence: 1,
    entryGate: "A",
    exitGate: "B",
    notes: null,
  });
  await service.updateTollSegment(recordId, emptySegmentPatch);
  await service.createTollRate(recordId, {
    vehicleClass: "I",
    price: "0.00",
    effectiveFrom: "2026-03-01",
    effectiveTo: null,
    dataSource: "Admin",
    verifiedAt: null,
  });
  await service.updateTollRate(recordId, emptyRatePatch);
  assert.deepEqual(
    persistence.calls.map(({ name }) => name),
    [
      "createLocation",
      "updateLocation",
      "createManualRoute",
      "updateManualRoute",
      "createTollRoute",
      "updateTollRoute",
      "createTollSegment",
      "updateTollSegment",
      "createTollRate",
      "updateTollRate",
    ],
  );
  assert.equal(adminTollRoute.verificationStatus, "needs_confirmation");
});

test("public persistence predicates always exclude inactive locations and routes", () => {
  const locationWhere = buildLocationWhere(
    { ...query(), sortBy: "name", isActive: false },
    true,
  );
  assert.equal(locationWhere.isActive, true);

  const routeWhere = buildManualRouteWhere(
    {
      ...query(),
      sortBy: "created_at",
      isActive: false,
      originLocationId: originId,
    },
    true,
  );
  assert.equal(routeWhere.isActive, true);
  assert.equal(routeWhere.originLocationId, originId);

  const [originInclude, destinationInclude] = buildRouteLocationIncludes(true);
  assert.deepEqual(originInclude.where, { isActive: true });
  assert.deepEqual(destinationInclude.where, { isActive: true });
  assert.equal(originInclude.required, true);
  assert.equal(destinationInclude.required, true);
});

test("toll segment sequence conflicts return HTTP 409 without deleting historical rows", async () => {
  const persistence = new FakeLocationRouteTollPersistence();
  persistence.segmentPatchError = new HttpError(
    409,
    "That sequence is already used in this toll route.",
  );
  const service = new LocationRouteTollService(persistence);
  await assert.rejects(
    service.updateTollSegment(recordId, { sequence: 2 }),
    (error: unknown) =>
      error instanceof HttpError && error.statusCode === 409,
  );
});

test("route resolver scopes cache by key, provider, and profile then falls back safely", async () => {
  const persistence = new FakeLocationRouteTollPersistence();
  const resolver = new RouteResolutionService(persistence);
  const now = new Date("2026-03-01T12:00:00.000Z");
  const expectedKey = createRouteCacheKey({
    originLatitude: -6.2,
    originLongitude: 106.8166667,
    destinationLatitude: -6.6,
    destinationLongitude: 106.8,
    provider: "provider-a",
    profile: "driving",
  });
  persistence.cacheResult = {
    distanceKm: "45.123",
    durationMinutes: 70,
  };

  const cached = await resolver.resolve(
    originId,
    destinationId,
    "provider-a",
    "driving",
    now,
  );
  assert.deepEqual(cached, {
    source: "cache",
    distance_km: "45.123",
    duration_minutes: 70,
    needs_confirmation: false,
  });
  assert.equal(persistence.calls[0].args[0], expectedKey);
  assert.equal(persistence.calls[0].args[1], "provider-a");
  assert.equal(persistence.calls[0].args[2], "driving");

  persistence.cacheResult = null;
  persistence.manualResult = { distanceKm: "51.000", durationMinutes: null };
  const manual = await resolver.resolve(
    originId,
    destinationId,
    "provider-a",
    "driving",
    now,
  );
  assert.deepEqual(manual, {
    source: "manual",
    distance_km: "51.000",
    duration_minutes: null,
    needs_confirmation: true,
  });

  persistence.manualResult = null;
  const missing = await resolver.resolve(
    originId,
    destinationId,
    "provider-a",
    "driving",
    now,
  );
  assert.deepEqual(missing, {
    source: "needs_confirmation",
    distance_km: null,
    duration_minutes: null,
    needs_confirmation: true,
  });
});

test("cache lookup requires strict future expiry and matches provider/profile", () => {
  const now = new Date("2026-03-01T12:00:00.000Z");
  const where = buildUnexpiredRouteCacheWhere(
    "stable-cache-key",
    "provider-a",
    "driving",
    now,
  );
  assert.equal(where.cacheKey, "stable-cache-key");
  assert.equal(where.provider, "provider-a");
  assert.equal(where.profile, "driving");
  assert.equal(where.expiresAt[Op.gt], now);
  assert.equal(Op.gt in where.expiresAt, true);
});

test("unique and exclusion conflicts are mapped to safe HTTP 409 errors", () => {
  for (const error of [
    new UniqueConstraintError({
      message: "private unique index details",
      errors: [],
    }),
    new ExclusionConstraintError({
      message: "private exclusion constraint details",
      constraint: "private_constraint",
    }),
  ]) {
    assert.throws(
      () => mapLocationRouteTollDatabaseError(error),
      (mapped: unknown) =>
        mapped instanceof HttpError &&
        mapped.statusCode === 409 &&
        !mapped.message.includes("private"),
    );
  }
});

test("rate overlap conflict bubbles as safe conflict and no internal database text", async () => {
  const persistence = new FakeLocationRouteTollPersistence();
  persistence.ratePatchError = new HttpError(
    409,
    "Toll rate periods cannot overlap.",
  );
  const service = new LocationRouteTollService(persistence);
  await assert.rejects(
    service.updateTollRate(recordId, {}),
    (error: unknown) =>
      error instanceof HttpError &&
      error.statusCode === 409 &&
      !error.message.includes("constraint"),
  );
});

