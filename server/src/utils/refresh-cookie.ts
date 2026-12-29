import type { CookieOptions, Request, Response } from "express";

export const REFRESH_COOKIE_NAME = "santri_refresh";

export interface RefreshCookieConfig {
  secure: boolean;
  sameSite: "lax" | "strict" | "none";
  path: string;
  maxAgeMilliseconds: number;
  domain?: string;
}

function refreshCookieScope(config: RefreshCookieConfig): CookieOptions {
  return {
    httpOnly: true,
    secure: config.secure,
    sameSite: config.sameSite,
    path: config.path,
    ...(config.domain ? { domain: config.domain } : {}),
  };
}

export function setRefreshCookie(
  response: Response,
  token: string,
  config: RefreshCookieConfig,
): void {
  response.cookie(REFRESH_COOKIE_NAME, token, {
    ...refreshCookieScope(config),
    maxAge: config.maxAgeMilliseconds,
  });
}

export function clearRefreshCookie(
  response: Response,
  config: RefreshCookieConfig,
): void {
  response.clearCookie(REFRESH_COOKIE_NAME, refreshCookieScope(config));
}

export function readRefreshCookie(request: Request): string | undefined {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) {
    return undefined;
  }

  let token: string | undefined;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== REFRESH_COOKIE_NAME) {
      continue;
    }

    if (token !== undefined) {
      return undefined;
    }
    token = part.slice(separator + 1).trim();
  }

  return token && /^[0-9a-f]{64}$/.test(token) ? token : undefined;
}
