"use strict";

require("dotenv").config();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to run Sequelize CLI");
}

const parsedUrl = new URL(databaseUrl);
const sslMode = parsedUrl.searchParams.get("sslmode")?.toLowerCase();
if (sslMode !== "verify-ca" && sslMode !== "verify-full") {
  parsedUrl.searchParams.delete("sslmode");
}

const shared = {
  url: parsedUrl.toString(),
  dialect: "postgres",
  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: false,
    },
  },
  logging: false,
};

module.exports = {
  development: {
    ...shared,
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  },
  production: {
    ...shared,
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  },
};
