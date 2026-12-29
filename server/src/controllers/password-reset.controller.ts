import type { NextFunction, Request, Response } from "express";
import { passwordResetService } from "../services/password-reset.service.js";
import {
  parseEmailRequest,
  parsePasswordResetRequest,
} from "../utils/auth-validation.js";

export interface PasswordResetControllerService {
  requestPasswordReset(email: string): Promise<void>;
  resetPassword(token: string, password: string): Promise<boolean>;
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

export function createPasswordResetControllers(
  service: PasswordResetControllerService,
) {
  return {
    forgotPassword: async (
      request: Request,
      response: Response,
      next: NextFunction,
    ): Promise<void> => {
      const parsed = parseEmailRequest(request.body);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }

      try {
        await service.requestPasswordReset(parsed.value.email);
        response.status(202).json({
          status: "success",
          message:
            "If an eligible account exists, the password reset request has been processed.",
        });
      } catch (error) {
        next(error);
      }
    },
    resetPassword: async (
      request: Request,
      response: Response,
      next: NextFunction,
    ): Promise<void> => {
      const parsed = parsePasswordResetRequest(request.body);
      if (!parsed.success) {
        respondWithValidationErrors(response, parsed.errors);
        return;
      }

      try {
        const reset = await service.resetPassword(
          parsed.value.token,
          parsed.value.password,
        );
        if (!reset) {
          response.status(400).json({
            status: "error",
            message: "Password reset token is invalid or expired.",
          });
          return;
        }

        response.status(200).json({
          status: "success",
          message: "Password reset successful. You can now sign in.",
        });
      } catch (error) {
        next(error);
      }
    },
  };
}

const passwordResetControllers =
  createPasswordResetControllers(passwordResetService);

export const forgotPassword = passwordResetControllers.forgotPassword;
export const resetPassword = passwordResetControllers.resetPassword;
