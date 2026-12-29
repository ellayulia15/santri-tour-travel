import { Router } from "express";
import { getDatabaseHealth } from "../controllers/database-health.controller.js";
import { getHealth } from "../controllers/health.controller.js";
import { authRouter } from "./auth.routes.js";
import { adminVehicleRouter } from "./admin-vehicle.routes.js";
import { vehicleRouter } from "./vehicle.routes.js";

export const apiRouter = Router();

apiRouter.get("/health", getHealth);
apiRouter.get("/health/db", getDatabaseHealth);
apiRouter.use("/auth", authRouter);
apiRouter.use("/vehicles", vehicleRouter);
apiRouter.use("/admin", adminVehicleRouter);
