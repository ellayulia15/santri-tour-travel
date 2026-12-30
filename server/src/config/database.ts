import { Sequelize } from "sequelize";
import { initializeLocationRouteTollModels } from "../models/location-route-toll.models.js";
import { initializeOperationalCostModels } from "../models/operational-cost.models.js";
import { initializeUserAuthModels } from "../models/user-auth.models.js";
import { initializeVehicleMasterModels } from "../models/vehicle-master.models.js";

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

export function getSequelize(): Sequelize {
  if (sequelize) {
    return sequelize;
  }

  const isProduction = process.env.NODE_ENV === "production";

  const instance = new Sequelize(getDatabaseUrl(), {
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

  initializeUserAuthModels(instance);
  initializeVehicleMasterModels(instance);
  initializeLocationRouteTollModels(instance);
  initializeOperationalCostModels(instance);
  sequelize = instance;
  return sequelize;
}

export async function checkDatabaseConnection(): Promise<void> {
  await getSequelize().authenticate();
}
