import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import express from "express";
import {
  Op,
  ExclusionConstraintError,
  ForeignKeyConstraintError,
  UniqueConstraintError,
} from "sequelize";
import { test } from "node:test";
import { getSequelize } from "../config/database.js";
import { createAdminOperationalCostControllers } from "../controllers/operational-cost.controller.js";
import { authorize } from "../middlewares/authorize.middleware.js";
import {
  VehicleOperationalSetting,
  VehicleTollClassMapping,
} from "../models/operational-cost.models.js";
import { VehicleType } from "../models/vehicle-master.models.js";
import {
  buildCrewAllowanceRateWhere,
  buildApplicableRateDateWhere,
  buildParkingRateScopeOrder,
  mapOperationalCostDatabaseError,
  SequelizeOperationalCostPersistence,
  type CrewAllowanceRateRecord,
  type CrewTypeRecord,
  type FuelPriceRecord,
  type OperationalCostPersistence,
  type OperationalCostSettingRecord,
  type Page,
  type ParkingRateRecord,
  type VehicleOperationalSettingRecord,
  type VehicleTollClassMappingRecord,
} from "../repositories/operational-cost.persistence.js";
import { OperationalCostService } from "../services/operational-cost.service.js";
import { createPostgreSqlConnectionVerifier } from "./operational-cost-db-verification.js";
import { HttpError } from "../utils/http-error.js";
import type { Transaction } from "sequelize";
import {
  amountToMinorUnits,
  calculateBufferAmounts,
  decimalToScaledInteger,
  minorUnitsToAmount,
} from "../utils/decimal-amount.js";
import {
  parseCrewAllowanceRateBody,
  parseCrewAllowanceRateListQuery,
  parseFuelPriceBody,
  parseParkingRateListQuery,
  parseOperationalCostSettingPatchBody,
  parseParkingRateBody,
  parseVehicleOperationalSettingBody,
  parseVehicleTollClassMappingBody,
  type CrewAllowanceRatePatchInput,
  type VehicleTollClassMappingPatchInput,
} from "../utils/operational-cost-validation.js";

const vehicleTypeId = randomUUID();
const locationId = randomUUID();
const categoryId = randomUUID();
const settingId = randomUUID();
const fuelPriceId = randomUUID();
const parkingRateId = randomUUID();
const crewTypeId = randomUUID();
const allowanceRateId = randomUUID();
const tollMappingId = randomUUID();

const vehicleSetting: VehicleOperationalSettingRecord = {
  id: settingId,
  vehicleTypeId,
  fuelType: "Solar",
  fuelConsumptionKmPerLiter: "8.500",
  legacyParkingCostPerDay: "0.00",
  legacyDriverAllowancePerDay: "0.00",
  legacyCrewAllowancePerDay: "0.00",
  operationalBufferPercentage: "5.00",
  notes: null,
  isActive: true,
};
const fuelPrice: FuelPriceRecord = {
  id: fuelPriceId,
  fuelType: "Solar",
  pricePerLiter: "6800.00",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  isActive: true,
};
const parkingRate: ParkingRateRecord = {
  id: parkingRateId,
  locationId,
  name: "Parking",
  vehicleCategoryId: categoryId,
  price: "15000.00",
  chargingType: "per_visit",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  notes: null,
  isActive: true,
};
const crewType: CrewTypeRecord = {
  id: crewTypeId,
  code: "driver",
  name: "Driver",
  description: null,
  isActive: true,
};
const allowanceRate: CrewAllowanceRateRecord = {
  id: allowanceRateId,
  crewTypeId,
  vehicleCategoryId: categoryId,
  dailyRate: "200000.00",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  notes: null,
  isActive: true,
};
const setting: OperationalCostSettingRecord = {
  id: randomUUID(),
  key: "buffer",
  value: "5.0000",
  unit: "percent",
  description: null,
  isActive: true,
};
const tollMapping: VehicleTollClassMappingRecord = {
  id: tollMappingId,
  vehicleTypeId,
  vehicleClass: "I",
  isActive: true,
};

class FakeOperationalCostPersistence implements OperationalCostPersistence {
  calls: string[] = [];
  activeVehicleSetting: VehicleOperationalSettingRecord | null = vehicleSetting;
  activeFuelPrice: FuelPriceRecord | null = fuelPrice;
  activeParkingRate: ParkingRateRecord | null = parkingRate;
  activeAllowance: CrewAllowanceRateRecord | null = allowanceRate;
  activeTollClass: "I" | "II" | "III" | "IV" | "V" | null = "I";
  fuelLookupCalls: Array<{ vehicleTypeId: string; effectiveOn: string }> = [];
  crewAllowanceUpdateInputs: CrewAllowanceRatePatchInput[] = [];
  tollMappingUpdateInputs: VehicleTollClassMappingPatchInput[] = [];
  settingPage: Page<VehicleOperationalSettingRecord> = {
    items: [vehicleSetting],
    total: 1,
  };

  async listVehicleOperationalSettings(): Promise<Page<VehicleOperationalSettingRecord>> {
    return this.settingPage;
  }
  async findVehicleOperationalSetting(): Promise<VehicleOperationalSettingRecord | null> {
    return vehicleSetting;
  }
  async createOrReactivateVehicleOperationalSetting(): Promise<VehicleOperationalSettingRecord> {
    this.calls.push("createVehicleSetting");
    return vehicleSetting;
  }
  async updateVehicleOperationalSetting(): Promise<VehicleOperationalSettingRecord | null> {
    this.calls.push("updateVehicleSetting");
    return vehicleSetting;
  }
  async archiveVehicleOperationalSetting(): Promise<boolean> {
    this.calls.push("archiveVehicleSetting");
    return true;
  }
  async listFuelPrices(): Promise<Page<FuelPriceRecord>> {
    return { items: [fuelPrice], total: 1 };
  }
  async findFuelPrice(): Promise<FuelPriceRecord | null> {
    return fuelPrice;
  }
  async createFuelPrice(): Promise<FuelPriceRecord> {
    this.calls.push("createFuelPrice");
    return fuelPrice;
  }
  async updateFuelPrice(): Promise<FuelPriceRecord | null> {
    this.calls.push("updateFuelPrice");
    return fuelPrice;
  }
  async archiveFuelPrice(): Promise<boolean> {
    this.calls.push("archiveFuelPrice");
    return true;
  }
  async listParkingRates(): Promise<Page<ParkingRateRecord>> {
    return { items: [parkingRate], total: 1 };
  }
  async findParkingRate(): Promise<ParkingRateRecord | null> {
    return parkingRate;
  }
  async createParkingRate(): Promise<ParkingRateRecord> {
    this.calls.push("createParkingRate");
    return parkingRate;
  }
  async updateParkingRate(): Promise<ParkingRateRecord | null> {
    this.calls.push("updateParkingRate");
    return parkingRate;
  }
  async archiveParkingRate(): Promise<boolean> {
    this.calls.push("archiveParkingRate");
    return true;
  }
  async listCrewTypes(): Promise<Page<CrewTypeRecord>> {
    return { items: [crewType], total: 1 };
  }
  async findCrewType(): Promise<CrewTypeRecord | null> {
    return crewType;
  }
  async createCrewType(): Promise<CrewTypeRecord> {
    this.calls.push("createCrewType");
    return crewType;
  }
  async updateCrewType(): Promise<CrewTypeRecord | null> {
    this.calls.push("updateCrewType");
    return crewType;
  }
  async archiveCrewType(): Promise<boolean> {
    this.calls.push("archiveCrewType");
    return true;
  }
  async listCrewAllowanceRates(): Promise<Page<CrewAllowanceRateRecord>> {
    return { items: [allowanceRate], total: 1 };
  }
  async findCrewAllowanceRate(): Promise<CrewAllowanceRateRecord | null> {
    return allowanceRate;
  }
  async createCrewAllowanceRate(): Promise<CrewAllowanceRateRecord> {
    this.calls.push("createCrewAllowanceRate");
    return allowanceRate;
  }
  async updateCrewAllowanceRate(
    _id: string,
    input: CrewAllowanceRatePatchInput,
  ): Promise<CrewAllowanceRateRecord | null> {
    this.calls.push("updateCrewAllowanceRate");
    this.crewAllowanceUpdateInputs.push(input);
    return allowanceRate;
  }
  async archiveCrewAllowanceRate(): Promise<boolean> {
    this.calls.push("archiveCrewAllowanceRate");
    return true;
  }
  async listOperationalCostSettings(): Promise<Page<OperationalCostSettingRecord>> {
    return { items: [setting], total: 1 };
  }
  async findOperationalCostSetting(): Promise<OperationalCostSettingRecord | null> {
    return setting;
  }
  async updateOperationalCostSetting(): Promise<OperationalCostSettingRecord | null> {
    this.calls.push("updateOperationalCostSetting");
    return setting;
  }
  async listVehicleTollClassMappings(): Promise<Page<VehicleTollClassMappingRecord>> {
    return { items: [tollMapping], total: 1 };
  }
  async findVehicleTollClassMapping(): Promise<VehicleTollClassMappingRecord | null> {
    return tollMapping;
  }
  async createOrReactivateVehicleTollClassMapping(): Promise<VehicleTollClassMappingRecord> {
    this.calls.push("createVehicleTollClassMapping");
    return tollMapping;
  }
  async updateVehicleTollClassMapping(
    _id: string,
    input: VehicleTollClassMappingPatchInput,
  ): Promise<VehicleTollClassMappingRecord | null> {
    this.calls.push("updateVehicleTollClassMapping");
    this.tollMappingUpdateInputs.push(input);
    return tollMapping;
  }
  async archiveVehicleTollClassMapping(): Promise<boolean> {
    this.calls.push("archiveVehicleTollClassMapping");
    return true;
  }
  async findActiveVehicleOperationalLookup() {
    return this.activeVehicleSetting
      ? {
          vehicleTypeId: this.activeVehicleSetting.vehicleTypeId,
          fuelType: this.activeVehicleSetting.fuelType,
          fuelConsumptionKmPerLiter:
            this.activeVehicleSetting.fuelConsumptionKmPerLiter,
          operationalBufferPercentage:
            this.activeVehicleSetting.operationalBufferPercentage,
        }
      : null;
  }
  async findApplicableFuelPriceForVehicle(
    vehicleTypeId: string,
    effectiveOn: string,
  ) {
    this.fuelLookupCalls.push({ vehicleTypeId, effectiveOn });
    const operationalSetting = this.activeVehicleSetting
      ? {
          vehicleTypeId: this.activeVehicleSetting.vehicleTypeId,
          fuelType: this.activeVehicleSetting.fuelType,
          fuelConsumptionKmPerLiter:
            this.activeVehicleSetting.fuelConsumptionKmPerLiter,
          operationalBufferPercentage:
            this.activeVehicleSetting.operationalBufferPercentage,
        }
      : null;
    return { operationalSetting, fuelPrice: this.activeFuelPrice };
  }
  async findApplicableParkingRate() {
    return this.activeParkingRate;
  }
  async findApplicableAllowance() {
    return this.activeAllowance;
  }
  async findActiveVehicleTollClass() {
    return this.activeTollClass;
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
      throw new Error("Operational Cost test server has no TCP port.");
    }
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

test("operational cost validation enforces UUID, DECIMAL, date, and allowlists", () => {
  assert.equal(
    parseVehicleOperationalSettingBody({
      vehicle_type_id: vehicleTypeId,
      fuel_type: "Solar",
      fuel_consumption_km_per_liter: "8.500",
      parking_cost_per_day: "0.00",
      driver_allowance_per_day: "0.00",
      crew_allowance_per_day: "0.00",
      operational_buffer_percentage: "100.00",
    }).success,
    true,
  );
  assert.equal(
    parseVehicleOperationalSettingBody({
      vehicle_type_id: "not-a-uuid",
      fuel_type: "Solar",
      fuel_consumption_km_per_liter: "0",
      parking_cost_per_day: "-1",
      driver_allowance_per_day: "0",
      crew_allowance_per_day: "0",
      operational_buffer_percentage: "100.01",
      internal_field: true,
    }).success,
    false,
  );
  assert.equal(
    parseFuelPriceBody({
      fuel_type: "Solar",
      price_per_liter: "1.25",
      effective_from: "2026-03-01",
      effective_to: null,
    }).success,
    true,
  );
  assert.equal(
    parseFuelPriceBody({
      fuel_type: "Solar",
      price_per_liter: "-0.01",
      effective_from: "2026-03-02",
      effective_to: "2026-03-01",
    }).success,
    false,
  );
  assert.equal(
    parseParkingRateBody({
      location_id: null,
      name: "General",
      vehicle_category_id: null,
      price: "0.00",
      charging_type: "per_visit",
      effective_from: "2026-01-01",
      effective_to: null,
    }).success,
    true,
  );
  assert.equal(
    parseParkingRateListQuery({
      location_id: locationId,
      vehicle_category_id: categoryId,
      charging_type: "per_visit",
      is_active: "true",
      effective_on: "2026-03-01",
    }).success,
    true,
  );
  assert.equal(
    parseParkingRateListQuery({ unexpected: "filter" }).success,
    false,
  );
  assert.equal(
    parseCrewAllowanceRateBody({
      crew_type_id: crewTypeId,
      vehicle_category_id: categoryId,
      daily_rate: "200000.00",
      effective_from: "2026-01-01",
      effective_to: "2025-12-31",
    }).success,
    false,
  );
  assert.equal(
    parseOperationalCostSettingPatchBody({ value: "10.0000" }).success,
    true,
  );
  assert.equal(
    parseOperationalCostSettingPatchBody({
      value: "10.00000",
      key: "new-key",
    }).success,
    false,
  );
  assert.equal(
    parseVehicleTollClassMappingBody({
      vehicle_type_id: vehicleTypeId,
      vehicle_class: "V",
    }).success,
    true,
  );
  assert.equal(
    parseVehicleTollClassMappingBody({
      vehicle_type_id: vehicleTypeId,
      vehicle_class: "VI",
    }).success,
    false,
  );
});

test("create validators require supported enum values and preserve PATCH behavior", () => {
  const enumCases = [
    {
      field: "fuel_type",
      validValue: "Solar",
      validBody: {
        vehicle_type_id: vehicleTypeId,
        fuel_type: "Solar",
        fuel_consumption_km_per_liter: "8.500",
        parking_cost_per_day: "0.00",
        driver_allowance_per_day: "0.00",
        crew_allowance_per_day: "0.00",
        operational_buffer_percentage: "5.00",
      },
      parse: (body: unknown) => parseVehicleOperationalSettingBody(body),
    },
    {
      field: "fuel_type",
      validValue: "Solar",
      validBody: {
        fuel_type: "Solar",
        price_per_liter: "6800.00",
        effective_from: "2026-01-01",
        effective_to: null,
      },
      parse: (body: unknown) => parseFuelPriceBody(body),
    },
    {
      field: "charging_type",
      validValue: "per_visit",
      validBody: {
        location_id: null,
        name: "Parking",
        vehicle_category_id: null,
        price: "15000.00",
        charging_type: "per_visit",
        effective_from: "2026-01-01",
        effective_to: null,
      },
      parse: (body: unknown) => parseParkingRateBody(body),
    },
    {
      field: "vehicle_class",
      validValue: "I",
      validBody: {
        vehicle_type_id: vehicleTypeId,
        vehicle_class: "I",
      },
      parse: (body: unknown) => parseVehicleTollClassMappingBody(body),
    },
  ];

  for (const { field, validValue, validBody, parse } of enumCases) {
    const bodyWithoutEnum: Record<string, unknown> = { ...validBody };
    delete bodyWithoutEnum[field];
    assert.equal(parse(bodyWithoutEnum).success, false, `${field} missing`);
    assert.equal(
      parse({ ...validBody, [field]: undefined }).success,
      false,
      `${field} undefined`,
    );
    assert.equal(
      parse({ ...validBody, [field]: "unsupported" }).success,
      false,
      `${field} invalid`,
    );
    assert.equal(parse({ ...validBody, [field]: validValue }).success, true);
  }

  assert.equal(
    parseVehicleOperationalSettingBody({ fuel_type: undefined }, true).success,
    true,
  );
  assert.equal(parseFuelPriceBody({ fuel_type: undefined }, true).success, true);
  assert.equal(
    parseParkingRateBody({ charging_type: undefined }, true).success,
    true,
  );
  assert.equal(
    parseVehicleTollClassMappingBody({ vehicle_class: undefined }, true).success,
    true,
  );
});

test("vehicle operational setting PATCH rejects immutable vehicle_type_id", () => {
  const withoutVehicleType = parseVehicleOperationalSettingBody(
    { fuel_type: "Solar" },
    true,
  );
  assert.equal(withoutVehicleType.success, true);
  if (withoutVehicleType.success) {
    assert.deepEqual(withoutVehicleType.value, { fuelType: "Solar" });
  }

  const sameVehicleType = parseVehicleOperationalSettingBody(
    { vehicle_type_id: vehicleTypeId },
    true,
  );
  assert.deepEqual(sameVehicleType, {
    success: false,
    errors: ["Request contains unsupported fields."],
  });

  const differentVehicleType = parseVehicleOperationalSettingBody(
    { vehicle_type_id: randomUUID() },
    true,
  );
  assert.deepEqual(differentVehicleType, {
    success: false,
    errors: ["Request contains unsupported fields."],
  });

  const mutableField = parseVehicleOperationalSettingBody(
    { fuel_consumption_km_per_liter: "9.250" },
    true,
  );
  assert.equal(mutableField.success, true);
  if (mutableField.success) {
    assert.deepEqual(mutableField.value, {
      fuelConsumptionKmPerLiter: "9.250",
    });
  }
});

test("crew allowance PATCH rejects immutable crew_type_id and keeps mutable fields", () => {
  const withoutCrewType = parseCrewAllowanceRateBody(
    { daily_rate: "210000.00" },
    true,
  );
  assert.equal(withoutCrewType.success, true);
  if (withoutCrewType.success) {
    assert.equal(withoutCrewType.value.dailyRate, "210000.00");
    assert.equal("crewTypeId" in withoutCrewType.value, false);
  }

  for (const id of [crewTypeId, randomUUID()]) {
    assert.deepEqual(
      parseCrewAllowanceRateBody({ crew_type_id: id }, true),
      {
        success: false,
        errors: ["Request contains unsupported fields."],
      },
    );
  }
});

test("vehicle toll mapping PATCH rejects immutable vehicle_type_id", () => {
  const mutableUpdate = parseVehicleTollClassMappingBody(
    { vehicle_class: "II" },
    true,
  );
  assert.equal(mutableUpdate.success, true);
  if (mutableUpdate.success) {
    assert.equal(mutableUpdate.value.vehicleClass, "II");
    assert.equal("vehicleTypeId" in mutableUpdate.value, false);
  }

  for (const id of [vehicleTypeId, randomUUID()]) {
    assert.deepEqual(
      parseVehicleTollClassMappingBody({ vehicle_type_id: id }, true),
      {
        success: false,
        errors: ["Request contains unsupported fields."],
      },
    );
  }
});

test("decimal operations preserve precision without floating point", () => {
  const bufferComponents = {
    fuelCost: "100.00",
    tollCost: "20.00",
    parkingCost: "10.00",
    crewAllowanceCost: "30.00",
  };
  assert.equal(decimalToScaledInteger("1", 0, 5), 1n);
  assert.equal(amountToMinorUnits("999999999999.99"), 99_999_999_999_999n);
  assert.equal(
    minorUnitsToAmount(99_999_999_999_999n),
    "999999999999.99",
  );
  assert.throws(
    () => amountToMinorUnits("1000000000000.00"),
    RangeError,
  );
  assert.throws(() => amountToMinorUnits("-0.01"), TypeError);
  assert.throws(() => minorUnitsToAmount(-1n), RangeError);
  assert.deepEqual(calculateBufferAmounts(bufferComponents, "5.00"), {
    buffer: "8.00",
    total: "168.00",
  });
  assert.deepEqual(
    new OperationalCostService(new FakeOperationalCostPersistence()).calculateBuffer(
      bufferComponents,
      "5.00",
    ),
    { buffer: "8.00", total: "168.00" },
  );
  assert.throws(
    () => calculateBufferAmounts(bufferComponents, "100.01"),
    RangeError,
  );
  assert.deepEqual(
    calculateBufferAmounts(
      {
        fuelCost: "0.00",
        tollCost: "0.00",
        parkingCost: "0.00",
        crewAllowanceCost: "0.00",
      },
      "100.00",
    ),
    { buffer: "0.00", total: "0.00" },
  );
  assert.deepEqual(
    calculateBufferAmounts(
      {
        fuelCost: "0.01",
        tollCost: "0.00",
        parkingCost: "0.00",
        crewAllowanceCost: "0.00",
      },
      "50.00",
    ),
    { buffer: "0.01", total: "0.02" },
  );
  for (const component of Object.keys(bufferComponents) as Array<
    keyof typeof bufferComponents
  >) {
    assert.throws(
      () =>
        calculateBufferAmounts(
          { ...bufferComponents, [component]: "-0.01" },
          "5.00",
        ),
      TypeError,
    );
  }
  const componentsWithRentalPrice = {
    ...bufferComponents,
    rentalPrice: "999999.00",
  };
  assert.throws(
    () => calculateBufferAmounts(componentsWithRentalPrice, "5.00"),
    TypeError,
  );
  assert.deepEqual(
    calculateBufferAmounts(
      {
        fuelCost: "999900009998.99",
        tollCost: "0.00",
        parkingCost: "0.00",
        crewAllowanceCost: "0.00",
      },
      "0.01",
    ),
    { buffer: "99990001.00", total: "999999999999.99" },
  );
  assert.throws(
    () =>
      calculateBufferAmounts(
        {
          fuelCost: "999900009999.00",
          tollCost: "0.00",
          parkingCost: "0.00",
          crewAllowanceCost: "0.00",
        },
        "0.01",
      ),
    RangeError,
  );
  assert.throws(
    () =>
      calculateBufferAmounts(
        {
          fuelCost: "999999999999.99",
          tollCost: "0.00",
          parkingCost: "0.00",
          crewAllowanceCost: "0.00",
        },
        "100.00",
      ),
    RangeError,
  );
  assert.throws(
    () =>
      calculateBufferAmounts(
        { ...bufferComponents, fuelCost: "1.001" },
        "5.00",
      ),
    TypeError,
  );
});

test("each physical PostgreSQL connection verifies cluster and database identity", async () => {
  const expectedSystemIdentifier = "123456789";
  const expectedDatabaseName = "operational_cost_test";
  const verifier = createPostgreSqlConnectionVerifier(
    expectedSystemIdentifier,
    expectedDatabaseName,
  );
  const queriesByConnection: string[][] = [[], []];
  const connections = queriesByConnection.map((queries) => ({
    query: async (sql: string) => {
      queries.push(sql);
      return {
        rows: [
          {
            system_identifier: expectedSystemIdentifier,
            database_name: expectedDatabaseName,
          },
        ],
      };
    },
    end: async () => {},
  }));

  await verifier(connections[0]);
  await verifier(connections[1]);

  for (const queries of queriesByConnection) {
    assert.equal(queries.length, 1);
    assert.match(queries[0], /\(pg_control_system\(\)\)\.system_identifier/);
    assert.match(queries[0], /current_database\(\)/);
  }
});

test("PostgreSQL connections with mismatched identity are closed and rejected", async () => {
  const verifier = createPostgreSqlConnectionVerifier(
    "123456789",
    "operational_cost_test",
  );
  const invalidIdentities = [
    {
      system_identifier: "987654321",
      database_name: "operational_cost_test",
      message: /does not match the explicitly configured test server identifier/,
    },
    {
      system_identifier: "123456789",
      database_name: "another_database",
      message: /does not match the explicitly configured test database/,
    },
  ];

  for (const invalidIdentity of invalidIdentities) {
    let closed = false;
    await assert.rejects(
      verifier({
        query: async () => ({
          rows: [
            {
              system_identifier: invalidIdentity.system_identifier,
              database_name: invalidIdentity.database_name,
            },
          ],
        }),
        end: async () => {
          closed = true;
        },
      }),
      invalidIdentity.message,
    );
    assert.equal(closed, true);
  }
});

test("internal lookups expose only calculator inputs and require configured records", async () => {
  const persistence = new FakeOperationalCostPersistence();
  const service = new OperationalCostService(persistence);
  const config = await service.requireVehicleOperationalLookup(vehicleTypeId);
  assert.deepEqual(config, {
    vehicle_type_id: vehicleTypeId,
    fuel_type: "Solar",
    fuel_consumption_km_per_liter: "8.500",
    operational_buffer_percentage: "5.00",
  });
  assert.equal("legacy_fields" in config, false);
  assert.equal(
    (await service.requireFuelPrice(vehicleTypeId, "2026-03-01"))
      .price_per_liter,
    "6800.00",
  );
  assert.deepEqual(persistence.fuelLookupCalls, [
    { vehicleTypeId, effectiveOn: "2026-03-01" },
  ]);
  assert.equal(
    (await service.requireFuelPrice(vehicleTypeId, "2026-03-01")).fuel_type,
    "Solar",
  );
  persistence.activeFuelPrice = null;
  await assert.rejects(
    service.requireFuelPrice(vehicleTypeId, "2026-03-01"),
    (error: unknown) =>
      error instanceof HttpError &&
      error.statusCode === 422 &&
      error.message.includes("Solar"),
  );
  assert.equal(
    (await service.requireParkingRate(
      locationId,
      categoryId,
      "per_visit",
      "2026-03-01",
    )).price,
    "15000.00",
  );
  assert.equal(
    (
      await service.requireCrewAllowance(
        crewTypeId,
        categoryId,
        "2026-03-01",
      )
    ).daily_rate,
    "200000.00",
  );
  assert.equal(
    (await service.requireVehicleTollClass(vehicleTypeId)).vehicle_class,
    "I",
  );
  persistence.activeVehicleSetting = null;
  persistence.activeFuelPrice = null;
  persistence.activeParkingRate = null;
  persistence.activeAllowance = null;
  persistence.activeTollClass = null;
  for (const operation of [
    () => service.requireVehicleOperationalLookup(vehicleTypeId),
    () => service.requireFuelPrice(vehicleTypeId, "2026-03-01"),
    () =>
      service.requireParkingRate(
        locationId,
        categoryId,
        "per_visit",
        "2026-03-01",
      ),
    () => service.requireCrewAllowance(crewTypeId, categoryId, "2026-03-01"),
    () => service.requireVehicleTollClass(vehicleTypeId),
  ]) {
    await assert.rejects(operation, (error: unknown) => {
      assert.ok(error instanceof HttpError);
      assert.equal(error.statusCode, 422);
      return true;
    });
  }
  await assert.rejects(
    service.requireFuelPrice(vehicleTypeId, "2026-02-30"),
    (error: unknown) =>
      error instanceof HttpError &&
      error.statusCode === 400 &&
      error.message.includes("YYYY-MM-DD"),
  );
  await assert.rejects(
    service.requireParkingRate(locationId, categoryId, "per_visit", "yesterday"),
    (error: unknown) => error instanceof HttpError && error.statusCode === 400,
  );
});

test("parking lookup priority checks combined, location, category, then global scope", () => {
  assert.deepEqual(buildParkingRateScopeOrder(locationId, categoryId), [
    { locationId, vehicleCategoryId: categoryId },
    { locationId, vehicleCategoryId: null },
    { locationId: null, vehicleCategoryId: categoryId },
    { locationId: null, vehicleCategoryId: null },
  ]);
});

test("crew allowance category scope honors a specific vehicle category filter", () => {
  const parsed = parseCrewAllowanceRateListQuery({
    crew_type_id: crewTypeId,
    vehicle_category_id: categoryId,
    scope: "category",
    is_active: "true",
    effective_on: "2026-03-01",
  });
  if (!parsed.success) assert.fail(parsed.errors.join(", "));

  const where = buildCrewAllowanceRateWhere(parsed.value);
  assert.equal(where.crewTypeId, crewTypeId);
  assert.equal(where.vehicleCategoryId, categoryId);
  assert.equal(where.isActive, true);
  assert.deepEqual(where.effectiveFrom, { [Op.lte]: "2026-03-01" });
  assert.deepEqual(where[Op.or], [
    { effectiveTo: null },
    { effectiveTo: { [Op.gte]: "2026-03-01" } },
  ]);
});

test("crew allowance general and unfiltered category scopes remain unchanged", () => {
  const general = parseCrewAllowanceRateListQuery({ scope: "general" });
  if (!general.success) assert.fail(general.errors.join(", "));
  assert.equal(
    buildCrewAllowanceRateWhere(general.value).vehicleCategoryId,
    null,
  );

  const category = parseCrewAllowanceRateListQuery({ scope: "category" });
  if (!category.success) assert.fail(category.errors.join(", "));
  assert.deepEqual(
    buildCrewAllowanceRateWhere(category.value).vehicleCategoryId,
    { [Op.ne]: null },
  );
});

test("applicable rate date predicates include both effective date boundaries", () => {
  const where = buildApplicableRateDateWhere("2026-03-01");
  assert.deepEqual(where.effectiveFrom, { [Op.lte]: "2026-03-01" });
  assert.deepEqual(where[Op.or], [
    { effectiveTo: null },
    { effectiveTo: { [Op.gte]: "2026-03-01" } },
  ]);
});

test("admin services map DTOs and archive instead of deleting", async () => {
  const persistence = new FakeOperationalCostPersistence();
  const service = new OperationalCostService(persistence);
  const page = await service.listVehicleOperationalSettings({
    page: 1,
    limit: 20,
    offset: 0,
  });
  assert.equal(page.items[0].legacy_fields.driver_allowance_per_day, "0.00");
  assert.equal("createdAt" in page.items[0], false);
  await service.createFuelPrice({
    fuelType: "Solar",
    pricePerLiter: "1.00",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    isActive: true,
  });
  await service.archiveFuelPrice(fuelPriceId);
  await service.createOrReactivateVehicleTollClassMapping({
    vehicleTypeId,
    vehicleClass: "I",
    isActive: true,
  });
  await service.archiveVehicleTollClassMapping(tollMappingId);
  assert.deepEqual(persistence.calls, [
    "createFuelPrice",
    "archiveFuelPrice",
    "createVehicleTollClassMapping",
    "archiveVehicleTollClassMapping",
  ]);
});

test("admin services forward complete CRUD inputs through explicit DTOs", async () => {
  const persistence = new FakeOperationalCostPersistence();
  const service = new OperationalCostService(persistence);
  const vehicleSettingInput = {
    vehicleTypeId,
    fuelType: "Solar" as const,
    fuelConsumptionKmPerLiter: "8.500",
    legacyParkingCostPerDay: "0.00",
    legacyDriverAllowancePerDay: "0.00",
    legacyCrewAllowancePerDay: "0.00",
    operationalBufferPercentage: "5.00",
    notes: null,
    isActive: true,
  };
  await service.createOrReactivateVehicleOperationalSetting(vehicleSettingInput);
  await service.updateVehicleOperationalSetting(settingId, { isActive: false });
  await service.archiveVehicleOperationalSetting(settingId);

  const fuelInput = {
    fuelType: "Solar" as const,
    pricePerLiter: "6800.00",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    isActive: true,
  };
  await service.createFuelPrice(fuelInput);
  await service.updateFuelPrice(fuelPriceId, { pricePerLiter: "6900.00" });
  await service.archiveFuelPrice(fuelPriceId);

  const parkingInput = {
    locationId: null,
    name: "Parking",
    vehicleCategoryId: null,
    price: "15000.00",
    chargingType: "per_visit" as const,
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    notes: null,
    isActive: true,
  };
  await service.createParkingRate(parkingInput);
  await service.updateParkingRate(parkingRateId, { price: "16000.00" });
  await service.archiveParkingRate(parkingRateId);

  const crewTypeInput = {
    code: "guide",
    name: "Guide",
    description: null,
    isActive: true,
  };
  await service.createCrewType(crewTypeInput);
  await service.updateCrewType(crewTypeId, { name: "Tour guide" });
  await service.archiveCrewType(crewTypeId);

  const allowanceInput = {
    crewTypeId,
    vehicleCategoryId: categoryId,
    dailyRate: "200000.00",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    notes: null,
    isActive: true,
  };
  await service.createCrewAllowanceRate(allowanceInput);
  await service.updateCrewAllowanceRate(allowanceRateId, {
    dailyRate: "210000.00",
  });
  await service.archiveCrewAllowanceRate(allowanceRateId);

  await service.updateOperationalCostSetting(setting.id, { value: "6.0000" });

  const mappingInput = {
    vehicleTypeId,
    vehicleClass: "I" as const,
    isActive: true,
  };
  await service.createOrReactivateVehicleTollClassMapping(mappingInput);
  await service.updateVehicleTollClassMapping(tollMappingId, {
    vehicleClass: "II",
  });
  await service.archiveVehicleTollClassMapping(tollMappingId);

  assert.deepEqual(persistence.calls, [
    "createVehicleSetting",
    "updateVehicleSetting",
    "archiveVehicleSetting",
    "createFuelPrice",
    "updateFuelPrice",
    "archiveFuelPrice",
    "createParkingRate",
    "updateParkingRate",
    "archiveParkingRate",
    "createCrewType",
    "updateCrewType",
    "archiveCrewType",
    "createCrewAllowanceRate",
    "updateCrewAllowanceRate",
    "archiveCrewAllowanceRate",
    "updateOperationalCostSetting",
    "createVehicleTollClassMapping",
    "updateVehicleTollClassMapping",
    "archiveVehicleTollClassMapping",
  ]);
});

test("admin endpoints reject unauthenticated and non-admin requests", async () => {
  const controllers = createAdminOperationalCostControllers(
    new OperationalCostService(new FakeOperationalCostPersistence()),
  );
  const app = express();
  app.use(express.json());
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
  app.get(
    "/admin/fuel-prices",
    authorize("admin"),
    controllers.listFuelPrices,
  );
  app.post(
    "/admin/fuel-prices",
    authorize("admin"),
    controllers.createFuelPrice,
  );

  await withServer(app, async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/admin/fuel-prices`)).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/admin/fuel-prices`, {
          headers: { authorization: "Bearer customer" },
        })
      ).status,
      403,
    );
    const response = await fetch(`${baseUrl}/admin/fuel-prices`, {
      headers: { authorization: "Bearer admin" },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.data.items[0].price_per_liter, "6800.00");
    const invalidBody = await fetch(`${baseUrl}/admin/fuel-prices`, {
      method: "POST",
      headers: {
        authorization: "Bearer admin",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        fuel_type: "Solar",
        price_per_liter: "5000.00",
        effective_from: "2026-03-01",
        is_active: true,
        is_verified: true,
      }),
    });
    assert.equal(invalidBody.status, 400);
  });
});

test("create endpoints reject missing enum fields before calling persistence", async () => {
  const persistence = new FakeOperationalCostPersistence();
  const controllers = createAdminOperationalCostControllers(
    new OperationalCostService(persistence),
  );
  const app = express();
  app.use(express.json());
  app.post("/admin/vehicle-operational-settings", controllers.createVehicleSetting);
  app.post("/admin/fuel-prices", controllers.createFuelPrice);
  app.post("/admin/parking-rates", controllers.createParkingRate);
  app.post(
    "/admin/vehicle-toll-class-mappings",
    controllers.createVehicleTollClassMapping,
  );

  const requests = [
    [
      "/admin/vehicle-operational-settings",
      {
        vehicle_type_id: vehicleTypeId,
        fuel_consumption_km_per_liter: "8.500",
        parking_cost_per_day: "0.00",
        driver_allowance_per_day: "0.00",
        crew_allowance_per_day: "0.00",
        operational_buffer_percentage: "5.00",
      },
    ],
    [
      "/admin/fuel-prices",
      {
        price_per_liter: "6800.00",
        effective_from: "2026-01-01",
        effective_to: null,
      },
    ],
    [
      "/admin/parking-rates",
      {
        location_id: null,
        name: "Parking",
        vehicle_category_id: null,
        price: "15000.00",
        effective_from: "2026-01-01",
        effective_to: null,
      },
    ],
    [
      "/admin/vehicle-toll-class-mappings",
      { vehicle_type_id: vehicleTypeId },
    ],
  ] as const;

  await withServer(app, async (baseUrl) => {
    for (const [path, body] of requests) {
      const response = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      assert.equal(response.status, 400, `${path} should reject missing enum`);
      const result = await response.json();
      assert.equal(result.message, "Request validation failed.");
    }
  });

  assert.deepEqual(persistence.calls, []);
});

test("crew allowance PATCH rejects crew_type_id before persistence", async () => {
  const persistence = new FakeOperationalCostPersistence();
  const controllers = createAdminOperationalCostControllers(
    new OperationalCostService(persistence),
  );
  const app = express();
  app.use(express.json());
  app.patch(
    "/admin/crew-allowance-rates/:id",
    controllers.updateCrewAllowanceRate,
  );

  await withServer(app, async (baseUrl) => {
    const mutableUpdate = await fetch(
      `${baseUrl}/admin/crew-allowance-rates/${allowanceRateId}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ daily_rate: "210000.00" }),
      },
    );
    assert.equal(mutableUpdate.status, 200);

    for (const crewId of [crewTypeId, randomUUID()]) {
      const rejectedUpdate = await fetch(
        `${baseUrl}/admin/crew-allowance-rates/${allowanceRateId}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            crew_type_id: crewId,
            daily_rate: "220000.00",
          }),
        },
      );
      assert.equal(rejectedUpdate.status, 400);
    }
  });

  assert.deepEqual(persistence.calls, ["updateCrewAllowanceRate"]);
  assert.equal(persistence.crewAllowanceUpdateInputs.length, 1);
  assert.equal(persistence.crewAllowanceUpdateInputs[0].dailyRate, "210000.00");
  assert.equal("crewTypeId" in persistence.crewAllowanceUpdateInputs[0], false);
});

test("vehicle toll mapping PATCH rejects vehicle_type_id before persistence", async () => {
  const persistence = new FakeOperationalCostPersistence();
  const controllers = createAdminOperationalCostControllers(
    new OperationalCostService(persistence),
  );
  const app = express();
  app.use(express.json());
  app.patch(
    "/admin/vehicle-toll-class-mappings/:id",
    controllers.updateVehicleTollClassMapping,
  );

  await withServer(app, async (baseUrl) => {
    const mutableUpdate = await fetch(
      `${baseUrl}/admin/vehicle-toll-class-mappings/${tollMappingId}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ vehicle_class: "II" }),
      },
    );
    assert.equal(mutableUpdate.status, 200);

    for (const vehicleId of [vehicleTypeId, randomUUID()]) {
      const rejectedUpdate = await fetch(
        `${baseUrl}/admin/vehicle-toll-class-mappings/${tollMappingId}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            vehicle_type_id: vehicleId,
            vehicle_class: "III",
          }),
        },
      );
      assert.equal(rejectedUpdate.status, 400);
    }
  });

  assert.deepEqual(persistence.calls, ["updateVehicleTollClassMapping"]);
  assert.equal(persistence.tollMappingUpdateInputs.length, 1);
  assert.equal(persistence.tollMappingUpdateInputs[0].vehicleClass, "II");
  assert.equal("vehicleTypeId" in persistence.tollMappingUpdateInputs[0], false);
});

test("vehicle setting and toll mapping persistence lock parents before children", async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.DATABASE_URL =
    "postgres://lock_test:lock_test@127.0.0.1:5432/lock_test";
  process.env.NODE_ENV = "test";

  const restores: Array<() => void> = [];
  const replaceProperty = (
    target: object,
    property: string,
    value: unknown,
  ): void => {
    const previous = Object.getOwnPropertyDescriptor(target, property);
    Object.defineProperty(target, property, {
      configurable: true,
      writable: true,
      value,
    });
    restores.push(() => {
      if (previous) {
        Object.defineProperty(target, property, previous);
      } else {
        Reflect.deleteProperty(target, property);
      }
    });
  };

  const sequelize = getSequelize();
  const transaction = {
    LOCK: { UPDATE: "UPDATE" },
  } as unknown as Transaction;
  replaceProperty(
    sequelize,
    "transaction",
    async <T>(callback: (transaction: Transaction) => Promise<T>) =>
      callback(transaction),
  );

  const events: string[] = [];
  let settingReadCount = 0;
  let mappingReadCount = 0;
  type QueryOptions = { lock?: unknown; transaction?: unknown };
  const recordRead = (
    model: string,
    method: string,
    options?: QueryOptions,
  ) => {
    const lockSuffix =
      options?.lock === transaction.LOCK.UPDATE &&
      options.transaction === transaction
        ? "locked"
        : "unlocked";
    events.push(`${model}.${method}.${lockSuffix}`);
  };
  const settingModel = {
    id: settingId,
    vehicleTypeId,
    fuelType: "Solar" as const,
    fuelConsumptionKmPerLiter: "8.500",
    parkingCostPerDay: "0.00",
    driverAllowancePerDay: "0.00",
    crewAllowancePerDay: "0.00",
    operationalBufferPercentage: "5.00",
    notes: null,
    isActive: false,
    update: async () => {
      events.push("VehicleOperationalSetting.update");
    },
  };
  const mappingModel = {
    id: tollMappingId,
    vehicleTypeId,
    vehicleClass: "I" as const,
    isActive: false,
    update: async () => {
      events.push("VehicleTollClassMapping.update");
    },
  };
  let settingCandidate: typeof settingModel | null = null;
  let mappingCandidates: Array<typeof mappingModel> = [];

  replaceProperty(VehicleType, "findByPk", async (
    _id: string,
    options?: QueryOptions,
  ) => {
    recordRead("VehicleType", "findByPk", options);
    return { id: vehicleTypeId, isActive: true };
  });
  replaceProperty(
    VehicleOperationalSetting,
    "findOne",
    async (options?: QueryOptions) => {
      recordRead("VehicleOperationalSetting", "findOne", options);
      return settingCandidate;
    },
  );
  replaceProperty(
    VehicleOperationalSetting,
    "findByPk",
    async (_id: string, queryOptions?: QueryOptions) => {
      recordRead("VehicleOperationalSetting", "findByPk", queryOptions);
      settingReadCount += 1;
      return settingReadCount === 1 ? { vehicleTypeId } : settingModel;
    },
  );
  replaceProperty(VehicleOperationalSetting, "create", async () => {
    events.push("VehicleOperationalSetting.create");
    return settingModel;
  });
  replaceProperty(
    VehicleTollClassMapping,
    "findAll",
    async (options?: QueryOptions) => {
      recordRead("VehicleTollClassMapping", "findAll", options);
      return mappingCandidates;
    },
  );
  replaceProperty(
    VehicleTollClassMapping,
    "findByPk",
    async (_id: string, queryOptions?: QueryOptions) => {
      recordRead("VehicleTollClassMapping", "findByPk", queryOptions);
      mappingReadCount += 1;
      return mappingReadCount === 1 ? { vehicleTypeId } : mappingModel;
    },
  );
  replaceProperty(VehicleTollClassMapping, "create", async () => {
    events.push("VehicleTollClassMapping.create");
    return mappingModel;
  });

  const persistence = new SequelizeOperationalCostPersistence();
  const settingInput = {
    vehicleTypeId,
    fuelType: "Solar" as const,
    fuelConsumptionKmPerLiter: "8.500",
    legacyParkingCostPerDay: "0.00",
    legacyDriverAllowancePerDay: "0.00",
    legacyCrewAllowancePerDay: "0.00",
    operationalBufferPercentage: "5.00",
    notes: null,
    isActive: true,
  };
  const mappingInput = {
    vehicleTypeId,
    vehicleClass: "I" as const,
    isActive: true,
  };

  const assertLockOrder = async (
    expected: string[],
    operation: () => Promise<unknown>,
  ) => {
    events.length = 0;
    settingReadCount = 0;
    mappingReadCount = 0;
    await operation();
    assert.deepEqual(events, expected);
  };

  try {
    settingCandidate = null;
    await assertLockOrder(
      [
        "VehicleType.findByPk.locked",
        "VehicleOperationalSetting.findOne.locked",
        "VehicleOperationalSetting.create",
      ],
      () => persistence.createOrReactivateVehicleOperationalSetting(settingInput),
    );

    settingCandidate = settingModel;
    await assertLockOrder(
      [
        "VehicleType.findByPk.locked",
        "VehicleOperationalSetting.findOne.locked",
        "VehicleOperationalSetting.update",
      ],
      () => persistence.createOrReactivateVehicleOperationalSetting(settingInput),
    );

    await assertLockOrder(
      [
        "VehicleOperationalSetting.findByPk.unlocked",
        "VehicleType.findByPk.locked",
        "VehicleOperationalSetting.findByPk.locked",
        "VehicleOperationalSetting.update",
      ],
      () =>
        persistence.updateVehicleOperationalSetting(settingId, {
          notes: "Updated",
        }),
    );

    await assertLockOrder(
      [
        "VehicleOperationalSetting.findByPk.unlocked",
        "VehicleType.findByPk.locked",
        "VehicleOperationalSetting.findByPk.locked",
        "VehicleOperationalSetting.update",
      ],
      () => persistence.archiveVehicleOperationalSetting(settingId),
    );

    mappingCandidates = [];
    await assertLockOrder(
      [
        "VehicleType.findByPk.locked",
        "VehicleTollClassMapping.findAll.locked",
        "VehicleTollClassMapping.create",
      ],
      () =>
        persistence.createOrReactivateVehicleTollClassMapping(mappingInput),
    );

    mappingCandidates = [mappingModel];
    await assertLockOrder(
      [
        "VehicleType.findByPk.locked",
        "VehicleTollClassMapping.findAll.locked",
        "VehicleTollClassMapping.update",
      ],
      () =>
        persistence.createOrReactivateVehicleTollClassMapping(mappingInput),
    );

    await assertLockOrder(
      [
        "VehicleTollClassMapping.findByPk.unlocked",
        "VehicleType.findByPk.locked",
        "VehicleTollClassMapping.findByPk.locked",
        "VehicleTollClassMapping.update",
      ],
      () =>
        persistence.updateVehicleTollClassMapping(tollMappingId, {
          vehicleClass: "II",
        }),
    );

    await assertLockOrder(
      [
        "VehicleTollClassMapping.findByPk.unlocked",
        "VehicleType.findByPk.locked",
        "VehicleTollClassMapping.findByPk.locked",
        "VehicleTollClassMapping.update",
      ],
      () => persistence.archiveVehicleTollClassMapping(tollMappingId),
    );
  } finally {
    for (const restore of restores.reverse()) restore();
    await sequelize.close();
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

test("database constraint errors map to safe conflict responses", () => {
  for (const error of [
    new UniqueConstraintError({
      message: "private unique index details",
      errors: [],
    }),
    new ExclusionConstraintError({
      message: "private exclusion details",
      constraint: "parking_rates_no_overlap_global",
    }),
    new ForeignKeyConstraintError({
      message: "private foreign key details",
      fields: { vehicle_category_id: "vehicle_categories.id" },
      table: "parking_rates",
    }),
  ]) {
    assert.throws(
      () => mapOperationalCostDatabaseError(error),
      (mapped: unknown) => {
        assert.ok(mapped instanceof HttpError);
        assert.equal(mapped.statusCode, 409);
        assert.equal(mapped.message.includes("private"), false);
        assert.equal(mapped.message.includes("parking_rates"), false);
        return true;
      },
    );
  }
});
