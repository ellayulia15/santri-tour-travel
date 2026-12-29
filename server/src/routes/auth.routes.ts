import { Router } from "express";
import {
  register,
  resendVerification,
  verifyEmail,
} from "../controllers/auth.controller.js";
import {
  forgotPassword,
  resetPassword,
} from "../controllers/password-reset.controller.js";
import { createChangePasswordController } from "../controllers/change-password.controller.js";
import { getCurrentUser } from "../controllers/current-user.controller.js";
import { createLoginController } from "../controllers/login.controller.js";
import {
  createLogoutController,
  createRefreshController,
} from "../controllers/refresh-token.controller.js";
import { env } from "../config/env.js";
import { createCsrfOriginMiddleware } from "../middlewares/csrf-origin.middleware.js";
import { createAuthenticateMiddleware } from "../middlewares/authenticate.middleware.js";
import { SequelizeAuthPersistence } from "../repositories/auth.persistence.js";
import { LoginService } from "../services/login.service.js";
import { RefreshTokenService } from "../services/refresh-token.service.js";
import { ChangePasswordService } from "../services/change-password.service.js";
import {
  loginRateLimiter,
  forgotPasswordRateLimiter,
  logoutRateLimiter,
  refreshRateLimiter,
  registerRateLimiter,
  resetPasswordRateLimiter,
  resendVerificationRateLimiter,
  verifyEmailRateLimiter,
} from "../middlewares/auth-rate-limit.middleware.js";

export const authRouter = Router();
const persistence = new SequelizeAuthPersistence();
const loginService = new LoginService(persistence, {
  jwtAccessSecret: env.jwtAccessSecret,
  jwtAccessExpiresInSeconds: env.jwtAccessExpiresIn,
  jwtRefreshExpiresInDays: env.jwtRefreshExpiresInDays,
  maximumFailedAttempts: env.loginMaxFailedAttempts,
  lockoutDurationMinutes: env.loginLockoutDurationMinutes,
  bcryptSaltRounds: env.bcryptSaltRounds,
});
const refreshTokenService = new RefreshTokenService(persistence, {
  jwtAccessSecret: env.jwtAccessSecret,
  jwtAccessExpiresInSeconds: env.jwtAccessExpiresIn,
  jwtRefreshExpiresInDays: env.jwtRefreshExpiresInDays,
});
const changePasswordService = new ChangePasswordService(persistence, {
  bcryptSaltRounds: env.bcryptSaltRounds,
  now: () => new Date(),
});
const csrfOriginCheck = createCsrfOriginMiddleware(env.corsAllowedOrigins);
const authenticate = createAuthenticateMiddleware(
  persistence,
  env.jwtAccessSecret,
);

authRouter.get("/me", authenticate, getCurrentUser);
authRouter.patch(
  "/change-password",
  authenticate,
  createChangePasswordController(changePasswordService),
);
authRouter.post(
  "/login",
  loginRateLimiter,
  createLoginController(loginService, env.refreshCookie),
);
authRouter.post(
  "/refresh",
  csrfOriginCheck,
  refreshRateLimiter,
  createRefreshController(refreshTokenService, env.refreshCookie),
);
authRouter.post(
  "/logout",
  csrfOriginCheck,
  logoutRateLimiter,
  createLogoutController(refreshTokenService, env.refreshCookie),
);

authRouter.post("/register", registerRateLimiter, register);
authRouter.post("/verify-email", verifyEmailRateLimiter, verifyEmail);
authRouter.post(
  "/forgot-password",
  forgotPasswordRateLimiter,
  forgotPassword,
);
authRouter.post("/reset-password", resetPasswordRateLimiter, resetPassword);
authRouter.post(
  "/resend-verification",
  resendVerificationRateLimiter,
  resendVerification,
);
