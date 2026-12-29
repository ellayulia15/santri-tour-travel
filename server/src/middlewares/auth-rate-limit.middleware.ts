import { rateLimit } from "express-rate-limit";

function createAuthRateLimiter(limit: number) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        status: "error",
        message: "Too many requests. Please try again later.",
      });
    },
  });
}

export const registerRateLimiter = createAuthRateLimiter(5);
export const loginRateLimiter = createAuthRateLimiter(5);
export const verifyEmailRateLimiter = createAuthRateLimiter(10);
export const resendVerificationRateLimiter = createAuthRateLimiter(3);
export const forgotPasswordRateLimiter = createAuthRateLimiter(5);
export const resetPasswordRateLimiter = createAuthRateLimiter(10);
export const refreshRateLimiter = createAuthRateLimiter(30);
export const logoutRateLimiter = createAuthRateLimiter(30);
