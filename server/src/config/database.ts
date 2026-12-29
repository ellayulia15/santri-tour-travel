import { Sequelize } from "sequelize";

let sequelize: Sequelize | undefined;

function getDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
  }

  const url = new URL(databaseUrl);
  const sslMode = url.searchParams.get("sslmode")?.toLowerCase();

  // The pg URL parser can override Sequelize's SSL options from sslmode.
  if (sslMode !== "verify-ca" && sslMode !== "verify-full") {
    url.searchParams.delete("sslmode");
  }

  return url.toString();
}

function getSequelize(): Sequelize {
  if (sequelize) {
    return sequelize;
  }

  const isProduction = process.env.NODE_ENV === "production";

  sequelize = new Sequelize(getDatabaseUrl(), {
    dialect: "postgres",
    dialectOptions: {
      ssl: {
        require: true,
        rejectUnauthorized: false,
      },
    },
    logging: false,
    pool: {
      max: isProduction ? 10 : 5,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  });

  return sequelize;
}

export async function checkDatabaseConnection(): Promise<void> {
  await getSequelize().authenticate();
}
