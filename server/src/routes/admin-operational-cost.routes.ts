import { Router } from "express";
import { env } from "../config/env.js";
import { createAdminOperationalCostControllers } from "../controllers/operational-cost.controller.js";
import { createAuthenticateMiddleware } from "../middlewares/authenticate.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";
import { SequelizeAuthPersistence } from "../repositories/auth.persistence.js";
import { SequelizeOperationalCostPersistence } from "../repositories/operational-cost.persistence.js";
import { OperationalCostService } from "../services/operational-cost.service.js";

export const adminOperationalCostRouter = Router();

const authentication = createAuthenticateMiddleware(
  new SequelizeAuthPersistence(),
  env.jwtAccessSecret,
);
const service = new OperationalCostService(
  new SequelizeOperationalCostPersistence(),
);
const controllers = createAdminOperationalCostControllers(service);

adminOperationalCostRouter.use(authentication, authorize("admin"));

adminOperationalCostRouter.get(
  "/vehicle-operational-settings",
  controllers.listVehicleSettings,
);
adminOperationalCostRouter.get(
  "/vehicle-operational-settings/:id",
  controllers.getVehicleSetting,
);
adminOperationalCostRouter.post(
  "/vehicle-operational-settings",
  controllers.createVehicleSetting,
);
adminOperationalCostRouter.patch(
  "/vehicle-operational-settings/:id",
  controllers.updateVehicleSetting,
);
adminOperationalCostRouter.delete(
  "/vehicle-operational-settings/:id",
  controllers.archiveVehicleSetting,
);

adminOperationalCostRouter.get("/fuel-prices", controllers.listFuelPrices);
adminOperationalCostRouter.get("/fuel-prices/:id", controllers.getFuelPrice);
adminOperationalCostRouter.post("/fuel-prices", controllers.createFuelPrice);
adminOperationalCostRouter.patch("/fuel-prices/:id", controllers.updateFuelPrice);
adminOperationalCostRouter.delete("/fuel-prices/:id", controllers.archiveFuelPrice);

adminOperationalCostRouter.get("/parking-rates", controllers.listParkingRates);
adminOperationalCostRouter.get("/parking-rates/:id", controllers.getParkingRate);
adminOperationalCostRouter.post("/parking-rates", controllers.createParkingRate);
adminOperationalCostRouter.patch("/parking-rates/:id", controllers.updateParkingRate);
adminOperationalCostRouter.delete("/parking-rates/:id", controllers.archiveParkingRate);

adminOperationalCostRouter.get("/crew-types", controllers.listCrewTypes);
adminOperationalCostRouter.get("/crew-types/:id", controllers.getCrewType);
adminOperationalCostRouter.post("/crew-types", controllers.createCrewType);
adminOperationalCostRouter.patch("/crew-types/:id", controllers.updateCrewType);
adminOperationalCostRouter.delete("/crew-types/:id", controllers.archiveCrewType);

adminOperationalCostRouter.get(
  "/crew-allowance-rates",
  controllers.listCrewAllowanceRates,
);
adminOperationalCostRouter.get(
  "/crew-allowance-rates/:id",
  controllers.getCrewAllowanceRate,
);
adminOperationalCostRouter.post(
  "/crew-allowance-rates",
  controllers.createCrewAllowanceRate,
);
adminOperationalCostRouter.patch(
  "/crew-allowance-rates/:id",
  controllers.updateCrewAllowanceRate,
);
adminOperationalCostRouter.delete(
  "/crew-allowance-rates/:id",
  controllers.archiveCrewAllowanceRate,
);

adminOperationalCostRouter.get(
  "/operational-cost-settings",
  controllers.listOperationalCostSettings,
);
adminOperationalCostRouter.get(
  "/operational-cost-settings/:id",
  controllers.getOperationalCostSetting,
);
adminOperationalCostRouter.patch(
  "/operational-cost-settings/:id",
  controllers.updateOperationalCostSetting,
);

adminOperationalCostRouter.get(
  "/vehicle-toll-class-mappings",
  controllers.listVehicleTollClassMappings,
);
adminOperationalCostRouter.get(
  "/vehicle-toll-class-mappings/:id",
  controllers.getVehicleTollClassMapping,
);
adminOperationalCostRouter.post(
  "/vehicle-toll-class-mappings",
  controllers.createVehicleTollClassMapping,
);
adminOperationalCostRouter.patch(
  "/vehicle-toll-class-mappings/:id",
  controllers.updateVehicleTollClassMapping,
);
adminOperationalCostRouter.delete(
  "/vehicle-toll-class-mappings/:id",
  controllers.archiveVehicleTollClassMapping,
);
