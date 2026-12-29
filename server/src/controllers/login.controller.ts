import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { LoginService } from "../services/login.service.js";
import type { RefreshCookieConfig } from "../utils/refresh-cookie.js";
import { setRefreshCookie } from "../utils/refresh-cookie.js";
import { parseLoginRequest } from "../utils/auth-validation.js";

export function createLoginController(
  loginService: Pick<LoginService, "login">,
  cookieConfig: RefreshCookieConfig,
): RequestHandler {
  return async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    response.setHeader("Cache-Control", "no-store");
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
      setRefreshCookie(response, result.refreshToken, cookieConfig);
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
  };
}
