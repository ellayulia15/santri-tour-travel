import { Router } from "express";
import { env } from "../config/env.js";
import { createAdminLocationRouteControllers } from "../controllers/location-route-toll.controller.js";
import { createAuthenticateMiddleware } from "../middlewares/authenticate.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";
import { SequelizeAuthPersistence } from "../repositories/auth.persistence.js";
import { SequelizeLocationRouteTollPersistence } from "../repositories/location-route-toll.persistence.js";
import { LocationRouteTollService } from "../services/location-route-toll.service.js";

export const adminLocationRouteRouter = Router();

const authentication = createAuthenticateMiddleware(
  new SequelizeAuthPersistence(),
  env.jwtAccessSecret,
);
const service = new LocationRouteTollService(
  new SequelizeLocationRouteTollPersistence(),
);
const controllers = createAdminLocationRouteControllers(service);

adminLocationRouteRouter.use(authentication, authorize("admin"));

adminLocationRouteRouter.get("/locations", controllers.listLocations);
adminLocationRouteRouter.get("/locations/:id", controllers.getLocation);
adminLocationRouteRouter.post("/locations", controllers.createLocation);
adminLocationRouteRouter.patch("/locations/:id", controllers.updateLocation);
adminLocationRouteRouter.delete("/locations/:id", controllers.archiveLocation);

adminLocationRouteRouter.get("/routes", controllers.listRoutes);
adminLocationRouteRouter.get("/routes/:id", controllers.getRoute);
adminLocationRouteRouter.post("/routes", controllers.createRoute);
adminLocationRouteRouter.patch("/routes/:id", controllers.updateRoute);
adminLocationRouteRouter.delete("/routes/:id", controllers.archiveRoute);

adminLocationRouteRouter.get("/toll-routes", controllers.listTollRoutes);
adminLocationRouteRouter.get("/toll-routes/:id", controllers.getTollRoute);
adminLocationRouteRouter.post("/toll-routes", controllers.createTollRoute);
adminLocationRouteRouter.patch(
  "/toll-routes/:id",
  controllers.updateTollRoute,
);
adminLocationRouteRouter.delete(
  "/toll-routes/:id",
  controllers.archiveTollRoute,
);
adminLocationRouteRouter.get(
  "/toll-routes/:routeId/segments",
  controllers.listTollSegments,
);
adminLocationRouteRouter.post(
  "/toll-routes/:routeId/segments",
  controllers.createTollSegment,
);
adminLocationRouteRouter.patch(
  "/toll-segments/:segmentId",
  controllers.updateTollSegment,
);
adminLocationRouteRouter.post(
  "/toll-segments/:segmentId/rates",
  controllers.createTollRate,
);
adminLocationRouteRouter.patch(
  "/toll-segment-rates/:rateId",
  controllers.updateTollRate,
);
