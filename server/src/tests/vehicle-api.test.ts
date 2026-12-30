import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import express from "express";
import { ExclusionConstraintError, Op } from "sequelize";
import { test } from "node:test";
import { createAdminVehicleControllers, createPublicVehicleControllers } from "../controllers/vehicle.controller.js";
import { authorize } from "../middlewares/authorize.middleware.js";
import {
  buildApplicableVehicleRatesWhere,
  mapVehicleDatabaseError,
  type PublicVehicleRecord,
  type VehicleCategoryRecord,
  type VehiclePage,
  type VehiclePersistence,
  type VehicleRateRecord,
  type VehicleRecord,
  type VehicleTypeRecord,
} from "../repositories/vehicle.persistence.js";
import { VehicleService } from "../services/vehicle.service.js";
import { HttpError } from "../utils/http-error.js";
import {
  parseCategoryListQuery,
  parseVehicleBody,
  parseVehicleCategoryBody,
  parseVehicleRateBody,
  parseVehicleTypeBody,
} from "../utils/vehicle-validation.js";

const categoryId = randomUUID();
const typeId = randomUUID();
const vehicleId = randomUUID();
const rateId = randomUUID();

const category: VehicleCategoryRecord = {
  id: categoryId,
  name: "Minibus",
  slug: "minibus",
  description: null,
  isActive: true,
};

const rate: VehicleRateRecord = {
  id: rateId,
  vehicleTypeId: typeId,
  rentalMode: "with_driver",
  dailyRate: "1250000.00",
  driverDailyRate: "0.00",
  crewDailyRate: "0.00",
  effectiveFrom: "2026-03-01",
  effectiveTo: null,
  isActive: true,
};

const vehicleType: VehicleTypeRecord = {
  id: typeId,
  categoryId,
  name: "Minibus 14 Seat",
  slug: "minibus-14-seat",
  seatCapacity: 14,
  description: "Minibus",
  isActive: true,
  category: { id: categoryId, name: "Minibus", slug: "minibus" },
  rates: [rate],
  supportedModes: ["with_driver"],
};

const publicVehicle: PublicVehicleRecord = {
  id: vehicleId,
  vehicleTypeId: typeId,
  fuelType: "Solar",
  supportsWithDriver: true,
  supportsSelfDrive: false,
  vehicleType,
};

const adminVehicle: VehicleRecord = {
  id: vehicleId,
  vehicleTypeId: typeId,
  plateNumber: "B 1234 XYZ",
  vehicleName: "Unit 01",
  fuelType: "Solar",
  kmPerLiter: "8.500",
  supportsWithDriver: true,
  supportsSelfDrive: false,
  status: "available",
  isActive: true,
};

class FakeVehiclePersistence implements VehiclePersistence {
  calls: Array<{ name: string; args: unknown[] }> = [];
  lastCategoryQuery: unknown;
  rejectRateCreation = false;

  async listPublicCategories(
    query: Parameters<VehiclePersistence["listPublicCategories"]>[0],
  ): Promise<VehiclePage<VehicleCategoryRecord>> {
    this.lastCategoryQuery = query;
    return { items: [category], total: 1 };
  }

  async listPublicVehicleTypes(): Promise<VehiclePage<VehicleTypeRecord>> {
    return { items: [vehicleType], total: 1 };
  }

  async listPublicVehicles(): Promise<VehiclePage<PublicVehicleRecord>> {
    return { items: [publicVehicle], total: 1 };
  }

  async createCategory(): Promise<VehicleCategoryRecord> {
    this.calls.push({ name: "createCategory", args: [] });
    return category;
  }

  async updateCategory(
    id: string,
    input: Parameters<VehiclePersistence["updateCategory"]>[1],
  ): Promise<VehicleCategoryRecord> {
    this.calls.push({ name: "updateCategory", args: [id, input] });
    return category;
  }

  async archiveCategory(id: string): Promise<boolean> {
    this.calls.push({ name: "archiveCategory", args: [id] });
    return true;
  }

  async createVehicleType(): Promise<VehicleTypeRecord> {
    this.calls.push({ name: "createVehicleType", args: [] });
    return vehicleType;
  }

  async updateVehicleType(
    id: string,
    input: Parameters<VehiclePersistence["updateVehicleType"]>[1],
  ): Promise<VehicleTypeRecord> {
    this.calls.push({ name: "updateVehicleType", args: [id, input] });
    return vehicleType;
  }

  async archiveVehicleType(id: string): Promise<boolean> {
    this.calls.push({ name: "archiveVehicleType", args: [id] });
    return true;
  }

  async createVehicle(): Promise<VehicleRecord> {
    this.calls.push({ name: "createVehicle", args: [] });
    return adminVehicle;
  }

  async updateVehicle(
    id: string,
    input: Parameters<VehiclePersistence["updateVehicle"]>[1],
  ): Promise<VehicleRecord> {
    this.calls.push({ name: "updateVehicle", args: [id, input] });
    return adminVehicle;
  }

  async archiveVehicle(id: string): Promise<boolean> {
    this.calls.push({ name: "archiveVehicle", args: [id] });
    return true;
  }

  async createVehicleRate(
    parentTypeId: string,
    input: Parameters<VehiclePersistence["createVehicleRate"]>[1],
  ): Promise<VehicleRateRecord> {
    this.calls.push({ name: "createVehicleRate", args: [parentTypeId, input] });
    if (this.rejectRateCreation) {
      throw new HttpError(
        409,
        "An active rate already exists for an overlapping effective period.",
      );
    }
    return rate;
  }

  async updateVehicleRate(
    id: string,
    input: Parameters<VehiclePersistence["updateVehicleRate"]>[1],
  ): Promise<VehicleRateRecord> {
    this.calls.push({ name: "updateVehicleRate", args: [id, input] });
    return rate;
  }

  async archiveVehicleRate(id: string): Promise<boolean> {
    this.calls.push({ name: "archiveVehicleRate", args: [id] });
    return true;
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
      throw new Error("Vehicle API test server has no TCP port.");
    }
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

test("vehicle validators reject unsafe pagination, mass assignment, and invalid fleet values", () => {
  assert.equal(
    parseCategoryListQuery({
      page: String(Number.MAX_SAFE_INTEGER),
      limit: "100",
    }).success,
    false,
  );
  assert.equal(
    parseVehicleCategoryBody({
      name: "Minibus",
      slug: "minibus",
      role: "admin",
    }).success,
    false,
  );
  assert.equal(
    parseVehicleTypeBody({
      category_id: categoryId,
      name: "Invalid",
      slug: "invalid",
      seat_capacity: "0",
    }).success,
    false,
  );
  assert.equal(
    parseVehicleBody({
      vehicle_type_id: typeId,
      fuel_type: "Solar",
      km_per_liter: "8.5",
      supports_with_driver: false,
      supports_self_drive: false,
    }).success,
    false,
  );
  assert.equal(
    parseVehicleBody({
      vehicle_type_id: typeId,
      fuel_type: "Solar",
      km_per_liter: "-1",
      supports_with_driver: true,
      supports_self_drive: false,
    }).success,
    false,
  );
});

test("vehicle rate validation keeps decimal precision and validates inclusive date periods", () => {
  const parsed = parseVehicleRateBody({
    rental_mode: "with_driver",
    daily_rate: "1250000.00",
    effective_from: "2026-03-01",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.deepEqual(parsed.value, {
      rentalMode: "with_driver",
      dailyRate: "1250000.00",
      driverDailyRate: "0.00",
      crewDailyRate: "0.00",
      effectiveFrom: "2026-03-01",
      effectiveTo: null,
      isActive: true,
    });
  }
  assert.equal(
    parseVehicleRateBody({
      rental_mode: "with_driver",
      daily_rate: "-1",
      effective_from: "2026-03-02",
      effective_to: "2026-03-01",
    }).success,
    false,
  );
});

test("applicable public rates include both date endpoints and unbounded end dates", () => {
  const where = buildApplicableVehicleRatesWhere([typeId], "2026-03-10");
  assert.deepEqual(where.vehicleTypeId[Op.in], [typeId]);
  assert.equal(where.isActive, true);
  assert.equal(where.effectiveFrom[Op.lte], "2026-03-10");
  assert.deepEqual(where[Op.or], [
    { effectiveTo: null },
    { effectiveTo: { [Op.gte]: "2026-03-10" } },
  ]);
});

test("public vehicle endpoint returns allowlisted DTOs and pagination", async () => {
  const persistence = new FakeVehiclePersistence();
  const controllers = createPublicVehicleControllers(
    new VehicleService(persistence),
  );
  const app = express();
  app.get("/api/vehicles/categories", controllers.listCategories);
  app.get("/api/vehicles/types", controllers.listVehicleTypes);
  app.get("/api/vehicles", controllers.listVehicles);

  await withServer(app, async (baseUrl) => {
    const categoryResponse = await fetch(
      `${baseUrl}/api/vehicles/categories?page=2&limit=5&q=bus`,
    );
    assert.equal(categoryResponse.status, 200);
    const categoryBody = await categoryResponse.json();
    assert.deepEqual(categoryBody.data.pagination, {
      page: 2,
      limit: 5,
      total: 1,
      total_pages: 1,
    });
    assert.deepEqual(persistence.lastCategoryQuery, {
      page: 2,
      limit: 5,
      offset: 5,
      sortOrder: "asc",
      search: "bus",
      sortBy: "name",
    });

    const typeResponse = await fetch(`${baseUrl}/api/vehicles/types`);
    assert.equal(typeResponse.status, 200);
    const typeBody = await typeResponse.json();
    const publicType = typeBody.data.items[0];
    assert.equal(publicType.is_active, undefined);
    assert.deepEqual(publicType.rental_modes, ["with_driver"]);
    assert.equal(publicType.rates[0].is_active, undefined);

    const vehicleResponse = await fetch(`${baseUrl}/api/vehicles`);
    assert.equal(vehicleResponse.status, 200);
    const body = await vehicleResponse.json();
    const item = body.data.items[0];
    assert.deepEqual(Object.keys(item).sort(), [
      "fuel_type",
      "id",
      "rental_modes",
      "vehicle_type",
      "vehicle_type_id",
    ]);
    assert.equal("plate_number" in item, false);
    assert.equal("km_per_liter" in item, false);
    assert.equal("is_active" in item.vehicle_type.rates[0], false);
    assert.equal(item.vehicle_type.rates[0].effective_to, null);
    assert.deepEqual(item.rental_modes, ["with_driver"]);
  });
});

test("admin category CRUD requires the admin role and rejects invalid input", async () => {
  const persistence = new FakeVehiclePersistence();
  const controllers = createAdminVehicleControllers(
    new VehicleService(persistence),
  );
  const app = express();
  app.use(express.json());
  app.use("/admin", (request, _response, next) => {
    if (request.get("authorization") === "Bearer admin") {
      request.authUser = {
        id: randomUUID(),
        email: "admin@example.com",
        fullName: "Admin",
        role: "admin",
        status: "active",
        emailVerifiedAt: new Date(),
      };
    } else if (request.get("authorization") === "Bearer customer") {
      request.authUser = {
        id: randomUUID(),
        email: "customer@example.com",
        fullName: "Customer",
        role: "customer",
        status: "active",
        emailVerifiedAt: new Date(),
      };
    }
    next();
  });
  app.post(
    "/admin/categories",
    authorize("admin"),
    controllers.createCategory,
  );
  app.patch(
    "/admin/categories/:id",
    authorize("admin"),
    controllers.updateCategory,
  );
  app.delete(
    "/admin/categories/:id",
    authorize("admin"),
    controllers.archiveCategory,
  );
  app.post(
    "/admin/types",
    authorize("admin"),
    controllers.createVehicleType,
  );
  app.patch(
    "/admin/types/:id",
    authorize("admin"),
    controllers.updateVehicleType,
  );
  app.delete(
    "/admin/types/:id",
    authorize("admin"),
    controllers.archiveVehicleType,
  );
  app.post("/admin/vehicles", authorize("admin"), controllers.createVehicle);
  app.patch(
    "/admin/vehicles/:id",
    authorize("admin"),
    controllers.updateVehicle,
  );
  app.delete(
    "/admin/vehicles/:id",
    authorize("admin"),
    controllers.archiveVehicle,
  );
  app.post(
    "/admin/vehicle-types/:typeId/rates",
    authorize("admin"),
    controllers.createVehicleRate,
  );
  app.patch(
    "/admin/vehicle-rates/:rateId",
    authorize("admin"),
    controllers.updateVehicleRate,
  );
  app.delete(
    "/admin/vehicle-rates/:rateId",
    authorize("admin"),
    controllers.archiveVehicleRate,
  );

  await withServer(app, async (baseUrl) => {
    const payload = {
      name: "Minibus",
      slug: "minibus",
      description: null,
    };
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/categories`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/categories`, {
          method: "POST",
          headers: {
            authorization: "Bearer customer",
            "content-type": "application/json",
          },
          body: JSON.stringify(payload),
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/categories`, {
          method: "POST",
          headers: {
            authorization: "Bearer admin",
            "content-type": "application/json",
          },
          body: JSON.stringify({ ...payload, is_admin: true }),
        })
      ).status,
      400,
    );

    const created = await fetch(`${baseUrl}/admin/categories`, {
      method: "POST",
      headers: {
        authorization: "Bearer admin",
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    assert.equal(created.status, 201);
    assert.equal("is_active" in (await created.json()).data, true);

    assert.equal(
      (
        await fetch(`${baseUrl}/admin/categories/not-a-uuid`, {
          method: "PATCH",
          headers: {
            authorization: "Bearer admin",
            "content-type": "application/json",
          },
          body: JSON.stringify({ name: "Changed" }),
        })
      ).status,
      400,
    );
    const archived = await fetch(
      `${baseUrl}/admin/categories/${categoryId}`,
      {
        method: "DELETE",
        headers: { authorization: "Bearer admin" },
      },
    );
    assert.equal(archived.status, 200);

    const adminHeaders = {
      authorization: "Bearer admin",
      "content-type": "application/json",
    };
    const createdType = await fetch(`${baseUrl}/admin/types`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        category_id: categoryId,
        name: "Minibus 14 Seat",
        slug: "minibus-14-seat",
        seat_capacity: 14,
      }),
    });
    assert.equal(
      createdType.status,
      201,
      JSON.stringify(await createdType.json()),
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/types/${typeId}`, {
          method: "PATCH",
          headers: adminHeaders,
          body: JSON.stringify({ name: "Minibus 15 Seat" }),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/types/${typeId}`, {
          method: "DELETE",
          headers: adminHeaders,
        })
      ).status,
      200,
    );

    const createdVehicle = await fetch(`${baseUrl}/admin/vehicles`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        vehicle_type_id: typeId,
        fuel_type: "Solar",
        km_per_liter: "8.500",
        supports_with_driver: true,
        supports_self_drive: false,
      }),
    });
    assert.equal(createdVehicle.status, 201);
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/vehicles/${vehicleId}`, {
          method: "PATCH",
          headers: adminHeaders,
          body: JSON.stringify({ status: "maintenance" }),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/vehicles/${vehicleId}`, {
          method: "DELETE",
          headers: adminHeaders,
        })
      ).status,
      200,
    );

    const rateInput = {
      rental_mode: "with_driver",
      daily_rate: "1250000.00",
      effective_from: "2026-03-01",
    };
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/vehicle-types/${typeId}/rates`, {
          method: "POST",
          headers: adminHeaders,
          body: JSON.stringify(rateInput),
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/vehicle-rates/${rateId}`, {
          method: "PATCH",
          headers: adminHeaders,
          body: JSON.stringify({ daily_rate: "1300000.00" }),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/vehicle-rates/${rateId}`, {
          method: "DELETE",
          headers: adminHeaders,
        })
      ).status,
      200,
    );
    assert.deepEqual(
      persistence.calls.map((call) => call.name),
      [
        "createCategory",
        "archiveCategory",
        "createVehicleType",
        "updateVehicleType",
        "archiveVehicleType",
        "createVehicle",
        "updateVehicle",
        "archiveVehicle",
        "createVehicleRate",
        "updateVehicleRate",
        "archiveVehicleRate",
      ],
    );
  });
});

test("rate overlap errors are mapped to a safe conflict response", async () => {
  const persistence = new FakeVehiclePersistence();
  persistence.rejectRateCreation = true;
  const service = new VehicleService(persistence);
  await assert.rejects(
    service.createVehicleRate(typeId, {
      rentalMode: "with_driver",
      dailyRate: "1.00",
      driverDailyRate: "0.00",
      crewDailyRate: "0.00",
      effectiveFrom: "2026-03-01",
      effectiveTo: null,
      isActive: true,
    }),
    (error: unknown) =>
      error instanceof HttpError &&
      error.statusCode === 409 &&
      !error.message.includes("constraint"),
  );

  assert.throws(
    () =>
      mapVehicleDatabaseError(
        new ExclusionConstraintError({
          message: "private database constraint details",
          constraint: "vehicle_rates_no_active_overlap",
        }),
      ),
    (error: unknown) =>
      error instanceof HttpError &&
      error.statusCode === 409 &&
      !error.message.includes("private"),
  );
});

test("getSequelize initializes vehicle models and associations once", async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.DATABASE_URL =
    "postgres://vehicle_test:vehicle_test@127.0.0.1:5432/vehicle_init_test";
  process.env.NODE_ENV = "test";

  try {
    const { getSequelize } = await import("../config/database.js");
    const {
      Vehicle,
      VehicleCategory,
      VehicleRate,
      VehicleType,
    } = await import("../models/vehicle-master.models.js");
    const {
      Location,
      Route,
      RouteCache,
      TollRoute,
      TollSegment,
      TollSegmentRate,
    } = await import("../models/location-route-toll.models.js");
    const {
      CrewAllowanceRate,
      CrewType,
      OperationalCostSetting,
      ParkingRate,
      VehicleOperationalSetting,
      VehicleTollClassMapping,
    } = await import("../models/operational-cost.models.js");
    const first = getSequelize();
    const associationCounts = [
      Object.keys(VehicleCategory.associations).length,
      Object.keys(VehicleType.associations).length,
      Object.keys(Vehicle.associations).length,
      Object.keys(VehicleRate.associations).length,
      Object.keys(Location.associations).length,
      Object.keys(Route.associations).length,
      Object.keys(RouteCache.associations).length,
      Object.keys(TollRoute.associations).length,
      Object.keys(TollSegment.associations).length,
      Object.keys(TollSegmentRate.associations).length,
      Object.keys(VehicleOperationalSetting.associations).length,
      Object.keys(ParkingRate.associations).length,
      Object.keys(CrewType.associations).length,
      Object.keys(CrewAllowanceRate.associations).length,
      Object.keys(OperationalCostSetting.associations).length,
      Object.keys(VehicleTollClassMapping.associations).length,
    ];
    const second = getSequelize();

    assert.equal(first, second);
    assert.deepEqual(Object.keys(first.models).sort(), [
      "CrewAllowanceRate",
      "CrewType",
      "EmailVerificationToken",
      "FuelPrice",
      "Location",
      "OperationalCostSetting",
      "ParkingRate",
      "PasswordResetToken",
      "RefreshToken",
      "Route",
      "RouteCache",
      "TollRoute",
      "TollSegment",
      "TollSegmentRate",
      "User",
      "UserProfile",
      "Vehicle",
      "VehicleCategory",
      "VehicleOperationalSetting",
      "VehicleRate",
      "VehicleTollClassMapping",
      "VehicleType",
    ]);
    assert.deepEqual(Object.keys(Vehicle.associations).sort(), [
      "vehicleType",
    ]);
    assert.deepEqual(Object.keys(VehicleRate.associations).sort(), [
      "vehicleType",
    ]);
    assert.deepEqual(Object.keys(Route.associations).sort(), [
      "destinationLocation",
      "originLocation",
    ]);
    assert.deepEqual(Object.keys(RouteCache.associations), []);
    assert.deepEqual(Object.keys(TollRoute.associations).sort(), [
      "destinationLocation",
      "originLocation",
      "segments",
    ]);
    assert.deepEqual(Object.keys(TollSegment.associations).sort(), [
      "rates",
      "tollRoute",
    ]);
    assert.deepEqual(Object.keys(TollSegmentRate.associations), [
      "tollSegment",
    ]);
    assert.deepEqual(Object.keys(VehicleCategory.associations).sort(), [
      "crewAllowanceRates",
      "parkingRates",
      "types",
    ]);
    assert.deepEqual(Object.keys(VehicleType.associations).sort(), [
      "category",
      "operationalSetting",
      "rates",
      "tollClassMappings",
      "vehicles",
    ]);
    assert.deepEqual(Object.keys(Location.associations).sort(), [
      "destinationRoutes",
      "destinationTollRoutes",
      "originRoutes",
      "originTollRoutes",
      "parkingRates",
    ]);
    assert.deepEqual(Object.keys(VehicleOperationalSetting.associations), [
      "vehicleType",
    ]);
    assert.deepEqual(Object.keys(ParkingRate.associations).sort(), [
      "location",
      "vehicleCategory",
    ]);
    assert.deepEqual(Object.keys(CrewType.associations), ["allowanceRates"]);
    assert.deepEqual(Object.keys(CrewAllowanceRate.associations).sort(), [
      "crewType",
      "vehicleCategory",
    ]);
    assert.deepEqual(Object.keys(OperationalCostSetting.associations), []);
    assert.deepEqual(Object.keys(VehicleTollClassMapping.associations), [
      "vehicleType",
    ]);
    assert.deepEqual(
      [
        Object.keys(VehicleCategory.associations).length,
        Object.keys(VehicleType.associations).length,
        Object.keys(Vehicle.associations).length,
        Object.keys(VehicleRate.associations).length,
        Object.keys(Location.associations).length,
        Object.keys(Route.associations).length,
        Object.keys(RouteCache.associations).length,
        Object.keys(TollRoute.associations).length,
        Object.keys(TollSegment.associations).length,
        Object.keys(TollSegmentRate.associations).length,
        Object.keys(VehicleOperationalSetting.associations).length,
        Object.keys(ParkingRate.associations).length,
        Object.keys(CrewType.associations).length,
        Object.keys(CrewAllowanceRate.associations).length,
        Object.keys(OperationalCostSetting.associations).length,
        Object.keys(VehicleTollClassMapping.associations).length,
      ],
      associationCounts,
    );
    await first.close();
  } finally {
    if (previousDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = previousDatabaseUrl;
    }
    if (previousNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousNodeEnv;
    }
  }
});
