import assert from "node:assert/strict";

type PostgreSqlIdentity = {
  system_identifier: string;
  database_name: string;
};

type PostgreSqlConnection = {
  query: (
    sql: string,
  ) => Promise<{ rows: Array<Partial<PostgreSqlIdentity>> }>;
  end: () => Promise<void>;
};

function isPostgreSqlConnection(
  connection: unknown,
): connection is PostgreSqlConnection {
  return (
    typeof connection === "object" &&
    connection !== null &&
    "query" in connection &&
    typeof connection.query === "function" &&
    "end" in connection &&
    typeof connection.end === "function"
  );
}

export function createPostgreSqlConnectionVerifier(
  expectedSystemIdentifier: string,
  expectedDatabaseName: string,
): (connection: unknown) => Promise<void> {
  return async (connection) => {
    if (!isPostgreSqlConnection(connection)) {
      throw new Error(
        "Cannot verify PostgreSQL server and database identity on the test connection.",
      );
    }

    try {
      const result = await connection.query(
        "SELECT (pg_control_system()).system_identifier::text AS system_identifier, current_database() AS database_name",
      );
      assert.equal(
        result.rows[0]?.system_identifier,
        expectedSystemIdentifier,
        "Connected PostgreSQL server does not match the explicitly configured test server identifier.",
      );
      assert.equal(
        result.rows[0]?.database_name,
        expectedDatabaseName,
        "Connected PostgreSQL database does not match the explicitly configured test database.",
      );
    } catch (error) {
      try {
        await connection.end();
      } catch (closeError) {
        throw new AggregateError(
          [error, closeError],
          "PostgreSQL identity verification failed and the connection could not be closed.",
        );
      }
      throw error;
    }
  };
}
