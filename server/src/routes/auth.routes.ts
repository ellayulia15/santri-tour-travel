import { Router } from "express";
import {
  register,
  resendVerification,
  verifyEmail,
} from "../controllers/auth.controller.js";
import {
  registerRateLimiter,
  resendVerificationRateLimiter,
  verifyEmailRateLimiter,
} from "../middlewares/auth-rate-limit.middleware.js";

export const authRouter = Router();

authRouter.post("/register", registerRateLimiter, register);
authRouter.post("/verify-email", verifyEmailRateLimiter, verifyEmail);
authRouter.post(
  "/resend-verification",
  resendVerificationRateLimiter,
  resendVerification,
);
