import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import bcrypt from "bcryptjs";
import express from "express";
import type { ErrorRequestHandler } from "express";
import jwt from "jsonwebtoken";
import { test } from "node:test";
import { createLoginController } from "../controllers/login.controller.js";
import {
  createLogoutController,
  createRefreshController,
} from "../controllers/refresh-token.controller.js";
import { createCorsMiddleware } from "../middlewares/cors.middleware.js";
import { createCsrfOriginMiddleware } from "../middlewares/csrf-origin.middleware.js";
import type {
  LoginCandidate,
  LoginPersistence,
  LoginUser,
  NewRefreshToken,
  RefreshTokenPersistence,
  RefreshTokenReplacement,
  RefreshSessionUser,
} from "../repositories/auth.persistence.js";
import {
  LoginService,
  type LoginServiceConfig,
} from "../services/login.service.js";
import {
  RefreshTokenService,
  type RefreshTokenServiceConfig,
} from "../services/refresh-token.service.js";
import { hashAuthToken } from "../utils/auth-token.js";
import { HttpError } from "../utils/http-error.js";
import {
  readRefreshCookie,
  REFRESH_COOKIE_NAME,
  type RefreshCookieConfig,
} from "../utils/refresh-cookie.js";

const accessSecret = randomBytes(32).toString("hex");
const correctPassword = "correct-password";
const refreshDays = 30;
const allowedOrigin = "https://frontend.example.test";
const cookieConfig: RefreshCookieConfig = {
  secure: true,
  sameSite: "none",
  path: "/api/auth",
  maxAgeMilliseconds: refreshDays * 24 * 60 * 60 * 1000,
  domain: undefined,
};
const loginConfig: LoginServiceConfig = {
  jwtAccessSecret: accessSecret,
  jwtAccessExpiresInSeconds: 900,
  jwtRefreshExpiresInDays: refreshDays,
  maximumFailedAttempts: 5,
  lockoutDurationMinutes: 15,
  bcryptSaltRounds: 4,
};
const refreshConfig: RefreshTokenServiceConfig = {
  jwtAccessSecret: accessSecret,
  jwtAccessExpiresInSeconds: 900,
  jwtRefreshExpiresInDays: refreshDays,
};

const testHttpErrorHandler: ErrorRequestHandler = (
  error,
  _request,
  response,
  next,
) => {
  if (error instanceof HttpError) {
    response.status(error.statusCode).json({
      status: "error",
      message: error.message,
    });
    return;
  }
  next(error);
};

interface StoredRefreshToken extends NewRefreshToken {
  id: string;
  userId: string;
  createdAt: Date;
  revokedAt: Date | null;
  replacedByTokenId: string | null;
}

interface FakeUser {
  id: string;
  email: string;
  role: LoginCandidate["role"];
  status: LoginCandidate["status"];
  emailVerifiedAt: Date | null;
  passwordHash: string;
}

class FakeSessionPersistence
  implements LoginPersistence, RefreshTokenPersistence
{
  readonly users = new Map<string, FakeUser>();
  readonly tokens = new Map<string, StoredRefreshToken>();
  failedAttempts = 0;
  lastLoginAt: Date | null = null;
  readonly userId = randomUUID();
  readonly userEmail = "customer@example.com";
  readonly userRole = "customer" as const;
  userStatus: LoginCandidate["status"] = "active";
  userEmailVerifiedAt: Date | null = new Date();
  userPasswordHash = "";

  async findLoginCandidate(
    email: string,
    _now: Date,
  ): Promise<LoginCandidate | null> {
    if (email !== this.userEmail) {
      return null;
    }
    return {
      id: this.userId,
      email: this.userEmail,
      passwordHash: this.userPasswordHash,
      role: this.userRole,
      status: this.userStatus,
      emailVerifiedAt: this.userEmailVerifiedAt,
      lockedUntil: null,
    };
  }

  async recordLoginFailure(): Promise<void> {
    this.failedAttempts += 1;
  }

  async completeSuccessfulLogin(
    userId: string,
    now: Date,
    refreshToken: NewRefreshToken,
    expectedPasswordHash: string,
  ): Promise<LoginUser | null> {
    if (
      userId !== this.userId ||
      this.userStatus !== "active" ||
      this.userPasswordHash !== expectedPasswordHash
    ) {
      return null;
    }
    this.lastLoginAt = now;
    this.users.set(userId, {
      id: userId,
      email: this.userEmail,
      role: this.userRole,
      status: this.userStatus,
      emailVerifiedAt: this.userEmailVerifiedAt,
      passwordHash: this.userPasswordHash,
    });
    this.insertToken(userId, refreshToken, now);
    return {
      id: userId,
      email: this.userEmail,
      role: this.userRole,
      fullName: "Customer Name",
    };
  }

  seedToken(
    userId: string,
    rawToken: string,
    familyId: string,
    expiresAt: Date,
    revokedAt: Date | null = null,
  ): StoredRefreshToken {
    const token = this.insertToken(
      userId,
      {
        tokenHash: hashAuthToken(rawToken),
        familyId,
        expiresAt,
      },
      new Date(Date.now() - 1000),
    );
    token.revokedAt = revokedAt;
    return token;
  }

  async rotateRefreshToken(
    tokenHash: string,
    replacement: RefreshTokenReplacement,
    now: Date,
  ): Promise<RefreshSessionUser | null> {
    const token = this.findToken(tokenHash);
    if (!token) {
      return null;
    }

    if (token.revokedAt) {
      this.revokeFamily(token.userId, token.familyId, now);
      return null;
    }
    if (token.expiresAt <= now) {
      return null;
    }

    const user = this.users.get(token.userId) ?? {
      id: token.userId,
      email: this.userEmail,
      role: this.userRole,
      status: this.userStatus,
      emailVerifiedAt: this.userEmailVerifiedAt,
      passwordHash: this.userPasswordHash,
    };
    if (user.status !== "active" || !user.emailVerifiedAt) {
      this.revokeFamily(token.userId, token.familyId, now);
      return null;
    }

    const next = this.insertToken(
      token.userId,
      { ...replacement, familyId: token.familyId },
      now,
    );
    token.revokedAt = now;
    token.replacedByTokenId = next.id;
    return { id: user.id, role: user.role };
  }

  async revokeRefreshTokenFamily(
    tokenHash: string,
    now: Date,
  ): Promise<void> {
    const token = this.findToken(tokenHash);
    if (token) {
      this.revokeFamily(token.userId, token.familyId, now);
    }
  }

  private insertToken(
    userId: string,
    input: NewRefreshToken,
    createdAt: Date,
  ): StoredRefreshToken {
    const token: StoredRefreshToken = {
      ...input,
      id: randomUUID(),
      userId,
      createdAt,
      revokedAt: null,
      replacedByTokenId: null,
    };
    this.tokens.set(token.id, token);
    return token;
  }

  private findToken(tokenHash: string): StoredRefreshToken | undefined {
    return [...this.tokens.values()].find(
      (token) => token.tokenHash === tokenHash,
    );
  }

  private revokeFamily(userId: string, familyId: string, now: Date): void {
    for (const token of this.tokens.values()) {
      if (
        token.userId === userId &&
        token.familyId === familyId &&
        token.revokedAt === null
      ) {
        token.revokedAt = now;
      }
    }
  }
}

async function createPersistence(): Promise<FakeSessionPersistence> {
  const persistence = new FakeSessionPersistence();
  persistence.userPasswordHash = await bcrypt.hash(correctPassword, 4);
  return persistence;
}

async function withServer(
  app: express.Express,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Session test server did not expose a TCP port.");
    }
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

test("login persists only a refresh hash and sends raw token only as an HttpOnly cookie", async () => {
  const persistence = await createPersistence();
  const loginService = new LoginService(persistence, loginConfig);
  const app = express();
  app.use(express.json());
  app.post(
    "/login",
    createLoginController(loginService, cookieConfig),
  );

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: persistence.userEmail,
        password: correctPassword,
      }),
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.text();
    const cookie = response.headers.get("set-cookie") ?? "";
    const rawToken = cookie.match(/santri_refresh=([0-9a-f]{64})/)?.[1];
    assert.ok(rawToken);
    assert.equal(body.includes(rawToken), false);
    assert.equal(body.includes("refresh_token"), false);
    assert.equal(persistence.tokens.size, 1);
    const stored = [...persistence.tokens.values()][0];
    assert.equal(stored.tokenHash, hashAuthToken(rawToken));
    assert.notEqual(stored.tokenHash, rawToken);
    assert.ok(cookie.includes("HttpOnly"));
    assert.ok(cookie.includes("Secure"));
    assert.ok(cookie.includes("SameSite=None"));
    assert.ok(cookie.includes("Path=/api/auth"));
    assert.ok(cookie.includes(`Max-Age=${refreshDays * 24 * 60 * 60}`));
    assert.equal(cookie.toLowerCase().includes("domain="), false);
    assert.equal(persistence.lastLoginAt instanceof Date, true);

    const firstFamilyId = stored.familyId;
    const secondResponse = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: persistence.userEmail,
        password: correctPassword,
      }),
    });
    assert.equal(secondResponse.status, 200);
    assert.equal(persistence.tokens.size, 2);
    assert.notEqual(
      [...persistence.tokens.values()][1].familyId,
      firstFamilyId,
    );
  });
});

test("refresh rotates one family and returns no raw refresh token in JSON", async () => {
  const persistence = await createPersistence();
  const rawToken = randomBytes(32).toString("hex");
  const familyId = randomUUID();
  const oldToken = persistence.seedToken(
    persistence.userId,
    rawToken,
    familyId,
    new Date(Date.now() + 60_000),
  );
  const otherFamilyRawToken = randomBytes(32).toString("hex");
  const otherFamily = persistence.seedToken(
    persistence.userId,
    otherFamilyRawToken,
    randomUUID(),
    new Date(Date.now() + 60_000),
  );
  const service = new RefreshTokenService(persistence, refreshConfig);
  const app = express();
  app.post(
    "/refresh",
    createRefreshController(service, cookieConfig),
  );

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/refresh`, {
      method: "POST",
      headers: { cookie: `${REFRESH_COOKIE_NAME}=${rawToken}` },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.text();
    const newCookie = response.headers.get("set-cookie") ?? "";
    const newRawToken = newCookie.match(/santri_refresh=([0-9a-f]{64})/)?.[1];
    assert.ok(newRawToken);
    assert.equal(body.includes(newRawToken), false);
    assert.equal(body.includes("refresh_token"), false);
    assert.ok(newCookie.includes("HttpOnly"));
    assert.ok(newCookie.includes("Secure"));
    assert.ok(newCookie.includes("SameSite=None"));
    assert.ok(newCookie.includes("Path=/api/auth"));
    assert.ok(newCookie.includes(`Max-Age=${refreshDays * 24 * 60 * 60}`));

    const replacement = [...persistence.tokens.values()].find(
      (token) => token.tokenHash === hashAuthToken(newRawToken),
    );
    assert.ok(replacement);
    assert.equal(replacement.familyId, familyId);
    assert.equal(oldToken.revokedAt instanceof Date, true);
    assert.equal(oldToken.replacedByTokenId, replacement.id);
    assert.equal(otherFamily.revokedAt, null);

    const bodyData: unknown = JSON.parse(body);
    assert.ok(bodyData && typeof bodyData === "object" && "data" in bodyData);
    const data = bodyData.data;
    assert.ok(data && typeof data === "object" && "access_token" in data);
    const accessToken = data.access_token;
    if (typeof accessToken !== "string") {
      throw new Error("Refresh response did not contain an access token.");
    }
    const decoded = jwt.verify(accessToken, accessSecret, {
      algorithms: ["HS256"],
    });
    assert.notEqual(typeof decoded, "string");
    if (typeof decoded !== "string") {
      assert.equal(decoded.sub, persistence.userId);
      assert.equal(decoded.role, "customer");
      assert.equal(typeof decoded.exp, "number");
      assert.equal(typeof decoded.iat, "number");
      if (typeof decoded.exp === "number" && typeof decoded.iat === "number") {
        assert.equal(decoded.exp - decoded.iat, 900);
      }
    }
  });
});

test("expired and unknown refresh tokens fail generically", async () => {
  const persistence = await createPersistence();
  const service = new RefreshTokenService(persistence, refreshConfig);
  const expiredRawToken = randomBytes(32).toString("hex");
  persistence.seedToken(
    persistence.userId,
    expiredRawToken,
    randomUUID(),
    new Date(Date.now() - 60_000),
  );

  for (const rawToken of [expiredRawToken, randomBytes(32).toString("hex")]) {
    await assert.rejects(
      service.refresh(rawToken),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 401 &&
        error.message === "Authentication required.",
    );
  }
  assert.equal(
    [...persistence.tokens.values()].find(
      (token) => token.tokenHash === hashAuthToken(expiredRawToken),
    )?.revokedAt,
    null,
  );
});

test("reuse detection revokes only the matching user's token family", async () => {
  const persistence = await createPersistence();
  const rawToken = randomBytes(32).toString("hex");
  const familyId = randomUUID();
  const oldToken = persistence.seedToken(
    persistence.userId,
    rawToken,
    familyId,
    new Date(Date.now() + 60_000),
    new Date(),
  );
  const activeDescendant = persistence.seedToken(
    persistence.userId,
    randomBytes(32).toString("hex"),
    familyId,
    new Date(Date.now() + 60_000),
  );
  const anotherFamilyToken = persistence.seedToken(
    persistence.userId,
    randomBytes(32).toString("hex"),
    randomUUID(),
    new Date(Date.now() + 60_000),
  );
  const otherUserId = randomUUID();
  const otherUserFamilyToken = persistence.seedToken(
    otherUserId,
    randomBytes(32).toString("hex"),
    familyId,
    new Date(Date.now() + 60_000),
  );
  const service = new RefreshTokenService(persistence, refreshConfig);

  await assert.rejects(service.refresh(rawToken), HttpError);
  assert.ok(activeDescendant.revokedAt instanceof Date);
  assert.equal(anotherFamilyToken.revokedAt, null);
  assert.equal(otherUserFamilyToken.revokedAt, null);
  assert.ok(oldToken.revokedAt instanceof Date);
});

test("concurrent use of one refresh token creates at most one child and reuse revokes that family", async () => {
  const persistence = await createPersistence();
  const rawToken = randomBytes(32).toString("hex");
  const familyId = randomUUID();
  persistence.seedToken(
    persistence.userId,
    rawToken,
    familyId,
    new Date(Date.now() + 60_000),
  );
  const service = new RefreshTokenService(persistence, refreshConfig);
  const outcomes = await Promise.allSettled([
    service.refresh(rawToken),
    service.refresh(rawToken),
  ]);
  assert.equal(
    outcomes.filter((outcome) => outcome.status === "fulfilled").length,
    1,
  );
  assert.equal(
    [...persistence.tokens.values()].filter(
      (token) => token.familyId === familyId,
    ).length,
    2,
  );
  assert.ok(
    [...persistence.tokens.values()]
      .filter((token) => token.familyId === familyId)
      .every((token) => token.revokedAt instanceof Date),
  );
});

test("suspended, disabled, and unverified users cannot refresh", async () => {
  for (const eligibility of [
    { status: "suspended" as const, verified: true },
    { status: "disabled" as const, verified: true },
    { status: "active" as const, verified: false },
  ]) {
    const persistence = await createPersistence();
    persistence.userStatus = eligibility.status;
    if (!eligibility.verified) {
      persistence.userEmailVerifiedAt = null;
    }
    const rawToken = randomBytes(32).toString("hex");
    const row = persistence.seedToken(
      persistence.userId,
      rawToken,
      randomUUID(),
      new Date(Date.now() + 60_000),
    );
    const service = new RefreshTokenService(persistence, refreshConfig);
    await assert.rejects(
      service.refresh(rawToken),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 401,
    );
    assert.ok(row.revokedAt instanceof Date);
  }
});

test("logout revokes only the current family and clears matching cookie scope", async () => {
  const persistence = await createPersistence();
  const familyId = randomUUID();
  const rawToken = randomBytes(32).toString("hex");
  const current = persistence.seedToken(
    persistence.userId,
    rawToken,
    familyId,
    new Date(Date.now() + 60_000),
  );
  const sameFamilyChild = persistence.seedToken(
    persistence.userId,
    randomBytes(32).toString("hex"),
    familyId,
    new Date(Date.now() + 60_000),
  );
  const otherFamily = persistence.seedToken(
    persistence.userId,
    randomBytes(32).toString("hex"),
    randomUUID(),
    new Date(Date.now() + 60_000),
  );
  const service = new RefreshTokenService(persistence, refreshConfig);
  const app = express();
  app.post(
    "/logout",
    createLogoutController(service, cookieConfig),
  );

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/logout`, {
      method: "POST",
      headers: { cookie: `${REFRESH_COOKIE_NAME}=${rawToken}` },
    });
    assert.equal(response.status, 204);
    const clearedCookie = response.headers.get("set-cookie") ?? "";
    assert.ok(clearedCookie.includes("Expires="));
    assert.ok(clearedCookie.includes("HttpOnly"));
    assert.ok(clearedCookie.includes("Secure"));
    assert.ok(clearedCookie.includes("SameSite=None"));
    assert.ok(clearedCookie.includes("Path=/api/auth"));
    assert.ok(current.revokedAt instanceof Date);
    assert.ok(sameFamilyChild.revokedAt instanceof Date);
    assert.equal(otherFamily.revokedAt, null);

    const noCookieLogout = await fetch(`${baseUrl}/logout`, {
      method: "POST",
    });
    assert.equal(noCookieLogout.status, 204);
    assert.ok(noCookieLogout.headers.get("set-cookie")?.includes("Expires="));
  });
});

test("refresh reads only the cookie and clears it after authentication failure", async () => {
  let called = false;
  const app = express();
  app.use(express.json());
  app.post(
    "/refresh",
    createRefreshController(
      {
        async refresh() {
          called = true;
          throw new HttpError(401, "Authentication required.");
        },
      },
      cookieConfig,
    ),
    (_request, response) => response.status(200).end(),
  );
  app.use(testHttpErrorHandler);

  await withServer(app, async (baseUrl) => {
    const rawToken = randomBytes(32).toString("hex");
    const bodyOnly = await fetch(`${baseUrl}/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: rawToken }),
    });
    assert.equal(bodyOnly.status, 401);
    assert.equal(called, false);

    const queryOnly = await fetch(`${baseUrl}/refresh?token=${rawToken}`, {
      method: "POST",
    });
    assert.equal(queryOnly.status, 401);
    assert.equal(called, false);

    const rejected = await fetch(`${baseUrl}/refresh`, {
      method: "POST",
      headers: { cookie: `${REFRESH_COOKIE_NAME}=${rawToken}` },
    });
    assert.equal(rejected.status, 401);
    assert.ok(rejected.headers.get("set-cookie")?.includes("Expires="));
    assert.equal((await rejected.text()).includes(rawToken), false);
    assert.equal(called, true);
  });
});

test("CSRF origin protection rejects absent and untrusted origins", async () => {
  const app = express();
  app.post(
    "/refresh",
    createCsrfOriginMiddleware([allowedOrigin]),
    (_request, response) => response.status(204).end(),
  );
  app.use(testHttpErrorHandler);

  await withServer(app, async (baseUrl) => {
    const absent = await fetch(`${baseUrl}/refresh`, { method: "POST" });
    const nullOrigin = await fetch(`${baseUrl}/refresh`, {
      method: "POST",
      headers: { origin: "null", referer: `${allowedOrigin}/settings` },
    });
    const hostile = await fetch(`${baseUrl}/refresh`, {
      method: "POST",
      headers: { origin: "https://attacker.example.test" },
    });
    const refererOnly = await fetch(`${baseUrl}/refresh`, {
      method: "POST",
      headers: { referer: `${allowedOrigin}/settings` },
    });
    const trusted = await fetch(`${baseUrl}/refresh`, {
      method: "POST",
      headers: {
        origin: allowedOrigin,
        referer: `${allowedOrigin}/settings`,
      },
    });
    assert.equal(absent.status, 403);
    assert.equal(nullOrigin.status, 403);
    assert.equal(hostile.status, 403);
    assert.equal(refererOnly.status, 204);
    assert.equal(trusted.status, 204);
  });
});

test("CORS reflects only allowlisted origins with credentials", async () => {
  const app = express();
  app.use(createCorsMiddleware([allowedOrigin]));
  app.get("/resource", (_request, response) => response.json({ ok: true }));
  app.use(testHttpErrorHandler);

  await withServer(app, async (baseUrl) => {
    const trusted = await fetch(`${baseUrl}/resource`, {
      headers: { origin: allowedOrigin },
    });
    assert.equal(trusted.headers.get("access-control-allow-origin"), allowedOrigin);
    assert.equal(trusted.headers.get("access-control-allow-credentials"), "true");

    const hostile = await fetch(`${baseUrl}/resource`, {
      headers: { origin: "https://attacker.example.test" },
    });
    assert.equal(hostile.status, 403);
    assert.equal(hostile.headers.get("access-control-allow-origin"), null);
  });
});

test("refresh cookie parser rejects duplicates and non-cryptographic formats", () => {
  const request = {
    headers: {
      cookie: `${REFRESH_COOKIE_NAME}=abc; ${REFRESH_COOKIE_NAME}=${"a".repeat(64)}`,
    },
  } as express.Request;
  assert.equal(readRefreshCookie(request), undefined);
  request.headers.cookie = `${REFRESH_COOKIE_NAME}=token-with-invalid-format`;
  assert.equal(readRefreshCookie(request), undefined);
  request.headers.cookie = `${REFRESH_COOKIE_NAME}=${"b".repeat(64)}`;
  assert.equal(readRefreshCookie(request), "b".repeat(64));
});

test("refresh rate limiter allows normal retries before enforcing its budget", async () => {
  const { refreshRateLimiter } = await import(
    "../middlewares/auth-rate-limit.middleware.js"
  );
  const app = express();
  app.post("/refresh", refreshRateLimiter, (_request, response) => {
    response.status(200).end();
  });

  await withServer(app, async (baseUrl) => {
    const statuses: number[] = [];
    for (let index = 0; index < 31; index += 1) {
      const response = await fetch(`${baseUrl}/refresh`, { method: "POST" });
      statuses.push(response.status);
    }
    assert.equal(statuses.filter((status) => status === 200).length, 30);
    assert.equal(statuses[30], 429);
  });
});
