import type { NextFunction, Request, RequestHandler, Response } from "express";
import { HttpError } from "../utils/http-error.js";
import {
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
  type RefreshCookieConfig,
} from "../utils/refresh-cookie.js";
import type { RefreshTokenService } from "../services/refresh-token.service.js";

export function createRefreshController(
  refreshService: Pick<RefreshTokenService, "refresh">,
  cookieConfig: RefreshCookieConfig,
): RequestHandler {
  return async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    response.setHeader("Cache-Control", "no-store");
    const token = readRefreshCookie(request);
    if (!token) {
      clearRefreshCookie(response, cookieConfig);
      next(new HttpError(401, "Authentication required."));
      return;
    }

    try {
      const result = await refreshService.refresh(token);
      setRefreshCookie(response, result.refreshToken, cookieConfig);
      response.status(200).json({
        status: "success",
        data: {
          access_token: result.accessToken,
          token_type: result.tokenType,
          expires_in: result.expiresIn,
        },
      });
    } catch (error) {
      if (error instanceof HttpError && error.statusCode === 401) {
        clearRefreshCookie(response, cookieConfig);
      }
      next(error);
    }
  };
}

export function createLogoutController(
  refreshService: Pick<RefreshTokenService, "logout">,
  cookieConfig: RefreshCookieConfig,
): RequestHandler {
  return async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    response.setHeader("Cache-Control", "no-store");
    try {
      await refreshService.logout(readRefreshCookie(request));
      clearRefreshCookie(response, cookieConfig);
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  };
}
