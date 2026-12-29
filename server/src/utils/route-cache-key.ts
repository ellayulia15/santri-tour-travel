import { createHash } from "node:crypto";

export interface RouteCacheKeyInput {
  originLatitude: number;
  originLongitude: number;
  destinationLatitude: number;
  destinationLongitude: number;
  provider: string;
  profile: string;
}

function normalizeCoordinate(
  value: number,
  min: number,
  max: number,
  field: string,
): string {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${field} must be between ${min} and ${max}`);
  }

  return value.toFixed(7);
}

export function createRouteCacheKey(input: RouteCacheKeyInput): string {
  if (!input.provider.trim() || !input.profile.trim()) {
    throw new Error("provider and profile are required");
  }

  const keyParts = {
    originLatitude: normalizeCoordinate(
      input.originLatitude,
      -90,
      90,
      "originLatitude",
    ),
    originLongitude: normalizeCoordinate(
      input.originLongitude,
      -180,
      180,
      "originLongitude",
    ),
    destinationLatitude: normalizeCoordinate(
      input.destinationLatitude,
      -90,
      90,
      "destinationLatitude",
    ),
    destinationLongitude: normalizeCoordinate(
      input.destinationLongitude,
      -180,
      180,
      "destinationLongitude",
    ),
    provider: input.provider,
    profile: input.profile,
  };

  return createHash("sha256")
    .update(JSON.stringify(keyParts))
    .digest("hex");
}
