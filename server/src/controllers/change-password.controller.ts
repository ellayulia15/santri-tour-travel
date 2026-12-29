import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ChangePasswordService } from "../services/change-password.service.js";
import { parseChangePasswordRequest } from "../utils/auth-validation.js";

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

export function createChangePasswordController(
  service: Pick<ChangePasswordService, "changePassword">,
): RequestHandler {
  return async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    response.setHeader("Cache-Control", "no-store");

    const userId = request.authUser?.id;
    if (!userId) {
      response.status(401).json({
        status: "error",
        message: "Authentication required.",
      });
      return;
    }

    const parsed = parseChangePasswordRequest(request.body);
    if (!parsed.success) {
      respondWithValidationErrors(response, parsed.errors);
      return;
    }

    try {
      const result = await service.changePassword(
        userId,
        parsed.value.currentPassword,
        parsed.value.newPassword,
      );

      switch (result) {
        case "updated":
          response.status(200).json({
            status: "success",
            message: "Password updated. Log in again to create a new session.",
          });
          return;
        case "current-password-invalid":
          response.status(400).json({
            status: "error",
            message: "Current password is incorrect.",
          });
          return;
        case "same-password":
          response.status(400).json({
            status: "error",
            message: "New password must be different from the current password.",
          });
          return;
        case "account-unavailable":
          response.status(401).json({
            status: "error",
            message: "Authentication required.",
          });
          return;
        case "password-changed":
          response.status(409).json({
            status: "error",
            message:
              "Password changed before this request completed. Please sign in with the current password and try again.",
          });
          return;
      }
    } catch (error) {
      next(error);
    }
  };
}
