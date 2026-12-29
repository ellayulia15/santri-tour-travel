import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { UserRole } from "../models/user-auth.models.js";

export function authorize(...allowedRoles: readonly UserRole[]): RequestHandler {
  return (
    request: Request,
    response: Response,
    next: NextFunction,
  ): void => {
    if (!request.authUser) {
      response.status(401).json({
        status: "error",
        message: "Authentication required.",
      });
      return;
    }

    if (!allowedRoles.includes(request.authUser.role)) {
      response.status(403).json({
        status: "error",
        message: "Insufficient permissions.",
      });
      return;
    }

    next();
  };
}
