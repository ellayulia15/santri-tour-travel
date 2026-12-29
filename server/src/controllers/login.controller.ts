import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { SequelizeAuthPersistence } from "../repositories/auth.persistence.js";
import { LoginService } from "../services/login.service.js";
import { parseLoginRequest } from "../utils/auth-validation.js";

const loginService = new LoginService(new SequelizeAuthPersistence(), {
  jwtAccessSecret: env.jwtAccessSecret,
  jwtAccessExpiresInSeconds: env.jwtAccessExpiresIn,
  maximumFailedAttempts: env.loginMaxFailedAttempts,
  lockoutDurationMinutes: env.loginLockoutDurationMinutes,
  bcryptSaltRounds: env.bcryptSaltRounds,
});

export async function login(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsed = parseLoginRequest(request.body);
  if (!parsed.success) {
    response.status(400).json({
      status: "error",
      message: "Request validation failed.",
      errors: parsed.errors,
    });
    return;
  }

  try {
    const result = await loginService.login(
      parsed.value.email,
      parsed.value.password,
    );
    response.status(200).json({
      status: "success",
      data: {
        access_token: result.accessToken,
        token_type: result.tokenType,
        expires_in: result.expiresIn,
        user: {
          id: result.user.id,
          email: result.user.email,
          role: result.user.role,
          profile: { full_name: result.user.profile.fullName },
        },
      },
    });
  } catch (error) {
    next(error);
  }
}
