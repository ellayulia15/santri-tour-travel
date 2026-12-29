import { Router } from "express";
import { env } from "../config/env.js";
import { createAdminVehicleControllers } from "../controllers/vehicle.controller.js";
import { createAuthenticateMiddleware } from "../middlewares/authenticate.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";
import { SequelizeAuthPersistence } from "../repositories/auth.persistence.js";
import { SequelizeVehiclePersistence } from "../repositories/vehicle.persistence.js";
import { VehicleService } from "../services/vehicle.service.js";

export const adminVehicleRouter = Router();

const authentication = createAuthenticateMiddleware(
  new SequelizeAuthPersistence(),
  env.jwtAccessSecret,
);
const service = new VehicleService(new SequelizeVehiclePersistence());
const controllers = createAdminVehicleControllers(service);

adminVehicleRouter.use(authentication, authorize("admin"));

adminVehicleRouter.post("/vehicles/categories", controllers.createCategory);
adminVehicleRouter.patch(
  "/vehicles/categories/:id",
  controllers.updateCategory,
);
adminVehicleRouter.delete(
  "/vehicles/categories/:id",
  controllers.archiveCategory,
);

adminVehicleRouter.post("/vehicles/types", controllers.createVehicleType);
adminVehicleRouter.patch(
  "/vehicles/types/:id",
  controllers.updateVehicleType,
);
adminVehicleRouter.delete(
  "/vehicles/types/:id",
  controllers.archiveVehicleType,
);

adminVehicleRouter.post("/vehicles", controllers.createVehicle);
adminVehicleRouter.patch("/vehicles/:id", controllers.updateVehicle);
adminVehicleRouter.delete("/vehicles/:id", controllers.archiveVehicle);

adminVehicleRouter.post(
  "/vehicle-types/:typeId/rates",
  controllers.createVehicleRate,
);
adminVehicleRouter.patch(
  "/vehicle-rates/:rateId",
  controllers.updateVehicleRate,
);
adminVehicleRouter.delete(
  "/vehicle-rates/:rateId",
  controllers.archiveVehicleRate,
);
