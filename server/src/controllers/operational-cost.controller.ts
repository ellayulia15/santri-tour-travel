import type {
  NextFunction,
  Request,
  RequestHandler,
  Response,
} from "express";
import { OperationalCostService } from "../services/operational-cost.service.js";
import {
  parseCrewAllowanceRateBody,
  parseCrewAllowanceRateListQuery,
  parseCrewTypeBody,
  parseCrewTypeListQuery,
  parseFuelPriceBody,
  parseFuelPriceListQuery,
  parseOperationalCostSettingListQuery,
  parseOperationalCostSettingPatchBody,
  parseParkingRateBody,
  parseParkingRateListQuery,
  parseVehicleOperationalSettingBody,
  parseVehicleOperationalSettingListQuery,
  parseVehicleTollClassMappingBody,
  parseVehicleTollClassMappingListQuery,
} from "../utils/operational-cost-validation.js";
import { parseUuidParam } from "../utils/location-route-validation.js";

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

function validationError(response: Response, errors: string[]): void {
  response.status(400).json({
    status: "error",
    message: "Request validation failed.",
    errors,
  });
}

function readUuid(
  request: Request,
  name: string,
  response: Response,
): string | undefined {
  const parsed = parseUuidParam(request.params[name], name);
  if (!parsed.success) {
    validationError(response, parsed.errors);
    return undefined;
  }
  return parsed.value;
}

export function createAdminOperationalCostControllers(
  service: OperationalCostService,
) {
  return {
    listVehicleSettings: asyncController(async (request, response) => {
      const parsed = parseVehicleOperationalSettingListQuery(request.query);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.listVehicleOperationalSettings(parsed.value),
      });
    }),
    getVehicleSetting: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      response.status(200).json({
        status: "success",
        data: await service.getVehicleOperationalSetting(id),
      });
    }),
    createVehicleSetting: asyncController(async (request, response) => {
      const parsed = parseVehicleOperationalSettingBody(request.body);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(201).json({
        status: "success",
        data: await service.createOrReactivateVehicleOperationalSetting(
          parsed.value,
        ),
      });
    }),
    updateVehicleSetting: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      const parsed = parseVehicleOperationalSettingBody(request.body, true);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.updateVehicleOperationalSetting(id, parsed.value),
      });
    }),
    archiveVehicleSetting: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      await service.archiveVehicleOperationalSetting(id);
      response.status(200).json({
        status: "success",
        message: "Vehicle operational setting archived.",
      });
    }),

    listFuelPrices: asyncController(async (request, response) => {
      const parsed = parseFuelPriceListQuery(request.query);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.listFuelPrices(parsed.value),
      });
    }),
    getFuelPrice: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      response.status(200).json({
        status: "success",
        data: await service.getFuelPrice(id),
      });
    }),
    createFuelPrice: asyncController(async (request, response) => {
      const parsed = parseFuelPriceBody(request.body);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(201).json({
        status: "success",
        data: await service.createFuelPrice(parsed.value),
      });
    }),
    updateFuelPrice: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      const parsed = parseFuelPriceBody(request.body, true);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.updateFuelPrice(id, parsed.value),
      });
    }),
    archiveFuelPrice: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      await service.archiveFuelPrice(id);
      response.status(200).json({
        status: "success",
        message: "Fuel price archived.",
      });
    }),

    listParkingRates: asyncController(async (request, response) => {
      const parsed = parseParkingRateListQuery(request.query);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.listParkingRates(parsed.value),
      });
    }),
    getParkingRate: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      response.status(200).json({
        status: "success",
        data: await service.getParkingRate(id),
      });
    }),
    createParkingRate: asyncController(async (request, response) => {
      const parsed = parseParkingRateBody(request.body);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(201).json({
        status: "success",
        data: await service.createParkingRate(parsed.value),
      });
    }),
    updateParkingRate: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      const parsed = parseParkingRateBody(request.body, true);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.updateParkingRate(id, parsed.value),
      });
    }),
    archiveParkingRate: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      await service.archiveParkingRate(id);
      response.status(200).json({
        status: "success",
        message: "Parking rate archived.",
      });
    }),

    listCrewTypes: asyncController(async (request, response) => {
      const parsed = parseCrewTypeListQuery(request.query);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.listCrewTypes(parsed.value),
      });
    }),
    getCrewType: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      response.status(200).json({
        status: "success",
        data: await service.getCrewType(id),
      });
    }),
    createCrewType: asyncController(async (request, response) => {
      const parsed = parseCrewTypeBody(request.body);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(201).json({
        status: "success",
        data: await service.createCrewType(parsed.value),
      });
    }),
    updateCrewType: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      const parsed = parseCrewTypeBody(request.body, true);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.updateCrewType(id, parsed.value),
      });
    }),
    archiveCrewType: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      await service.archiveCrewType(id);
      response.status(200).json({
        status: "success",
        message: "Crew type archived.",
      });
    }),

    listCrewAllowanceRates: asyncController(async (request, response) => {
      const parsed = parseCrewAllowanceRateListQuery(request.query);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.listCrewAllowanceRates(parsed.value),
      });
    }),
    getCrewAllowanceRate: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      response.status(200).json({
        status: "success",
        data: await service.getCrewAllowanceRate(id),
      });
    }),
    createCrewAllowanceRate: asyncController(async (request, response) => {
      const parsed = parseCrewAllowanceRateBody(request.body);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(201).json({
        status: "success",
        data: await service.createCrewAllowanceRate(parsed.value),
      });
    }),
    updateCrewAllowanceRate: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      const parsed = parseCrewAllowanceRateBody(request.body, true);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.updateCrewAllowanceRate(id, parsed.value),
      });
    }),
    archiveCrewAllowanceRate: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      await service.archiveCrewAllowanceRate(id);
      response.status(200).json({
        status: "success",
        message: "Crew allowance rate archived.",
      });
    }),

    listOperationalCostSettings: asyncController(async (request, response) => {
      const parsed = parseOperationalCostSettingListQuery(request.query);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.listOperationalCostSettings(parsed.value),
      });
    }),
    getOperationalCostSetting: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      response.status(200).json({
        status: "success",
        data: await service.getOperationalCostSetting(id),
      });
    }),
    updateOperationalCostSetting: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      const parsed = parseOperationalCostSettingPatchBody(request.body);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.updateOperationalCostSetting(id, parsed.value),
      });
    }),

    listVehicleTollClassMappings: asyncController(async (request, response) => {
      const parsed = parseVehicleTollClassMappingListQuery(request.query);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.listVehicleTollClassMappings(parsed.value),
      });
    }),
    getVehicleTollClassMapping: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      response.status(200).json({
        status: "success",
        data: await service.getVehicleTollClassMapping(id),
      });
    }),
    createVehicleTollClassMapping: asyncController(async (request, response) => {
      const parsed = parseVehicleTollClassMappingBody(request.body);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(201).json({
        status: "success",
        data: await service.createOrReactivateVehicleTollClassMapping(
          parsed.value,
        ),
      });
    }),
    updateVehicleTollClassMapping: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      const parsed = parseVehicleTollClassMappingBody(request.body, true);
      if (!parsed.success) return validationError(response, parsed.errors);
      response.status(200).json({
        status: "success",
        data: await service.updateVehicleTollClassMapping(id, parsed.value),
      });
    }),
    archiveVehicleTollClassMapping: asyncController(async (request, response) => {
      const id = readUuid(request, "id", response);
      if (!id) return;
      await service.archiveVehicleTollClassMapping(id);
      response.status(200).json({
        status: "success",
        message: "Vehicle toll class mapping archived.",
      });
    }),
  };
}
