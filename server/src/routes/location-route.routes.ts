import { Router } from "express";
import { createPublicLocationRouteControllers } from "../controllers/location-route-toll.controller.js";
import { SequelizeLocationRouteTollPersistence } from "../repositories/location-route-toll.persistence.js";
import { LocationRouteTollService } from "../services/location-route-toll.service.js";

export const locationRouteRouter = Router();

const service = new LocationRouteTollService(
  new SequelizeLocationRouteTollPersistence(),
);
const controllers = createPublicLocationRouteControllers(service);

locationRouteRouter.get("/locations", controllers.listLocations);
locationRouteRouter.get("/locations/:id", controllers.getLocation);
locationRouteRouter.get("/routes", controllers.listRoutes);
locationRouteRouter.get("/routes/:id", controllers.getRoute);
