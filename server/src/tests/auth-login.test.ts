import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import { test } from "node:test";
import { loginRateLimiter } from "../middlewares/auth-rate-limit.middleware.js";
import type {
  LoginCandidate,
  LoginPersistence,
  LoginUser,
  NewRefreshToken,
} from "../repositories/auth.persistence.js";
import {
  LoginService,
  type LoginServiceConfig,
} from "../services/login.service.js";
import { parseLoginRequest } from "../utils/auth-validation.js";
import { HttpError } from "../utils/http-error.js";

const correctPassword = "correct-password";
const testConfig: Omit<LoginServiceConfig, "jwtAccessSecret"> = {
  jwtAccessExpiresInSeconds: 900,
  jwtRefreshExpiresInDays: 30,
  maximumFailedAttempts: 5,
  lockoutDurationMinutes: 15,
  bcryptSaltRounds: 4,
};

function activeCandidate(passwordHash: string): LoginCandidate {
  return {
    id: "test-user-id",
    email: "customer@example.com",
    passwordHash,
    role: "customer",
    status: "active",
    emailVerifiedAt: new Date("2026-01-01T00:00:00.000Z"),
    lockedUntil: null,
  };
}

class FakeLoginPersistence implements LoginPersistence {
  failedLoginAttempts = 0;
  lockedUntil: Date | null = null;
  lastLoginAt: Date | null = null;
  failureWrites = 0;
  lastEmail: string | undefined;
  storedRefreshToken: NewRefreshToken | undefined;

  constructor(public candidate: LoginCandidate | null) {}

  async findLoginCandidate(
    email: string,
    now: Date,
  ): Promise<LoginCandidate | null> {
    this.lastEmail = email;
    if (!this.candidate || this.candidate.email !== email) {
      return null;
    }

    if (this.lockedUntil && this.lockedUntil <= now) {
      this.failedLoginAttempts = 0;
      this.lockedUntil = null;
    }

    return { ...this.candidate, lockedUntil: this.lockedUntil };
  }

  async recordLoginFailure(
    _userId: string,
    now: Date,
    maximumAttempts: number,
    lockoutDurationMinutes: number,
  ): Promise<void> {
    if (this.lockedUntil && this.lockedUntil > now) {
      return;
    }

    if (this.lockedUntil && this.lockedUntil <= now) {
      this.failedLoginAttempts = 0;
      this.lockedUntil = null;
    }

    this.failureWrites += 1;
    this.failedLoginAttempts += 1;
    if (this.failedLoginAttempts >= maximumAttempts) {
      this.lockedUntil = new Date(
        now.getTime() + lockoutDurationMinutes * 60 * 1000,
      );
    }
  }

  async completeSuccessfulLogin(
    _userId: string,
    now: Date,
    refreshToken: NewRefreshToken,
    expectedPasswordHash: string,
  ): Promise<LoginUser | null> {
    if (
      !this.candidate ||
      this.candidate.status !== "active" ||
      !this.candidate.emailVerifiedAt ||
      this.candidate.passwordHash !== expectedPasswordHash ||
      (this.lockedUntil && this.lockedUntil > now)
    ) {
      return null;
    }

    this.failedLoginAttempts = 0;
    this.lockedUntil = null;
    this.lastLoginAt = now;
    this.storedRefreshToken = refreshToken;
    return {
      id: this.candidate.id,
      email: this.candidate.email,
      role: this.candidate.role,
      fullName: "Customer Name",
    };
  }
}

async function createLoginFixture(
  candidate: LoginCandidate | null | undefined = undefined,
  configOverrides: Partial<LoginServiceConfig> = {},
): Promise<{ service: LoginService; persistence: FakeLoginPersistence; secret: string }> {
  const passwordHash = await bcrypt.hash(correctPassword, testConfig.bcryptSaltRounds);
  const persistence = new FakeLoginPersistence(
    candidate === undefined ? activeCandidate(passwordHash) : candidate,
  );
  const secret = randomBytes(32).toString("hex");
  const config: LoginServiceConfig = {
    ...testConfig,
    jwtAccessSecret: secret,
    ...configOverrides,
  };
  return {
    service: new LoginService(persistence, config),
    persistence,
    secret,
  };
}

async function expectGenericLoginFailure(
  loginAttempt: Promise<unknown>,
): Promise<void> {
  await assert.rejects(
    loginAttempt,
    (error: unknown) =>
      error instanceof HttpError &&
      error.statusCode === 401 &&
      error.message === "Invalid email or password.",
  );
}

test("login request validation normalizes email and requires both fields", () => {
  const parsed = parseLoginRequest({
    email: "  CUSTOMER@Example.COM ",
    password: "pass phrase",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.deepEqual(parsed.value, {
      email: "customer@example.com",
      password: "pass phrase",
    });
  }

  assert.equal(parseLoginRequest({ email: "invalid", password: "x" }).success, false);
  assert.equal(
    parseLoginRequest({ email: "customer@example.com", password: "" }).success,
    false,
  );
  assert.equal(
    parseLoginRequest({
      email: "customer@example.com",
      password: "x",
      role: "admin",
    }).success,
    false,
  );
});

test("active verified user logs in with a safe DTO and receives a short-lived JWT", async () => {
  const { service, persistence, secret } = await createLoginFixture(undefined, {
    maximumFailedAttempts: 5,
  });
  persistence.failedLoginAttempts = 3;

  const result = await service.login(
    " CUSTOMER@EXAMPLE.COM ",
    correctPassword,
  );

  assert.equal(persistence.lastEmail, "customer@example.com");
  assert.equal(persistence.failedLoginAttempts, 0);
  assert.equal(persistence.lockedUntil, null);
  assert.ok(persistence.lastLoginAt instanceof Date);
  assert.deepEqual(result.user, {
    id: "test-user-id",
    email: "customer@example.com",
    role: "customer",
    profile: { fullName: "Customer Name" },
  });
  assert.equal(result.tokenType, "Bearer");
  assert.equal(result.expiresIn, 900);
  assert.match(result.refreshToken, /^[0-9a-f]{64}$/);
  assert.equal(
    result.refreshToken === persistence.storedRefreshToken?.tokenHash,
    false,
  );
  assert.equal(
    persistence.storedRefreshToken?.tokenHash,
    (await import("../utils/auth-token.js")).hashAuthToken(result.refreshToken),
  );
  assert.equal(persistence.storedRefreshToken?.familyId.length, 36);
  assert.equal(
    persistence.storedRefreshToken?.expiresAt.getTime() -
      (persistence.lastLoginAt?.getTime() ?? 0),
    30 * 24 * 60 * 60 * 1000,
  );

  const verifiedToken = jwt.verify(result.accessToken, secret, {
    algorithms: ["HS256"],
  });
  if (typeof verifiedToken === "string") {
    throw new Error("Access token payload was not an object.");
  }
  const payload = verifiedToken;
  assert.equal(payload.sub, "test-user-id");
  assert.equal(payload.role, "customer");
  assert.equal(typeof payload.iat, "number");
  assert.equal(typeof payload.exp, "number");
  assert.equal((payload.exp ?? 0) - (payload.iat ?? 0), 900);
  assert.deepEqual(Object.keys(payload).sort(), ["exp", "iat", "role", "sub"]);
});

test("wrong password and unknown email return the same generic failure", async () => {
  const { service, persistence } = await createLoginFixture();
  await expectGenericLoginFailure(
    service.login("customer@example.com", "wrong-password"),
  );
  assert.equal(persistence.failedLoginAttempts, 1);

  const missingUser = await createLoginFixture(null);
  await expectGenericLoginFailure(
    missingUser.service.login("missing@example.com", "wrong-password"),
  );
  assert.equal(missingUser.persistence.failureWrites, 0);
});

test("login cannot create a session if password reset changed the hash during verification", async () => {
  const { service, persistence } = await createLoginFixture();
  const replacementHash = await bcrypt.hash(
    "password-after-reset",
    testConfig.bcryptSaltRounds,
  );
  const completeLogin = persistence.completeSuccessfulLogin.bind(persistence);
  persistence.completeSuccessfulLogin = async (...args) => {
    if (persistence.candidate) {
      persistence.candidate = {
        ...persistence.candidate,
        passwordHash: replacementHash,
      };
    }
    return completeLogin(...args);
  };

  await expectGenericLoginFailure(
    service.login("customer@example.com", correctPassword),
  );
  assert.equal(persistence.storedRefreshToken, undefined);
});

test("unverified and non-active account statuses are rejected generically", async () => {
  const passwordHash = await bcrypt.hash(correctPassword, testConfig.bcryptSaltRounds);
  const ineligibleCandidates: LoginCandidate[] = [
    { ...activeCandidate(passwordHash), status: "pending_verification" },
    { ...activeCandidate(passwordHash), emailVerifiedAt: null },
    { ...activeCandidate(passwordHash), status: "suspended" },
    { ...activeCandidate(passwordHash), status: "disabled" },
  ];

  for (const candidate of ineligibleCandidates) {
    const persistence = new FakeLoginPersistence(candidate);
    const service = new LoginService(persistence, {
      ...testConfig,
      jwtAccessSecret: randomBytes(32).toString("hex"),
    });

    await expectGenericLoginFailure(
      service.login(candidate.email, correctPassword),
    );
    assert.equal(persistence.failureWrites, 1);
  }
});

test("currently locked account is rejected without another counter increment", async () => {
  const { service, persistence } = await createLoginFixture();
  persistence.failedLoginAttempts = 5;
  persistence.lockedUntil = new Date(Date.now() + 60_000);

  await expectGenericLoginFailure(
    service.login("customer@example.com", correctPassword),
  );
  assert.equal(persistence.failedLoginAttempts, 5);
  assert.equal(persistence.failureWrites, 0);
});

test("expired lockout resets counter before counting the next failure", async () => {
  const { service, persistence } = await createLoginFixture();
  persistence.failedLoginAttempts = 5;
  persistence.lockedUntil = new Date(Date.now() - 60_000);

  await expectGenericLoginFailure(
    service.login("customer@example.com", "wrong-password"),
  );
  assert.equal(persistence.failedLoginAttempts, 1);
  assert.equal(persistence.lockedUntil, null);
});

test("concurrent failures increment atomically and lock at the configured threshold", async () => {
  const { service, persistence } = await createLoginFixture(undefined, {
    maximumFailedAttempts: 3,
    lockoutDurationMinutes: 15,
  });

  await Promise.all(
    Array.from({ length: 5 }, () =>
      expectGenericLoginFailure(
        service.login("customer@example.com", "wrong-password"),
      ),
    ),
  );

  assert.equal(persistence.failedLoginAttempts, 3);
  assert.ok(persistence.lockedUntil instanceof Date);
  assert.ok(persistence.lockedUntil.getTime() > Date.now());
});

test("login service refuses to initialize without a sufficiently strong JWT secret", async () => {
  const { persistence } = await createLoginFixture();

  assert.throws(
    () =>
      new LoginService(persistence, {
        ...testConfig,
        jwtAccessSecret: undefined,
      }),
    /JWT_ACCESS_SECRET must be configured/,
  );
  assert.throws(
    () =>
      new LoginService(persistence, {
        ...testConfig,
        jwtAccessSecret: "too-short",
      }),
    /JWT_ACCESS_SECRET must be configured/,
  );
});

test("login rate limiter returns 429 after the configured request budget", async () => {
  const app = express();
  app.post("/", loginRateLimiter, (_request, response) => {
    response.status(200).json({ status: "success" });
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");

  try {
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Login rate-limit test server did not expose a TCP port.");
    }

    const statuses: number[] = [];
    for (let index = 0; index < 6; index += 1) {
      const response = await fetch(`http://127.0.0.1:${address.port}/`, {
        method: "POST",
      });
      statuses.push(response.status);
    }
    assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);
  } finally {
    server.close();
    await once(server, "close");
  }
});
