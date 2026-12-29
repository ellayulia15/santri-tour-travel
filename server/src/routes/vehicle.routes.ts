import { Router } from "express";
import { createPublicVehicleControllers } from "../controllers/vehicle.controller.js";
import { SequelizeVehiclePersistence } from "../repositories/vehicle.persistence.js";
import { VehicleService } from "../services/vehicle.service.js";

export const vehicleRouter = Router();

const service = new VehicleService(new SequelizeVehiclePersistence());
const controllers = createPublicVehicleControllers(service);

vehicleRouter.get("/categories", controllers.listCategories);
vehicleRouter.get("/types", controllers.listVehicleTypes);
vehicleRouter.get("/", controllers.listVehicles);
