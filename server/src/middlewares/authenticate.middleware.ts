import jwt, { type JwtPayload } from "jsonwebtoken";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { AuthenticatedUserPersistence } from "../repositories/auth.persistence.js";
import { isUserRole } from "../models/user-auth.models.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const authenticationFailure = {
  status: "error",
  message: "Authentication required.",
} as const;

function isValidAccessClaims(
  payload: string | JwtPayload,
): payload is JwtPayload & {
  sub: string;
  role: string;
  iat: number;
  exp: number;
} {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return false;
  }

  const { sub, role, iat, exp } = payload;
  const currentTime = Math.floor(Date.now() / 1000);
  return (
    typeof sub === "string" &&
    uuidPattern.test(sub) &&
    isUserRole(role) &&
    typeof iat === "number" &&
    Number.isSafeInteger(iat) &&
    typeof exp === "number" &&
    Number.isSafeInteger(exp) &&
    exp > iat &&
    exp > currentTime &&
    iat <= currentTime + 60
  );
}

export function createAuthenticateMiddleware(
  persistence: AuthenticatedUserPersistence,
  jwtAccessSecret: string | undefined,
): RequestHandler {
  if (
    !jwtAccessSecret ||
    Buffer.byteLength(jwtAccessSecret, "utf8") < 32
  ) {
    throw new Error(
      "JWT_ACCESS_SECRET must be configured with at least 32 bytes before authentication middleware initialization.",
    );
  }

  return async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    const authorization = request.get("authorization");
    const match = authorization?.match(/^Bearer\s+([^\s]+)$/i);
    if (!match) {
      response.status(401).json(authenticationFailure);
      return;
    }

    let payload: string | JwtPayload;
    try {
      payload = jwt.verify(match[1], jwtAccessSecret, {
        algorithms: ["HS256"],
      });
    } catch {
      response.status(401).json(authenticationFailure);
      return;
    }

    if (!isValidAccessClaims(payload)) {
      response.status(401).json(authenticationFailure);
      return;
    }

    try {
      const user = await persistence.findCurrentUserById(payload.sub);
      if (
        !user ||
        user.status !== "active" ||
        !(user.emailVerifiedAt instanceof Date) ||
        !isUserRole(user.role)
      ) {
        response.status(401).json(authenticationFailure);
        return;
      }

      request.authUser = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        status: user.status,
        emailVerifiedAt: user.emailVerifiedAt,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}
