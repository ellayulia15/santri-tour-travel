import type { NextFunction, Request, Response } from "express";
import { authService } from "../services/auth.service.js";
import {
  parseEmailRequest,
  parseRegisterRequest,
  parseVerifyEmailRequest,
} from "../utils/auth-validation.js";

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

export async function register(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsed = parseRegisterRequest(request.body);
  if (!parsed.success) {
    respondWithValidationErrors(response, parsed.errors);
    return;
  }

  try {
    const result = await authService.register(parsed.value);
    response.status(201).json({
      status: "success",
      message: result.verificationEmailSent
        ? "Account created. Check your email to verify your account."
        : "Account created, but the verification email could not be sent. Please request a resend later.",
      data: {
        ...result.user,
        verification_email_sent: result.verificationEmailSent,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyEmail(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsed = parseVerifyEmailRequest(request.body);
  if (!parsed.success) {
    respondWithValidationErrors(response, parsed.errors);
    return;
  }

  try {
    const verified = await authService.verifyEmail(parsed.value.token);
    if (!verified) {
      response.status(400).json({
        status: "error",
        message: "Verification token is invalid or expired.",
      });
      return;
    }

    response.status(200).json({
      status: "success",
      message: "Email address verified.",
    });
  } catch (error) {
    next(error);
  }
}

export async function resendVerification(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsed = parseEmailRequest(request.body);
  if (!parsed.success) {
    respondWithValidationErrors(response, parsed.errors);
    return;
  }

  try {
    await authService.resendVerification(parsed.value.email);
    response.status(202).json({
      status: "success",
      message: "If an eligible account exists, the verification request has been processed.",
    });
  } catch (error) {
    next(error);
  }
}
