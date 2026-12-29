import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import { test } from "node:test";
import { createChangePasswordController } from "../controllers/change-password.controller.js";
import { createAuthenticateMiddleware } from "../middlewares/authenticate.middleware.js";
import type {
  AuthenticatedUserPersistence,
  AuthenticatedUserRecord,
  PasswordChangePersistence,
  PasswordResetPersistence,
  PasswordResetRecipient,
  RefreshSessionUser,
  RefreshTokenPersistence,
  RefreshTokenReplacement,
} from "../repositories/auth.persistence.js";
import {
  ChangePasswordService,
  type ChangePasswordResult,
} from "../services/change-password.service.js";
import { PasswordResetService } from "../services/password-reset.service.js";
import { RefreshTokenService } from "../services/refresh-token.service.js";
import { hashAuthToken, isVerificationToken } from "../utils/auth-token.js";
import { parseChangePasswordRequest } from "../utils/auth-validation.js";
import { HttpError } from "../utils/http-error.js";

const userId = randomUUID();
const jwtSecret = randomBytes(32).toString("hex");
const currentPassword = "current-password";
const resetToken = "b".repeat(64);
const now = new Date("2026-03-10T12:00:00.000Z");

interface FakeUser extends AuthenticatedUserRecord {
  passwordHash: string;
  passwordChangedAt: Date | null;
}

interface FakeResetToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
}

interface FakeRefreshToken {
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedByTokenHash: string | null;
}

class FakePasswordPersistence
  implements
    AuthenticatedUserPersistence,
    PasswordChangePersistence,
    PasswordResetPersistence,
    RefreshTokenPersistence
{
  user: FakeUser;
  readonly resetTokens = new Map<string, FakeResetToken>();
  readonly refreshTokens = new Map<string, FakeRefreshToken>();
  mutationCount = 0;
  private lockTail: Promise<void> = Promise.resolve();
  private nextTokenId = 1;

  constructor(passwordHash: string) {
    this.user = {
      id: userId,
      email: "customer@example.com",
      fullName: "Customer Name",
      role: "customer",
      status: "active",
      emailVerifiedAt: new Date("2026-01-01T00:00:00.000Z"),
      passwordHash,
      passwordChangedAt: null,
    };
  }

  async findCurrentUserById(id: string): Promise<AuthenticatedUserRecord | null> {
    return id === this.user.id ? { ...this.user } : null;
  }

  async findCurrentPasswordHash(id: string): Promise<string | null> {
    if (
      id !== this.user.id ||
      this.user.status !== "active" ||
      !this.user.emailVerifiedAt
    ) {
      return null;
    }
    return this.user.passwordHash;
  }

  async updatePasswordAfterCurrentCheck(
    id: string,
    expectedPasswordHash: string,
    newPasswordHash: string,
    getCurrentTime: () => Date,
  ): Promise<"updated" | "account-unavailable" | "password-changed"> {
    return this.withUserLock(async () => {
      if (
        id !== this.user.id ||
        this.user.status !== "active" ||
        !this.user.emailVerifiedAt
      ) {
        return "account-unavailable";
      }
      if (this.user.passwordHash !== expectedPasswordHash) {
        return "password-changed";
      }

      this.updatePasswordAndRevoke(newPasswordHash, getCurrentTime());
      return "updated";
    });
  }

  async replacePasswordResetToken(
    email: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<PasswordResetRecipient | null> {
    if (
      email !== this.user.email ||
      this.user.status !== "active" ||
      !this.user.emailVerifiedAt
    ) {
      return null;
    }
    for (const [hash, token] of this.resetTokens) {
      if (token.userId === this.user.id && !token.usedAt) {
        this.resetTokens.delete(hash);
      }
    }
    this.resetTokens.set(tokenHash, {
      id: `reset-${this.nextTokenId++}`,
      userId: this.user.id,
      tokenHash,
      expiresAt,
      usedAt: null,
    });
    return { email: this.user.email };
  }

  async resetPassword(
    tokenHash: string,
    passwordHash: string,
    getCurrentTime: () => Date,
  ): Promise<boolean> {
    return this.withUserLock(async () => {
      const token = this.resetTokens.get(tokenHash);
      const resetAt = getCurrentTime();
      if (
        !token ||
        token.userId !== this.user.id ||
        token.usedAt ||
        token.expiresAt <= resetAt ||
        this.user.status !== "active" ||
        !this.user.emailVerifiedAt
      ) {
        return false;
      }
      this.updatePasswordAndRevoke(passwordHash, resetAt);
      token.usedAt = resetAt;
      return true;
    });
  }

  async rotateRefreshToken(
    tokenHash: string,
    replacement: RefreshTokenReplacement,
    currentTime: Date,
  ): Promise<RefreshSessionUser | null> {
    const token = this.refreshTokens.get(tokenHash);
    if (!token || token.revokedAt || token.expiresAt <= currentTime) {
      return null;
    }
    if (
      this.user.status !== "active" ||
      !this.user.emailVerifiedAt ||
      token.userId !== this.user.id
    ) {
      return null;
    }

    token.revokedAt = currentTime;
    token.replacedByTokenHash = replacement.tokenHash;
    this.refreshTokens.set(replacement.tokenHash, {
      userId: token.userId,
      tokenHash: replacement.tokenHash,
      familyId: token.familyId,
      expiresAt: replacement.expiresAt,
      revokedAt: null,
      replacedByTokenHash: null,
    });
    return { id: this.user.id, role: this.user.role };
  }

  async revokeRefreshTokenFamily(
    tokenHash: string,
    currentTime: Date,
  ): Promise<void> {
    const token = this.refreshTokens.get(tokenHash);
    if (!token) {
      return;
    }
    for (const stored of this.refreshTokens.values()) {
      if (stored.userId === token.userId && stored.familyId === token.familyId) {
        stored.revokedAt = currentTime;
      }
    }
  }

  seedRefreshToken(
    rawToken: string,
    familyId: string,
    expiresAt: Date,
    tokenUserId = this.user.id,
  ): FakeRefreshToken {
    const tokenHash = hashAuthToken(rawToken);
    const token: FakeRefreshToken = {
      userId: tokenUserId,
      tokenHash,
      familyId,
      expiresAt,
      revokedAt: null,
      replacedByTokenHash: null,
    };
    this.refreshTokens.set(tokenHash, token);
    return token;
  }

  seedResetToken(rawToken: string, expiresAt: Date): FakeResetToken {
    const tokenHash = hashAuthToken(rawToken);
    const token: FakeResetToken = {
      id: `reset-${this.nextTokenId++}`,
      userId: this.user.id,
      tokenHash,
      expiresAt,
      usedAt: null,
    };
    this.resetTokens.set(tokenHash, token);
    return token;
  }

  private updatePasswordAndRevoke(
    passwordHash: string,
    changedAt: Date,
  ): void {
    this.user.passwordHash = passwordHash;
    this.user.passwordChangedAt = changedAt;
    this.mutationCount += 1;
    for (const token of this.refreshTokens.values()) {
      if (
        token.userId === this.user.id &&
        !token.revokedAt &&
        token.expiresAt > changedAt
      ) {
        token.revokedAt = changedAt;
      }
    }
  }

  private async withUserLock<T>(action: () => Promise<T>): Promise<T> {
    const previous = this.lockTail;
    let release = (): void => undefined;
    this.lockTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await action();
    } finally {
      release();
    }
  }
}

function createChangePasswordService(
  persistence: FakePasswordPersistence,
): ChangePasswordService {
  return new ChangePasswordService(persistence, {
    bcryptSaltRounds: 4,
    now: () => new Date(now),
  });
}

function createResetService(
  persistence: FakePasswordPersistence,
): PasswordResetService {
  return new PasswordResetService({
    persistence,
    sendEmail: async () => undefined,
    hashPassword: (password) => bcrypt.hash(password, 4),
    createToken: () => resetToken,
    hashToken: hashAuthToken,
    isToken: isVerificationToken,
    now: () => new Date(now),
    expiresInMinutes: 30,
    logEmailFailure: () => undefined,
  });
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
      throw new Error("Change-password test server did not expose a TCP port.");
    }
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

function accessToken(): string {
  return jwt.sign({ role: "customer" }, jwtSecret, {
    algorithm: "HS256",
    subject: userId,
    expiresIn: 300,
  });
}

function createChangePasswordApp(
  persistence: FakePasswordPersistence,
  service: ChangePasswordService,
): express.Express {
  const app = express();
  app.use(express.json());
  app.patch(
    "/api/auth/change-password",
    createAuthenticateMiddleware(persistence, jwtSecret),
    createChangePasswordController(service),
  );
  return app;
}

async function postChangePassword(
  baseUrl: string,
  body: unknown,
  authorization = `Bearer ${accessToken()}`,
): Promise<Response> {
  return fetch(`${baseUrl}/api/auth/change-password`, {
    method: "PATCH",
    headers: {
      authorization,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

async function createFixture() {
  const passwordHash = await bcrypt.hash(currentPassword, 4);
  const persistence = new FakePasswordPersistence(passwordHash);
  return {
    persistence,
    service: createChangePasswordService(persistence),
  };
}

test("change-password request validation requires fields and follows reset password limits", () => {
  const valid = {
    current_password: currentPassword,
    new_password: "new-password",
    confirm_password: "new-password",
  };
  assert.equal(parseChangePasswordRequest(valid).success, true);
  assert.equal(
    parseChangePasswordRequest({
      ...valid,
      current_password: "",
    }).success,
    false,
  );
  assert.equal(
    parseChangePasswordRequest({
      ...valid,
      new_password: "short",
      confirm_password: "short",
    }).success,
    false,
  );
  assert.equal(
    parseChangePasswordRequest({
      ...valid,
      new_password: "é".repeat(37),
      confirm_password: "é".repeat(37),
    }).success,
    false,
  );
  assert.equal(
    parseChangePasswordRequest({
      ...valid,
      new_password: "é".repeat(36),
      confirm_password: "é".repeat(36),
    }).success,
    true,
  );
  assert.equal(
    parseChangePasswordRequest({
      ...valid,
      confirm_password: "different-password",
    }).success,
    false,
  );
  assert.equal(
    parseChangePasswordRequest({ ...valid, user_id: randomUUID() }).success,
    false,
  );
});

test("change-password rejects missing and invalid access tokens before reaching the controller", async () => {
  const { persistence, service } = await createFixture();
  const app = createChangePasswordApp(persistence, service);
  const body = {
    current_password: currentPassword,
    new_password: "new-password",
    confirm_password: "new-password",
  };

  await withServer(app, async (baseUrl) => {
    const missing = await postChangePassword(baseUrl, body, "");
    const invalid = await postChangePassword(baseUrl, body, "Bearer invalid");
    for (const response of [missing, invalid]) {
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), {
        status: "error",
        message: "Authentication required.",
      });
    }
  });

  assert.equal(persistence.mutationCount, 0);
});

test("change-password updates bcrypt hash and timestamp and revokes all active user refresh tokens", async () => {
  const { persistence, service } = await createFixture();
  const ownActive = persistence.seedRefreshToken(
    "a".repeat(64),
    randomUUID(),
    new Date(now.getTime() + 60_000),
  );
  const anotherOwnActive = persistence.seedRefreshToken(
    "c".repeat(64),
    randomUUID(),
    new Date(now.getTime() + 60_000),
  );
  const ownExpired = persistence.seedRefreshToken(
    "d".repeat(64),
    randomUUID(),
    new Date(now.getTime() - 60_000),
  );
  const otherUserActive = persistence.seedRefreshToken(
    "e".repeat(64),
    randomUUID(),
    new Date(now.getTime() + 60_000),
    randomUUID(),
  );

  const result = await service.changePassword(
    userId,
    currentPassword,
    "new-password",
  );

  assert.equal(result, "updated");
  assert.equal(
    await bcrypt.compare("new-password", persistence.user.passwordHash),
    true,
  );
  assert.equal(
    await bcrypt.compare(currentPassword, persistence.user.passwordHash),
    false,
  );
  assert.equal(persistence.user.passwordChangedAt?.getTime(), now.getTime());
  assert.ok(ownActive.revokedAt);
  assert.ok(anotherOwnActive.revokedAt);
  assert.equal(ownExpired.revokedAt, null);
  assert.equal(otherUserActive.revokedAt, null);
  assert.equal(persistence.user.email, "customer@example.com");
  assert.equal(persistence.user.role, "customer");
  assert.equal(persistence.user.status, "active");
  assert.equal(persistence.user.fullName, "Customer Name");
});

test("incorrect current password does not mutate password or refresh sessions", async () => {
  const { persistence, service } = await createFixture();
  const activeToken = persistence.seedRefreshToken(
    "f".repeat(64),
    randomUUID(),
    new Date(now.getTime() + 60_000),
  );
  const originalHash = persistence.user.passwordHash;

  const result = await service.changePassword(
    userId,
    "incorrect-current-password",
    "new-password",
  );

  assert.equal(result, "current-password-invalid");
  assert.equal(persistence.mutationCount, 0);
  assert.equal(persistence.user.passwordHash, originalHash);
  assert.equal(persistence.user.passwordChangedAt, null);
  assert.equal(activeToken.revokedAt, null);
});

test("change-password refuses an account that became inactive", async () => {
  const { persistence, service } = await createFixture();
  persistence.user.status = "suspended";

  const result = await service.changePassword(
    userId,
    currentPassword,
    "new-password",
  );

  assert.equal(result, "account-unavailable");
  assert.equal(persistence.mutationCount, 0);
  assert.equal(persistence.user.passwordChangedAt, null);
});

test("new password cannot equal the current password and invalid input never mutates state", async () => {
  const { persistence, service } = await createFixture();
  const unchangedHash = persistence.user.passwordHash;
  const result = await service.changePassword(
    userId,
    currentPassword,
    currentPassword,
  );
  assert.equal(result, "same-password");
  assert.equal(persistence.user.passwordHash, unchangedHash);
  assert.equal(persistence.mutationCount, 0);

  const app = createChangePasswordApp(persistence, service);
  const invalidBodies = [
    { current_password: currentPassword, new_password: "short", confirm_password: "short" },
    {
      current_password: currentPassword,
      new_password: "é".repeat(37),
      confirm_password: "é".repeat(37),
    },
    {
      current_password: currentPassword,
      new_password: "new-password",
      confirm_password: "not-the-same",
    },
  ];

  await withServer(app, async (baseUrl) => {
    for (const body of invalidBodies) {
      const response = await postChangePassword(baseUrl, body);
      assert.equal(response.status, 400);
      assert.equal((await response.json()).status, "error");
    }
  });
  assert.equal(persistence.mutationCount, 0);
});

test("successful controller response is safe and old refresh tokens fail afterward", async () => {
  const { persistence, service } = await createFixture();
  const oldRefreshToken = "g".repeat(64);
  persistence.seedRefreshToken(
    oldRefreshToken,
    randomUUID(),
    new Date(Date.now() + 24 * 60 * 60 * 1000),
  );
  const app = createChangePasswordApp(persistence, service);

  await withServer(app, async (baseUrl) => {
    const response = await postChangePassword(baseUrl, {
      current_password: currentPassword,
      new_password: "new-password",
      confirm_password: "new-password",
    });
    const payload = await response.json();
    const serialized = JSON.stringify(payload);

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("set-cookie"), null);
    assert.equal(serialized.includes("password_hash"), false);
    assert.equal(serialized.includes("token_hash"), false);
    assert.equal(serialized.includes("access_token"), false);
    assert.equal(serialized.includes("refresh_token"), false);

    const refreshService = new RefreshTokenService(persistence, {
      jwtAccessSecret: jwtSecret,
      jwtAccessExpiresInSeconds: 900,
      jwtRefreshExpiresInDays: 30,
    });
    await assert.rejects(
      refreshService.refresh(oldRefreshToken),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 401,
    );
  });
});

test("concurrent change-password requests serialize and reject a stale password hash", async () => {
  const { persistence, service } = await createFixture();
  const results: ChangePasswordResult[] = await Promise.all([
    service.changePassword(userId, currentPassword, "first-new-password"),
    service.changePassword(userId, currentPassword, "second-new-password"),
  ]);

  assert.equal(results.filter((result) => result === "updated").length, 1);
  assert.equal(results.filter((result) => result === "password-changed").length, 1);
  assert.equal(persistence.mutationCount, 1);
  assert.ok(persistence.user.passwordChangedAt);
});

test("change-password and reset-password serialize without partial session state", async () => {
  const { persistence, service } = await createFixture();
  const refresh = persistence.seedRefreshToken(
    "h".repeat(64),
    randomUUID(),
    new Date(now.getTime() + 60_000),
  );
  persistence.seedResetToken(
    resetToken,
    new Date(now.getTime() + 60_000),
  );
  const resetService = createResetService(persistence);

  const [changeResult, resetResult] = await Promise.all([
    service.changePassword(userId, currentPassword, "change-password"),
    resetService.resetPassword(resetToken, "reset-password"),
  ]);

  assert.ok(changeResult === "updated" || changeResult === "password-changed");
  assert.equal(resetResult, true);
  assert.ok(persistence.user.passwordChangedAt);
  assert.equal(persistence.resetTokens.get(hashAuthToken(resetToken))?.usedAt?.getTime(), now.getTime());
  assert.ok(refresh.revokedAt);
  const passwordIsChange = await bcrypt.compare(
    "change-password",
    persistence.user.passwordHash,
  );
  const passwordIsReset = await bcrypt.compare(
    "reset-password",
    persistence.user.passwordHash,
  );
  assert.equal(passwordIsChange || passwordIsReset, true);
});
