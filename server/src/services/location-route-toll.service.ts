import { HttpError } from "../utils/http-error.js";
import { createRouteCacheKey } from "../utils/route-cache-key.js";
import type {
  AdminLocationRecord,
  AdminManualRouteRecord,
  AdminTollRateRecord,
  AdminTollRouteRecord,
  AdminTollSegmentRecord,
  LocationPage,
  LocationRouteTollPersistence,
  PublicLocationRecord,
  PublicManualRouteRecord,
  RouteResolutionLocation,
  RouteResolutionRecord,
} from "../repositories/location-route-toll.persistence.js";
import type {
  LocationInput,
  LocationListQuery,
  LocationPatchInput,
  ManualRouteInput,
  ManualRoutePatchInput,
  PageQuery,
  RouteListQuery,
  TollRateInput,
  TollRatePatchInput,
  TollRouteInput,
  TollRouteListQuery,
  TollRoutePatchInput,
  TollSegmentInput,
  TollSegmentPatchInput,
} from "../utils/location-route-validation.js";
import { isUuid } from "../utils/location-route-validation.js";

function pagination(
  page: number,
  limit: number,
  total: number,
): { page: number; limit: number; total: number; total_pages: number } {
  return {
    page,
    limit,
    total,
    total_pages: Math.ceil(total / limit),
  };
}

function locationDto(location: PublicLocationRecord) {
  return {
    id: location.id,
    name: location.name,
    province: location.province,
    regency: location.regency,
    district: location.district,
    village: location.village,
  };
}

function adminLocationDto(location: AdminLocationRecord) {
  return {
    ...locationDto(location),
    address: location.address,
    latitude: location.latitude,
    longitude: location.longitude,
    is_active: location.isActive,
  };
}

function publicRouteDto(route: PublicManualRouteRecord) {
  return {
    id: route.id,
    origin_location_id: route.originLocationId,
    destination_location_id: route.destinationLocationId,
    origin: route.originLocation ? locationDto(route.originLocation) : null,
    destination: route.destinationLocation
      ? locationDto(route.destinationLocation)
      : null,
    distance_km: route.distanceKm,
    estimated_duration_minutes: route.estimatedDurationMinutes,
  };
}

function adminRouteDto(route: AdminManualRouteRecord) {
  return {
    id: route.id,
    origin_location_id: route.originLocationId,
    destination_location_id: route.destinationLocationId,
    origin: route.originLocation ? adminLocationDto(route.originLocation) : null,
    destination: route.destinationLocation
      ? adminLocationDto(route.destinationLocation)
      : null,
    distance_km: route.distanceKm,
    estimated_duration_minutes: route.estimatedDurationMinutes,
    notes: route.notes,
    is_active: route.isActive,
  };
}

function adminTollRouteDto(route: AdminTollRouteRecord) {
  return {
    id: route.id,
    origin_location_id: route.originLocationId,
    destination_location_id: route.destinationLocationId,
    origin: route.originLocation ? adminLocationDto(route.originLocation) : null,
    destination: route.destinationLocation
      ? adminLocationDto(route.destinationLocation)
      : null,
    name: route.name,
    data_source: route.dataSource,
    verification_status: route.verificationStatus,
    notes: route.notes,
    is_active: route.isActive,
  };
}

function tollSegmentDto(segment: AdminTollSegmentRecord) {
  return {
    id: segment.id,
    toll_route_id: segment.tollRouteId,
    sequence: segment.sequence,
    entry_gate: segment.entryGate,
    exit_gate: segment.exitGate,
    notes: segment.notes,
  };
}

function tollRateDto(rate: AdminTollRateRecord) {
  return {
    id: rate.id,
    toll_segment_id: rate.tollSegmentId,
    vehicle_class: rate.vehicleClass,
    price: rate.price,
    effective_from: rate.effectiveFrom,
    effective_to: rate.effectiveTo,
    data_source: rate.dataSource,
    verified_at: rate.verifiedAt?.toISOString() ?? null,
  };
}

export class LocationRouteTollService {
  constructor(private readonly persistence: LocationRouteTollPersistence) {}

  async listPublicLocations(query: LocationListQuery) {
    const result = await this.persistence.listPublicLocations(query);
    return this.pageResult(query, result, (location) => locationDto(location));
  }

  async getPublicLocation(id: string) {
    const location = await this.persistence.findPublicLocation(id);
    if (!location) throw new HttpError(404, "Location was not found.");
    return locationDto(location);
  }

  async listAdminLocations(query: LocationListQuery) {
    const result = await this.persistence.listAdminLocations(query);
    return this.pageResult(query, result, adminLocationDto);
  }

  async getAdminLocation(id: string) {
    const location = await this.persistence.findAdminLocation(id);
    if (!location) throw new HttpError(404, "Location was not found.");
    return adminLocationDto(location);
  }

  async createLocation(input: LocationInput) {
    return adminLocationDto(await this.persistence.createLocation(input));
  }

  async updateLocation(id: string, input: LocationPatchInput) {
    const location = await this.persistence.updateLocation(id, input);
    if (!location) throw new HttpError(404, "Location was not found.");
    return adminLocationDto(location);
  }

  async archiveLocation(id: string): Promise<void> {
    if (!(await this.persistence.archiveLocation(id))) {
      throw new HttpError(404, "Location was not found.");
    }
  }

  async listPublicRoutes(query: RouteListQuery) {
    const result = await this.persistence.listPublicRoutes(query);
    return this.pageResult(query, result, publicRouteDto);
  }

  async getPublicRoute(id: string) {
    const route = await this.persistence.findPublicRoute(id);
    if (!route) throw new HttpError(404, "Route was not found.");
    return publicRouteDto(route);
  }

  async listAdminRoutes(query: RouteListQuery) {
    const result = await this.persistence.listAdminRoutes(query);
    return this.pageResult(query, result, adminRouteDto);
  }

  async getAdminRoute(id: string) {
    const route = await this.persistence.findAdminRoute(id);
    if (!route) throw new HttpError(404, "Route was not found.");
    return adminRouteDto(route);
  }

  async createManualRoute(input: ManualRouteInput) {
    return adminRouteDto(await this.persistence.createManualRoute(input));
  }

  async updateManualRoute(id: string, input: ManualRoutePatchInput) {
    const route = await this.persistence.updateManualRoute(id, input);
    if (!route) throw new HttpError(404, "Route was not found.");
    return adminRouteDto(route);
  }

  async archiveManualRoute(id: string): Promise<void> {
    if (!(await this.persistence.archiveManualRoute(id))) {
      throw new HttpError(404, "Route was not found.");
    }
  }

  async listTollRoutes(query: TollRouteListQuery) {
    const result = await this.persistence.listTollRoutes(query);
    return this.pageResult(query, result, adminTollRouteDto);
  }

  async getTollRoute(id: string) {
    const route = await this.persistence.findTollRoute(id);
    if (!route) throw new HttpError(404, "Toll route was not found.");
    return adminTollRouteDto(route);
  }

  async createTollRoute(input: TollRouteInput) {
    return adminTollRouteDto(await this.persistence.createTollRoute(input));
  }

  async updateTollRoute(id: string, input: TollRoutePatchInput) {
    const route = await this.persistence.updateTollRoute(id, input);
    if (!route) throw new HttpError(404, "Toll route was not found.");
    return adminTollRouteDto(route);
  }

  async archiveTollRoute(id: string): Promise<void> {
    if (!(await this.persistence.archiveTollRoute(id))) {
      throw new HttpError(404, "Toll route was not found.");
    }
  }

  async listTollSegments(tollRouteId: string, query: PageQuery) {
    const result = await this.persistence.listTollSegments(tollRouteId, query);
    if (!result) throw new HttpError(404, "Toll route was not found.");
    return this.pageResult(query, result, tollSegmentDto);
  }

  async createTollSegment(tollRouteId: string, input: TollSegmentInput) {
    return tollSegmentDto(
      await this.persistence.createTollSegment(tollRouteId, input),
    );
  }

  async updateTollSegment(id: string, input: TollSegmentPatchInput) {
    const segment = await this.persistence.updateTollSegment(id, input);
    if (!segment) throw new HttpError(404, "Toll segment was not found.");
    return tollSegmentDto(segment);
  }

  async createTollRate(segmentId: string, input: TollRateInput) {
    return tollRateDto(
      await this.persistence.createTollRate(segmentId, input),
    );
  }

  async updateTollRate(id: string, input: TollRatePatchInput) {
    const rate = await this.persistence.updateTollRate(id, input);
    if (!rate) throw new HttpError(404, "Toll rate was not found.");
    return tollRateDto(rate);
  }

  private pageResult<T, U>(
    query: PageQuery,
    result: LocationPage<T>,
    map: (item: T) => U,
  ) {
    return {
      items: result.items.map(map),
      pagination: pagination(query.page, query.limit, result.total),
    };
  }
}

export type RouteResolutionSource = "cache" | "manual" | "needs_confirmation";

export interface RouteResolutionResult {
  source: RouteResolutionSource;
  distance_km: string | null;
  duration_minutes: number | null;
  needs_confirmation: boolean;
}

export class RouteResolutionService {
  constructor(private readonly persistence: LocationRouteTollPersistence) {}

  async resolve(
    originLocationId: string,
    destinationLocationId: string,
    provider: string,
    profile: string,
    now = new Date(),
  ): Promise<RouteResolutionResult> {
    if (!isUuid(originLocationId) || !isUuid(destinationLocationId)) {
      throw new HttpError(400, "Origin and destination must be valid UUIDs.");
    }
    const originId = originLocationId.toLowerCase();
    const destinationId = destinationLocationId.toLowerCase();
    if (originId === destinationId) {
      throw new HttpError(400, "Origin and destination must be different locations.");
    }
    if (
      !provider.trim() ||
      provider.length > 100 ||
      !profile.trim() ||
      profile.length > 100
    ) {
      throw new HttpError(400, "A routing provider and profile are required.");
    }
    const locations = await this.persistence.findActiveLocationsForResolution(
      originId,
      destinationId,
    );
    if (!locations) {
      throw new HttpError(404, "Active origin and destination locations were not found.");
    }

    const [origin, destination] = locations;
    const cacheKey = this.cacheKey(origin, destination, provider, profile);
    if (cacheKey) {
      const cached = await this.persistence.findUnexpiredRouteCache(
        cacheKey,
        provider,
        profile,
        now,
      );
      if (cached) return this.resolution("cache", cached);
    }

    const manual = await this.persistence.findActiveManualRouteForResolution(
      originId,
      destinationId,
    );
    if (!manual) {
      return {
        source: "needs_confirmation",
        distance_km: null,
        duration_minutes: null,
        needs_confirmation: true,
      };
    }
    return this.resolution("manual", manual);
  }

  private cacheKey(
    origin: RouteResolutionLocation,
    destination: RouteResolutionLocation,
    provider: string,
    profile: string,
  ): string | null {
    if (
      origin.latitude === null ||
      origin.longitude === null ||
      destination.latitude === null ||
      destination.longitude === null
    ) {
      return null;
    }
    return createRouteCacheKey({
      originLatitude: Number(origin.latitude),
      originLongitude: Number(origin.longitude),
      destinationLatitude: Number(destination.latitude),
      destinationLongitude: Number(destination.longitude),
      provider,
      profile,
    });
  }

  private resolution(
    source: "cache" | "manual",
    result: RouteResolutionRecord,
  ): RouteResolutionResult {
    return {
      source,
      distance_km: result.distanceKm,
      duration_minutes: result.durationMinutes,
      needs_confirmation: result.durationMinutes === null,
    };
  }
}
