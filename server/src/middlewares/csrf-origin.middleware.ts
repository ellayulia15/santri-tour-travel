import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../utils/http-error.js";

function originFromReferer(referer: string): string | undefined {
  try {
    return new URL(referer).origin;
  } catch {
    return undefined;
  }
}

export function createCsrfOriginMiddleware(
  allowedOrigins: readonly string[],
) {
  return (request: Request, _response: Response, next: NextFunction): void => {
    const originHeader = request.get("origin");
    const refererHeader = request.get("referer");
    const origin =
      originHeader !== undefined
        ? originHeader === "null"
          ? undefined
          : originHeader
        : refererHeader
          ? originFromReferer(refererHeader)
          : undefined;
    const refererOrigin = refererHeader
      ? originFromReferer(refererHeader)
      : undefined;

    if (
      !origin ||
      !allowedOrigins.includes(origin) ||
      (refererHeader && refererOrigin !== origin)
    ) {
      next(new HttpError(403, "Request origin is not allowed."));
      return;
    }

    next();
  };
}
