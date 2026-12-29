import type {
  NextFunction,
  Request,
  RequestHandler,
  Response,
} from "express";
import { VehicleService } from "../services/vehicle.service.js";
import {
  isUuid,
  parseCategoryListQuery,
  parseVehicleBody,
  parseVehicleCategoryBody,
  parseVehicleListQuery,
  parseVehicleRateBody,
  parseVehicleTypeBody,
  parseVehicleTypeListQuery,
} from "../utils/vehicle-validation.js";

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
  const value = request.params[name];
  if (!isUuid(value)) {
    respondWithValidationErrors(response, [`${name} must be a valid UUID.`]);
    return undefined;
  }
  return value.toLowerCase();
}

export function createPublicVehicleControllers(service: VehicleService) {
  return {
    listCategories: asyncController(async (request, response) => {
      const parsed = parseCategoryListQuery(request.query);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      const result = await service.listPublicCategories(parsed.value);
      response.status(200).json({ status: "success", data: result });
    }),

    listVehicleTypes: asyncController(async (request, response) => {
      const parsed = parseVehicleTypeListQuery(request.query);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      const result = await service.listPublicVehicleTypes(parsed.value);
      response.status(200).json({ status: "success", data: result });
    }),

    listVehicles: asyncController(async (request, response) => {
      const parsed = parseVehicleListQuery(request.query);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      const result = await service.listPublicVehicles(parsed.value);
      response.status(200).json({ status: "success", data: result });
    }),
  };
}

export function createAdminVehicleControllers(service: VehicleService) {
  return {
    createCategory: asyncController(async (request, response) => {
      const parsed = parseVehicleCategoryBody(request.body);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      const result = await service.createCategory(parsed.value);
      response.status(201).json({ status: "success", data: result });
    }),

    updateCategory: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      const parsed = parseVehicleCategoryBody(request.body, true);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      const result = await service.updateCategory(id, parsed.value);
      response.status(200).json({ status: "success", data: result });
    }),

    archiveCategory: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      await service.archiveCategory(id);
      response.status(200).json({
        status: "success",
        message: "Vehicle category archived.",
      });
    }),

    createVehicleType: asyncController(async (request, response) => {
      const parsed = parseVehicleTypeBody(request.body);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      const result = await service.createVehicleType(parsed.value);
      response.status(201).json({ status: "success", data: result });
    }),

    updateVehicleType: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      const parsed = parseVehicleTypeBody(request.body, true);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      const result = await service.updateVehicleType(id, parsed.value);
      response.status(200).json({ status: "success", data: result });
    }),

    archiveVehicleType: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      await service.archiveVehicleType(id);
      response.status(200).json({
        status: "success",
        message: "Vehicle type archived.",
      });
    }),

    createVehicle: asyncController(async (request, response) => {
      const parsed = parseVehicleBody(request.body);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      const result = await service.createVehicle(parsed.value);
      response.status(201).json({ status: "success", data: result });
    }),

    updateVehicle: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      const parsed = parseVehicleBody(request.body, true);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      const result = await service.updateVehicle(id, parsed.value);
      response.status(200).json({ status: "success", data: result });
    }),

    archiveVehicle: asyncController(async (request, response) => {
      const id = readUuidParam(request, "id", response);
      if (!id) return;
      await service.archiveVehicle(id);
      response.status(200).json({
        status: "success",
        message: "Vehicle archived.",
      });
    }),

    createVehicleRate: asyncController(async (request, response) => {
      const vehicleTypeId = readUuidParam(request, "typeId", response);
      if (!vehicleTypeId) return;
      const parsed = parseVehicleRateBody(request.body);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      const result = await service.createVehicleRate(
        vehicleTypeId,
        parsed.value,
      );
      response.status(201).json({ status: "success", data: result });
    }),

    updateVehicleRate: asyncController(async (request, response) => {
      const id = readUuidParam(request, "rateId", response);
      if (!id) return;
      const parsed = parseVehicleRateBody(request.body, true);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }
      const result = await service.updateVehicleRate(id, parsed.value);
      response.status(200).json({ status: "success", data: result });
    }),

    archiveVehicleRate: asyncController(async (request, response) => {
      const id = readUuidParam(request, "rateId", response);
      if (!id) return;
      await service.archiveVehicleRate(id);
      response.status(200).json({
        status: "success",
        message: "Vehicle rate archived.",
      });
    }),
  };
}
