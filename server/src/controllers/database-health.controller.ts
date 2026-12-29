import type { Request, Response } from "express";
import { checkDatabaseConnection } from "../config/database.js";

export async function getDatabaseHealth(
  _request: Request,
  response: Response,
): Promise<void> {
  try {
    await checkDatabaseConnection();
    response.status(200).json({
      status: "success",
      message: "Database connection is healthy",
    });
  } catch {
    console.error("Database health check failed");
    response.status(503).json({
      status: "error",
      message: "Database connection unavailable",
    });
  }
}
