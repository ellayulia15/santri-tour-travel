import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Sequelize, type Transaction } from "sequelize";
import { test } from "node:test";

type ConnectionIdentity = {
  host: string;
  port: number;
  database: string;
};

type ProtectedDatabaseUrls = {
  development: string;
  production: string;
};

type ProtectedServerIdentifiers = {
  development: string;
  production: string;
};

type PostgreSqlConnection = {
  query: (
    sql: string,
  ) => Promise<{ rows: Array<{ system_identifier: string }> }>;
};

type Fixture = {
  locationId: string;
  categoryId: string;
  vehicleTypeId: string;
  crewTypeId: string;
};

const databaseUrl = process.env.OPERATIONAL_COST_TEST_DATABASE_URL;
const protectedDatabaseUrls =
  process.env.OPERATIONAL_COST_TEST_PROTECTED_DATABASE_URLS;
const expectedServerIdentifier =
  process.env.OPERATIONAL_COST_TEST_EXPECTED_SERVER_IDENTIFIER;
const protectedServerIdentifiers =
  process.env.OPERATIONAL_COST_TEST_PROTECTED_SERVER_IDENTIFIERS;
const explicitlyConfirmed =
  process.env.OPERATIONAL_COST_TEST_DB_CONFIRM ===
  "I_UNDERSTAND_THIS_IS_DISPOSABLE";
const skipReason = !databaseUrl
  ? "OPERATIONAL_COST_TEST_DATABASE_URL is not set."
  : !protectedDatabaseUrls
    ? "Protected development and production database URLs are not configured."
    : !expectedServerIdentifier || !protectedServerIdentifiers
      ? "Explicit PostgreSQL server identifiers are not configured."
      : !explicitlyConfirmed
        ? "Explicit disposable-database confirmation is missing."
        : false;

function databaseIdentity(connectionString: string): ConnectionIdentity {
  const url = new URL(connectionString);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("Operational Cost integration tests require PostgreSQL URLs.");
  }
  const database = decodeURIComponent(url.pathname.slice(1));
  if (!url.hostname || !database) {
    throw new Error("Database URL must include a host and database name.");
  }
  return {
    host: url.hostname.toLowerCase(),
    port: url.port ? Number(url.port) : 5432,
    database,
  };
}

function parseProtectedDatabaseUrls(value: string): ProtectedDatabaseUrls {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error(
      "OPERATIONAL_COST_TEST_PROTECTED_DATABASE_URLS must be a JSON object.",
    );
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("development" in parsed) ||
    !("production" in parsed) ||
    typeof parsed.development !== "string" ||
    typeof parsed.production !== "string"
  ) {
    throw new Error(
      "Protected database URLs must include development and production entries.",
    );
  }
  return {
    development: parsed.development,
    production: parsed.production,
  };
}

function parseServerIdentifier(value: string, settingName: string): string {
  if (!/^[1-9]\d*$/.test(value)) {
    throw new Error(`${settingName} must be a positive PostgreSQL system identifier.`);
  }
  return value;
}

function parseProtectedServerIdentifiers(
  value: string,
): ProtectedServerIdentifiers {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error(
      "OPERATIONAL_COST_TEST_PROTECTED_SERVER_IDENTIFIERS must be a JSON object.",
    );
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("development" in parsed) ||
    !("production" in parsed) ||
    typeof parsed.development !== "string" ||
    typeof parsed.production !== "string"
  ) {
    throw new Error(
      "Protected PostgreSQL server identifiers must include development and production entries.",
    );
  }
  return {
    development: parseServerIdentifier(
      parsed.development,
      "Development PostgreSQL server identifier",
    ),
    production: parseServerIdentifier(
      parsed.production,
      "Production PostgreSQL server identifier",
    ),
  };
}

function assertSafeTarget(
  testConnectionString: string,
  protectedUrls: ProtectedDatabaseUrls,
  testServerIdentifier: string,
  protectedIdentifiers: ProtectedServerIdentifiers,
): string {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Operational Cost integration tests cannot run in production.");
  }
  const target = databaseIdentity(testConnectionString);
  const protectedIdentities = [
    databaseIdentity(protectedUrls.development),
    databaseIdentity(protectedUrls.production),
    ...(process.env.DATABASE_URL
      ? [databaseIdentity(process.env.DATABASE_URL)]
      : []),
  ];
  assert.notDeepEqual(
    protectedIdentities[0],
    protectedIdentities[1],
    "Development and production database identities must be distinct.",
  );
  assert.notEqual(
    protectedIdentifiers.development,
    protectedIdentifiers.production,
    "Development and production PostgreSQL server identifiers must be distinct.",
  );
  assert.notEqual(
    testServerIdentifier,
    protectedIdentifiers.development,
    "Test PostgreSQL server must differ from the development server.",
  );
  assert.notEqual(
    testServerIdentifier,
    protectedIdentifiers.production,
    "Test PostgreSQL server must differ from the production server.",
  );
  for (const protectedIdentity of protectedIdentities) {
    assert.notDeepEqual(
      target,
      protectedIdentity,
      "Test database must differ from development and production connection identities.",
    );
  }
  return target.database;
}

async function openVerifiedDatabase(): Promise<{
  sequelize: Sequelize;
  databaseName: string;
}> {
  if (
    !databaseUrl ||
    !protectedDatabaseUrls ||
    !expectedServerIdentifier ||
    !protectedServerIdentifiers ||
    !explicitlyConfirmed
  ) {
    throw new Error("Operational Cost integration test opt-in is incomplete.");
  }
  const testServerIdentifier = parseServerIdentifier(
    expectedServerIdentifier,
    "Expected Operational Cost test PostgreSQL server identifier",
  );
  const databaseName = assertSafeTarget(
    databaseUrl,
    parseProtectedDatabaseUrls(protectedDatabaseUrls),
    testServerIdentifier,
    parseProtectedServerIdentifiers(protectedServerIdentifiers),
  );
  const sequelize = new Sequelize(databaseUrl, {
    dialect: "postgres",
    logging: false,
    pool: { max: 4, min: 0, acquire: 15_000 },
    hooks: {
      afterConnect: async (connection: unknown) => {
        if (
          typeof connection !== "object" ||
          connection === null ||
          !("query" in connection) ||
          typeof connection.query !== "function"
        ) {
          throw new Error(
            "Cannot verify PostgreSQL server identity on the test connection.",
          );
        }
        const client = connection as PostgreSqlConnection;
        const result = await client.query(
          "SELECT system_identifier::text FROM pg_control_system()",
        );
        assert.equal(
          result.rows[0]?.system_identifier,
          testServerIdentifier,
          "Connected PostgreSQL server does not match the explicitly configured test server identifier.",
        );
      },
    },
  });
  try {
    const [rows] = await sequelize.query(
      "SELECT current_database() AS database_name",
    );
    assert.equal(
      (rows[0] as { database_name: string }).database_name,
      databaseName,
      "Connected database must match the explicitly configured test URL.",
    );
    return { sequelize, databaseName };
  } catch (error) {
    await sequelize.close();
    throw error;
  }
}

async function query(
  sequelize: Sequelize,
  transaction: Transaction,
  sql: string,
  bind: Record<string, unknown> = {},
): Promise<unknown[]> {
  const [rows] = await sequelize.query(sql, { bind, transaction });
  return rows as unknown[];
}

async function createFixture(sequelize: Sequelize): Promise<Fixture> {
  const fixture = {
    locationId: randomUUID(),
    categoryId: randomUUID(),
    vehicleTypeId: randomUUID(),
    crewTypeId: randomUUID(),
  };
  await sequelize.transaction(async (transaction) => {
    await query(
      sequelize,
      transaction,
      `INSERT INTO locations (id, name, province, regency, is_active)
       VALUES ($id, $name, 'Test Province', 'Test Regency', true)`,
      { id: fixture.locationId, name: `oc-test-${fixture.locationId}` },
    );
    await query(
      sequelize,
      transaction,
      `INSERT INTO vehicle_categories (id, name, slug, is_active)
       VALUES ($id, $name, $slug, true)`,
      {
        id: fixture.categoryId,
        name: `OC test ${fixture.categoryId}`,
        slug: `oc-test-${fixture.categoryId}`,
      },
    );
    await query(
      sequelize,
      transaction,
      `INSERT INTO vehicle_types
         (id, category_id, name, slug, seat_capacity, is_active)
       VALUES ($id, $categoryId, $name, $slug, 1, true)`,
      {
        id: fixture.vehicleTypeId,
        categoryId: fixture.categoryId,
        name: `OC test ${fixture.vehicleTypeId}`,
        slug: `oc-test-${fixture.vehicleTypeId}`,
      },
    );
    await query(
      sequelize,
      transaction,
      `INSERT INTO crew_types (id, code, name, is_active)
       VALUES ($id, $code, 'OC test crew', true)`,
      {
        id: fixture.crewTypeId,
        code: `oc-test-${fixture.crewTypeId}`,
      },
    );
  });
  return fixture;
}

async function cleanupFixture(
  sequelize: Sequelize,
  fixture: Fixture,
  createdParkingRateIds: readonly string[] = [],
): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    for (const id of createdParkingRateIds) {
      await query(
        sequelize,
        transaction,
        "DELETE FROM parking_rates WHERE id = $id",
        { id },
      );
    }
    await query(
      sequelize,
      transaction,
      "DELETE FROM vehicle_toll_class_mappings WHERE vehicle_type_id = $id",
      { id: fixture.vehicleTypeId },
    );
    await query(
      sequelize,
      transaction,
      "DELETE FROM vehicle_operational_settings WHERE vehicle_type_id = $id",
      { id: fixture.vehicleTypeId },
    );
    await query(
      sequelize,
      transaction,
      "DELETE FROM crew_allowance_rates WHERE crew_type_id = $id",
      { id: fixture.crewTypeId },
    );
    await query(
      sequelize,
      transaction,
      "DELETE FROM vehicle_types WHERE id = $id",
      { id: fixture.vehicleTypeId },
    );
    await query(
      sequelize,
      transaction,
      "DELETE FROM crew_types WHERE id = $id",
      { id: fixture.crewTypeId },
    );
    await query(
      sequelize,
      transaction,
      "DELETE FROM vehicle_categories WHERE id = $id",
      { id: fixture.categoryId },
    );
    await query(
      sequelize,
      transaction,
      "DELETE FROM locations WHERE id = $id",
      { id: fixture.locationId },
    );
  });
}

async function insertParkingRate(
  sequelize: Sequelize,
  transaction: Transaction,
  input: {
    id: string;
    locationId: string | null;
    categoryId: string | null;
    chargingType: "per_visit" | "per_day";
    effectiveFrom: string;
    effectiveTo: string | null;
    isActive: boolean;
  },
): Promise<void> {
  await query(
    sequelize,
    transaction,
    `INSERT INTO parking_rates
       (id, location_id, name, vehicle_category_id, price, charging_type,
        effective_from, effective_to, is_active)
     VALUES
       ($id, $locationId, 'OC test rate', $categoryId, 100.00, $chargingType,
        $effectiveFrom, $effectiveTo, $isActive)`,
    {
      id: input.id,
      locationId: input.locationId,
      categoryId: input.categoryId,
      chargingType: input.chargingType,
      effectiveFrom: input.effectiveFrom,
      effectiveTo: input.effectiveTo,
      isActive: input.isActive,
    },
  );
}

function postgresErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const record = error as Record<string, unknown>;
  for (const key of ["original", "parent"]) {
    const nested = record[key];
    if (typeof nested === "object" && nested !== null) {
      const code = (nested as Record<string, unknown>).code;
      if (typeof code === "string") return code;
    }
  }
  const directCode = record.code;
  return typeof directCode === "string" ? directCode : undefined;
}

async function expectDatabaseError(
  sequelize: Sequelize,
  outer: Transaction,
  sql: string,
  bind: Record<string, unknown>,
  expectedCode: string,
): Promise<void> {
  await assert.rejects(
    sequelize.transaction({ transaction: outer }, (savepoint) =>
      query(sequelize, savepoint, sql, bind),
    ),
    (error: unknown) => {
      assert.equal(postgresErrorCode(error), expectedCode);
      return true;
    },
  );
}

async function waitForParkingExclusionWait(sequelize: Sequelize): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const [rows] = await sequelize.query(
      `SELECT count(*)::int AS waiting_count
       FROM pg_stat_activity
       WHERE datname = current_database()
         AND pid <> pg_backend_pid()
         AND state = 'active'
         AND wait_event_type = 'Lock'
         AND query ILIKE '%INSERT INTO parking_rates%'`,
    );
    if (Number((rows[0] as { waiting_count: number }).waiting_count) > 0) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(
    "Second parking insert did not wait on PostgreSQL's exclusion constraint.",
  );
}

test(
  "PostgreSQL enforces Operational Cost exclusions, uniqueness, FK, and rollback",
  { skip: skipReason },
  async () => {
    const { sequelize } = await openVerifiedDatabase();
    let fixture: Fixture | undefined;
    try {
      fixture = await createFixture(sequelize);
      const testFixture = fixture;
      const rollbackSignal = new Error("test transaction rollback");
      let outerRollbackObserved = false;
      try {
        await sequelize.transaction(async (outer) => {
          const dateRange = {
            effectiveFrom: "2026-01-01",
            effectiveTo: "2026-01-31",
          };
          const parkingScopes = [
            {
              locationId: testFixture.locationId,
              categoryId: testFixture.categoryId,
            },
            { locationId: testFixture.locationId, categoryId: null },
            { locationId: null, categoryId: testFixture.categoryId },
            { locationId: null, categoryId: null },
          ] as const;

          for (const scope of parkingScopes) {
            const id = randomUUID();
            await insertParkingRate(sequelize, outer, {
              id,
              ...scope,
              chargingType: "per_visit",
              ...dateRange,
              isActive: true,
            });
          }

          for (let index = 0; index < parkingScopes.length; index += 1) {
            const scope = parkingScopes[index];
            await expectDatabaseError(
              sequelize,
              outer,
              `INSERT INTO parking_rates
                 (id, location_id, name, vehicle_category_id, price,
                  charging_type, effective_from, effective_to, is_active)
               VALUES
                 ($id, $locationId, 'overlap', $categoryId, 100.00,
                  'per_visit', '2026-01-31', '2026-02-28', true)`,
              {
                id: randomUUID(),
                locationId: scope.locationId,
                categoryId: scope.categoryId,
              },
              "23P01",
            );
          }

          const inactiveParkingId = randomUUID();
          await insertParkingRate(sequelize, outer, {
            id: inactiveParkingId,
            locationId: testFixture.locationId,
            categoryId: testFixture.categoryId,
            chargingType: "per_day",
            ...dateRange,
            isActive: false,
          });
          await insertParkingRate(sequelize, outer, {
            id: randomUUID(),
            locationId: testFixture.locationId,
            categoryId: testFixture.categoryId,
            chargingType: "per_day",
            ...dateRange,
            isActive: true,
          });

          const unboundedId = randomUUID();
          await insertParkingRate(sequelize, outer, {
            id: unboundedId,
            locationId: null,
            categoryId: null,
            chargingType: "per_day",
            effectiveFrom: "2026-03-01",
            effectiveTo: null,
            isActive: true,
          });
          await expectDatabaseError(
            sequelize,
            outer,
            `INSERT INTO parking_rates
               (id, location_id, name, vehicle_category_id, price,
                charging_type, effective_from, effective_to, is_active)
             VALUES
               ($id, NULL, 'unbounded overlap', NULL, 100.00,
                'per_day', '2099-01-01', '2099-01-31', true)`,
            { id: randomUUID() },
            "23P01",
          );

          await query(
            sequelize,
            outer,
            `INSERT INTO fuel_prices
               (id, fuel_type, price_per_liter, effective_from, effective_to, is_active)
             VALUES ($id, 'Solar', 7000.00, '2026-01-01', '2026-01-31', true)`,
            { id: randomUUID() },
          );
          await expectDatabaseError(
            sequelize,
            outer,
            `INSERT INTO fuel_prices
               (id, fuel_type, price_per_liter, effective_from, effective_to, is_active)
             VALUES ($id, 'Solar', 7100.00, '2026-01-31', '2026-02-28', true)`,
            { id: randomUUID() },
            "23P01",
          );

          const categoryAllowanceId = randomUUID();
          await query(
            sequelize,
            outer,
            `INSERT INTO crew_allowance_rates
               (id, crew_type_id, vehicle_category_id, daily_rate,
                effective_from, effective_to, is_active)
             VALUES
               ($id, $crewTypeId, $categoryId, 200000.00,
                '2026-01-01', '2026-01-31', true)`,
            {
              id: categoryAllowanceId,
              crewTypeId: testFixture.crewTypeId,
              categoryId: testFixture.categoryId,
            },
          );
          await expectDatabaseError(
            sequelize,
            outer,
            `INSERT INTO crew_allowance_rates
               (id, crew_type_id, vehicle_category_id, daily_rate,
                effective_from, effective_to, is_active)
             VALUES
               ($id, $crewTypeId, $categoryId, 210000.00,
                '2026-01-31', '2026-02-28', true)`,
            {
              id: randomUUID(),
              crewTypeId: testFixture.crewTypeId,
              categoryId: testFixture.categoryId,
            },
            "23P01",
          );
          await query(
            sequelize,
            outer,
            `INSERT INTO crew_allowance_rates
               (id, crew_type_id, vehicle_category_id, daily_rate,
                effective_from, effective_to, is_active)
             VALUES
               ($id, $crewTypeId, NULL, 200000.00,
                '2026-01-01', '2026-01-31', true)`,
            { id: randomUUID(), crewTypeId: testFixture.crewTypeId },
          );

          const archivedMappingId = randomUUID();
          await query(
            sequelize,
            outer,
            `INSERT INTO vehicle_toll_class_mappings
               (id, vehicle_type_id, vehicle_class, is_active)
             VALUES ($id, $vehicleTypeId, 'I', false)`,
            { id: archivedMappingId, vehicleTypeId: testFixture.vehicleTypeId },
          );
          await query(
            sequelize,
            outer,
            `UPDATE vehicle_toll_class_mappings
             SET is_active = true
             WHERE id = $id AND is_active = false`,
            { id: archivedMappingId },
          );
          await query(
            sequelize,
            outer,
            `INSERT INTO vehicle_toll_class_mappings
               (id, vehicle_type_id, vehicle_class, is_active)
             VALUES ($id, $vehicleTypeId, 'II', false)`,
            { id: randomUUID(), vehicleTypeId: testFixture.vehicleTypeId },
          );
          await expectDatabaseError(
            sequelize,
            outer,
            `INSERT INTO vehicle_toll_class_mappings
               (id, vehicle_type_id, vehicle_class, is_active)
             VALUES ($id, $vehicleTypeId, 'II', true)`,
            { id: randomUUID(), vehicleTypeId: testFixture.vehicleTypeId },
            "23505",
          );
          await expectDatabaseError(
            sequelize,
            outer,
            "DELETE FROM vehicle_types WHERE id = $id",
            { id: testFixture.vehicleTypeId },
            "23503",
          );

          const rolledBackCrewId = randomUUID();
          const rolledBackCrewCode = `oc-rollback-${rolledBackCrewId}`;
          await assert.rejects(
            sequelize.transaction({ transaction: outer }, async (savepoint) => {
              await query(
                sequelize,
                savepoint,
                `INSERT INTO crew_types (id, code, name, is_active)
                 VALUES ($id, $code, 'Rollback probe', true)`,
                { id: rolledBackCrewId, code: rolledBackCrewCode },
              );
              throw new Error("rollback probe");
            }),
            /rollback probe/,
          );
          const rollbackRows = await query(
            sequelize,
            outer,
            "SELECT id FROM crew_types WHERE id = $id",
            { id: rolledBackCrewId },
          );
          assert.equal(rollbackRows.length, 0);

          throw rollbackSignal;
        });
      } catch (error) {
        if (error === rollbackSignal) {
          outerRollbackObserved = true;
        } else {
          throw error;
        }
      }
      assert.equal(outerRollbackObserved, true);
    } finally {
      try {
        if (fixture) await cleanupFixture(sequelize, fixture);
      } finally {
        await sequelize.close();
      }
    }
  },
);

test(
  "PostgreSQL rejects concurrent overlapping parking inserts",
  { skip: skipReason },
  async () => {
    const { sequelize } = await openVerifiedDatabase();
    let fixture: Fixture | undefined;
    const insertedIds = new Set<string>();
    let releaseFirstInsert: (() => void) | undefined;
    let firstInsertCompleted: (() => void) | undefined;
    let secondInsertStarted: (() => void) | undefined;
    const releaseFirst = new Promise<void>((resolve) => {
      releaseFirstInsert = resolve;
    });
    const firstInserted = new Promise<void>((resolve) => {
      firstInsertCompleted = resolve;
    });
    const secondStarted = new Promise<void>((resolve) => {
      secondInsertStarted = resolve;
    });
    let firstTransaction: Promise<string> | undefined;
    let secondTransaction: Promise<string> | undefined;

    try {
      fixture = await createFixture(sequelize);
      const testFixture = fixture;
      const firstId = randomUUID();
      const secondId = randomUUID();
      firstTransaction = sequelize.transaction(async (transaction) => {
        await insertParkingRate(sequelize, transaction, {
          id: firstId,
          locationId: testFixture.locationId,
          categoryId: testFixture.categoryId,
          chargingType: "per_visit",
          effectiveFrom: "2026-05-01",
          effectiveTo: "2026-05-31",
          isActive: true,
        });
        insertedIds.add(firstId);
        firstInsertCompleted?.();
        await releaseFirst;
        return firstId;
      });
      await Promise.race([
        firstInserted,
        firstTransaction.then(() => {
          throw new Error("First parking transaction completed before the barrier.");
        }),
      ]);
      secondTransaction = sequelize.transaction(async (transaction) => {
        secondInsertStarted?.();
        await insertParkingRate(sequelize, transaction, {
          id: secondId,
          locationId: testFixture.locationId,
          categoryId: testFixture.categoryId,
          chargingType: "per_visit",
          effectiveFrom: "2026-05-31",
          effectiveTo: "2026-06-30",
          isActive: true,
        });
        insertedIds.add(secondId);
        return secondId;
      });
      await secondStarted;
      await waitForParkingExclusionWait(sequelize);
      releaseFirstInsert?.();

      const results = await Promise.allSettled([
        firstTransaction,
        secondTransaction,
      ]);
      const fulfilled = results.filter(
        (result): result is PromiseFulfilledResult<string> =>
          result.status === "fulfilled",
      );
      const rejected = results.filter(
        (result): result is PromiseRejectedResult =>
          result.status === "rejected",
      );
      assert.equal(fulfilled.length, 1);
      assert.equal(rejected.length, 1);
      assert.equal(postgresErrorCode(rejected[0].reason), "23P01");
    } finally {
      releaseFirstInsert?.();
      if (firstTransaction || secondTransaction) {
        await Promise.allSettled(
          [firstTransaction, secondTransaction].filter(
            (promise): promise is Promise<string> => promise !== undefined,
          ),
        );
      }
      try {
        if (fixture) {
          await cleanupFixture(sequelize, fixture, [...insertedIds]);
        }
      } finally {
        await sequelize.close();
      }
    }
  },
);
