import { Router } from "express";
import {
  register,
  resendVerification,
  verifyEmail,
} from "../controllers/auth.controller.js";
import { login } from "../controllers/login.controller.js";
import {
  loginRateLimiter,
  registerRateLimiter,
  resendVerificationRateLimiter,
  verifyEmailRateLimiter,
} from "../middlewares/auth-rate-limit.middleware.js";

export const authRouter = Router();

authRouter.post("/register", registerRateLimiter, register);
authRouter.post("/login", loginRateLimiter, login);
authRouter.post("/verify-email", verifyEmailRateLimiter, verifyEmail);
authRouter.post(
  "/resend-verification",
  resendVerificationRateLimiter,
  resendVerification,
);
