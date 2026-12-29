import type {
  NextFunction,
  Request,
  RequestHandler,
  Response,
} from "express";
import { LocationRouteTollService } from "../services/location-route-toll.service.js";
import {
  parseLocationBody,
  parseLocationListQuery,
  parseManualRouteBody,
  parsePageQuery,
  parseRouteListQuery,
  parseTollRateBody,
  parseTollRouteBody,
  parseTollRouteListQuery,
  parseTollSegmentBody,
  parseUuidParam,
} from "../utils/location-route-validation.js";

type AsyncController = (
  request: Request,
  response: Response,
) => Promise<void>;

function asyncController(controller: AsyncController): RequestHandler {
  return (
    request: Request,
    response: Response,
    next: NextFunction,
  ): void => {
    void controller(request, response).catch(next);
  };
}

function respondWithValidationErrors(
  response: Response,
  errors: string[],
): void {
  response.status(400).json({
    status: "error",
    message: "Request validation failed.",
    errors,
  });
}

function readUuidParam(
  request: Request,
  name: string,
  response: Response,
): string | undefined {
  const parsed = parseUuidParam(request.params[name], name);
  if (!parsed.success) {
    respondWithValidationErrors(response, parsed.errors);
    return undefined;
  }
  return parsed.value;
}

export function createPublicLocationRouteControllers(
  service: LocationRouteTollService,
) {
  return {
    listLocations: asyncController(async (request, response) => {
      const parsed = parseLocationListQuery(request.query);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(200)
        .json({ status: "success", data: await service.listPublicLocations(parsed.value) });
    }),

    getLocation: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      response
        .status(200)
        .json({ status: "success", data: await service.getPublicLocation(id) });
    }),

    listRoutes: asyncController(async (request, response) => {
      const parsed = parseRouteListQuery(request.query);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(200)
        .json({ status: "success", data: await service.listPublicRoutes(parsed.value) });
    }),

    getRoute: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      response
        .status(200)
        .json({ status: "success", data: await service.getPublicRoute(id) });
    }),
  };
}

export function createAdminLocationRouteControllers(
  service: LocationRouteTollService,
) {
  return {
    listLocations: asyncController(async (request, response) => {
      const parsed = parseLocationListQuery(request.query, true);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(200)
        .json({ status: "success", data: await service.listAdminLocations(parsed.value) });
    }),

    getLocation: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      response
        .status(200)
        .json({ status: "success", data: await service.getAdminLocation(id) });
    }),

    createLocation: asyncController(async (request, response) => {
      const parsed = parseLocationBody(request.body);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(201)
        .json({ status: "success", data: await service.createLocation(parsed.value) });
    }),

    updateLocation: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      const parsed = parseLocationBody(request.body, true);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(200)
        .json({ status: "success", data: await service.updateLocation(id, parsed.value) });
    }),

    archiveLocation: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      await service.archiveLocation(id);
      response.status(200).json({ status: "success", message: "Location archived." });
    }),

    listRoutes: asyncController(async (request, response) => {
      const parsed = parseRouteListQuery(request.query, true);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(200)
        .json({ status: "success", data: await service.listAdminRoutes(parsed.value) });
    }),

    getRoute: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      response
        .status(200)
        .json({ status: "success", data: await service.getAdminRoute(id) });
    }),

    createRoute: asyncController(async (request, response) => {
      const parsed = parseManualRouteBody(request.body);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(201)
        .json({ status: "success", data: await service.createManualRoute(parsed.value) });
    }),

    updateRoute: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      const parsed = parseManualRouteBody(request.body, true);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(200)
        .json({ status: "success", data: await service.updateManualRoute(id, parsed.value) });
    }),

    archiveRoute: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      await service.archiveManualRoute(id);
      response.status(200).json({ status: "success", message: "Route archived." });
    }),

    listTollRoutes: asyncController(async (request, response) => {
      const parsed = parseTollRouteListQuery(request.query);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(200)
        .json({ status: "success", data: await service.listTollRoutes(parsed.value) });
    }),

    getTollRoute: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      response
        .status(200)
        .json({ status: "success", data: await service.getTollRoute(id) });
    }),

    createTollRoute: asyncController(async (request, response) => {
      const parsed = parseTollRouteBody(request.body);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(201)
        .json({ status: "success", data: await service.createTollRoute(parsed.value) });
    }),

    updateTollRoute: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      const parsed = parseTollRouteBody(request.body, true);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(200)
        .json({ status: "success", data: await service.updateTollRoute(id, parsed.value) });
    }),

    archiveTollRoute: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      await service.archiveTollRoute(id);
      response.status(200).json({ status: "success", message: "Toll route archived." });
    }),

    listTollSegments: asyncController(async (request, response) => {
      const routeId = readUuidParam(request, "routeId", response);
      if (!routeId) return;
      const parsed = parsePageQuery(request.query);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(200)
        .json({ status: "success", data: await service.listTollSegments(routeId, parsed.value) });
    }),

    createTollSegment: asyncController(async (request, response) => {
      const routeId = readUuidParam(request, "routeId", response);
      if (!routeId) return;
      const parsed = parseTollSegmentBody(request.body);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(201)
        .json({ status: "success", data: await service.createTollSegment(routeId, parsed.value) });
    }),

    updateTollSegment: asyncController(async (request, response) => {
      const id = readUuidParam(request, "segmentId", response);
      if (!id) return;
      const parsed = parseTollSegmentBody(request.body, true);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(200)
        .json({ status: "success", data: await service.updateTollSegment(id, parsed.value) });
    }),

    createTollRate: asyncController(async (request, response) => {
      const segmentId = readUuidParam(request, "segmentId", response);
      if (!segmentId) return;
      const parsed = parseTollRateBody(request.body);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(201)
        .json({ status: "success", data: await service.createTollRate(segmentId, parsed.value) });
    }),

    updateTollRate: asyncController(async (request, response) => {
      const id = readUuidParam(request, "rateId", response);
      if (!id) return;
      const parsed = parseTollRateBody(request.body, true);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      response
        .status(200)
        .json({ status: "success", data: await service.updateTollRate(id, parsed.value) });
    }),
  };
}
