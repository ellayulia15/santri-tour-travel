import assert from "node:assert/strict";
import { once } from "node:events";
import bcrypt from "bcryptjs";
import express from "express";
import type { SendMailOptions } from "nodemailer";
import { test } from "node:test";
import {
  forgotPasswordRateLimiter,
  resetPasswordRateLimiter,
} from "../middlewares/auth-rate-limit.middleware.js";
import type {
  PasswordResetPersistence,
  PasswordResetRecipient,
} from "../repositories/auth.persistence.js";
import {
  createPasswordResetControllers,
  type PasswordResetControllerService,
} from "../controllers/password-reset.controller.js";
import {
  createPasswordResetEmailMessage,
  sendPasswordResetEmail,
} from "../services/email.service.js";
import {
  PasswordResetService,
  type PasswordResetServiceDependencies,
} from "../services/password-reset.service.js";
import { hashAuthToken, isVerificationToken } from "../utils/auth-token.js";
import {
  parseEmailRequest,
  parsePasswordResetRequest,
} from "../utils/auth-validation.js";

const now = new Date("2026-03-10T12:00:00.000Z");
const validToken = "a".repeat(64);
const originalPassword = "old-password";

interface FakeUser {
  id: string;
  email: string;
  passwordHash: string;
  status: "active" | "pending_verification" | "suspended" | "disabled";
  emailVerifiedAt: Date | null;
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
  expiresAt: Date;
  revokedAt: Date | null;
}

class FakePasswordResetPersistence implements PasswordResetPersistence {
  readonly events: string[] = [];
  readonly tokens = new Map<string, FakeResetToken>();
  readonly refreshTokens: FakeRefreshToken[] = [];
  throwDuringRefreshRevocation = false;
  private nextTokenId = 1;

  constructor(
    public user: FakeUser | null = {
      id: "user-1",
      email: "customer@example.com",
      passwordHash: "old-hash",
      status: "active",
      emailVerifiedAt: new Date("2026-01-01T00:00:00.000Z"),
      passwordChangedAt: null,
    },
  ) {}

  async replacePasswordResetToken(
    email: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<PasswordResetRecipient | null> {
    if (
      !this.user ||
      this.user.email !== email ||
      this.user.status !== "active" ||
      !this.user.emailVerifiedAt
    ) {
      return null;
    }

    for (const [hash, token] of this.tokens) {
      if (token.userId === this.user.id && !token.usedAt) {
        this.tokens.delete(hash);
        this.events.push("invalidate");
      }
    }

    const token: FakeResetToken = {
      id: `reset-${this.nextTokenId++}`,
      userId: this.user.id,
      tokenHash,
      expiresAt,
      usedAt: null,
    };
    this.tokens.set(tokenHash, token);
    this.events.push("insert");
    return { email: this.user.email };
  }

  async resetPassword(
    tokenHash: string,
    passwordHash: string,
    getResetAt: () => Date,
  ): Promise<boolean> {
    const resetAt = getResetAt();
    const token = this.tokens.get(tokenHash);
    const user = this.user;
    if (!token || !user || token.userId !== user.id) {
      return false;
    }
    if (token.usedAt || token.expiresAt <= resetAt) {
      return false;
    }
    if (user.status !== "active" || !user.emailVerifiedAt) {
      token.usedAt = resetAt;
      return false;
    }

    const previousPasswordHash = user.passwordHash;
    const previousPasswordChangedAt = user.passwordChangedAt;
    const previousUsedAt = token.usedAt;
    const previousRevocations = this.refreshTokens.map(
      (refreshToken) => refreshToken.revokedAt,
    );

    try {
      user.passwordHash = passwordHash;
      user.passwordChangedAt = resetAt;
      token.usedAt = resetAt;
      for (const refreshToken of this.refreshTokens) {
        if (
          refreshToken.userId === user.id &&
          !refreshToken.revokedAt &&
          refreshToken.expiresAt > resetAt
        ) {
          refreshToken.revokedAt = resetAt;
        }
      }
      if (this.throwDuringRefreshRevocation) {
        throw new Error("simulated database failure");
      }
      return true;
    } catch (error) {
      user.passwordHash = previousPasswordHash;
      user.passwordChangedAt = previousPasswordChangedAt;
      token.usedAt = previousUsedAt;
      this.refreshTokens.forEach((refreshToken, index) => {
        refreshToken.revokedAt = previousRevocations[index] ?? null;
      });
      throw error;
    }
  }
}

function createPasswordResetFixture(
  persistence = new FakePasswordResetPersistence(),
  options: {
    sendEmail?: (email: string, token: string) => Promise<void>;
    createToken?: () => string;
    hashPassword?: (password: string) => Promise<string>;
    onEmailFailure?: () => void;
  } = {},
) {
  const sentEmails: Array<{ email: string; token: string }> = [];
  let emailFailureLogs = 0;
  const dependencies: PasswordResetServiceDependencies = {
    persistence,
    sendEmail:
      options.sendEmail ??
      (async (email, token) => {
        sentEmails.push({ email, token });
      }),
    hashPassword:
      options.hashPassword ??
      (async (password) => `bcrypt-hash:${password}`),
    createToken: options.createToken ?? (() => validToken),
    hashToken: hashAuthToken,
    isToken: isVerificationToken,
    now: () => new Date(now),
    expiresInMinutes: 30,
    logEmailFailure: () => {
      emailFailureLogs += 1;
      options.onEmailFailure?.();
    },
  };

  return {
    service: new PasswordResetService(dependencies),
    persistence,
    sentEmails,
    getEmailFailureLogs: () => emailFailureLogs,
  };
}

async function withServer<T>(
  app: express.Express,
  run: (baseUrl: string) => Promise<T>,
): Promise<T> {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Test server did not expose a TCP port.");
    }
    return await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

function createControllerApp(
  service: PasswordResetControllerService,
): express.Express {
  const app = express();
  app.use(express.json());
  const controllers = createPasswordResetControllers(service);
  app.post("/forgot-password", controllers.forgotPassword);
  app.post("/reset-password", controllers.resetPassword);
  return app;
}

test("forgot-password normalizes email, stores only a hash, and sends the raw token by email", async () => {
  const persistence = new FakePasswordResetPersistence();
  const sentEmails: Array<{ email: string; token: string }> = [];
  const { service } = createPasswordResetFixture(persistence, {
    sendEmail: async (email, token) => {
      persistence.events.push("email");
      sentEmails.push({ email, token });
    },
  });

  await service.requestPasswordReset("  CUSTOMER@Example.COM  ");

  const tokenHash = hashAuthToken(validToken);
  const stored = persistence.tokens.get(tokenHash);
  assert.ok(stored);
  assert.equal(stored.tokenHash, tokenHash);
  assert.notEqual(stored.tokenHash, validToken);
  assert.equal(stored.expiresAt.getTime(), now.getTime() + 30 * 60 * 1000);
  assert.deepEqual(sentEmails, [
    { email: "customer@example.com", token: validToken },
  ]);
  assert.deepEqual(persistence.events, ["insert", "email"]);
});

test("forgot-password invalidates the previous unused token before creating another", async () => {
  const persistence = new FakePasswordResetPersistence();
  const oldHash = hashAuthToken("b".repeat(64));
  persistence.tokens.set(oldHash, {
    id: "old-reset",
    userId: "user-1",
    tokenHash: oldHash,
    expiresAt: new Date(now.getTime() + 60_000),
    usedAt: null,
  });
  const newToken = "c".repeat(64);
  const { service } = createPasswordResetFixture(persistence, {
    createToken: () => newToken,
  });

  await service.requestPasswordReset("customer@example.com");

  assert.deepEqual(persistence.events, ["invalidate", "insert"]);
  assert.equal(persistence.tokens.has(oldHash), false);
  assert.equal(persistence.tokens.has(hashAuthToken(newToken)), true);
});

test("unknown and eligible emails receive the same generic response", async () => {
  const persistence = new FakePasswordResetPersistence();
  const fixture = createPasswordResetFixture(persistence, {
    sendEmail: async () => {
      throw new Error("SMTP failure containing sensitive context");
    },
  });
  const app = createControllerApp(fixture.service);

  await withServer(app, async (baseUrl) => {
    const responses = [];
    for (const email of ["customer@example.com", "missing@example.com"]) {
      responses.push(
        await fetch(`${baseUrl}/forgot-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        }),
      );
    }

    const payloads = await Promise.all(
      responses.map(async (response) => ({
        status: response.status,
        body: await response.json(),
      })),
    );
    assert.deepEqual(payloads[0], payloads[1]);
    assert.equal(payloads[0].status, 202);
    assert.equal(
      JSON.stringify(payloads[0].body).includes(validToken),
      false,
    );
    assert.equal(fixture.getEmailFailureLogs(), 1);
    assert.equal(fixture.sentEmails.length, 0);
  });
});

test("forgot-password skips ineligible accounts and SMTP errors are safely logged", async () => {
  const persistence = new FakePasswordResetPersistence();
  persistence.user = { ...persistence.user!, status: "suspended" };
  const fixture = createPasswordResetFixture(persistence, {
    sendEmail: async () => {
      throw new Error("SMTP failure");
    },
  });

  await fixture.service.requestPasswordReset("customer@example.com");
  assert.equal(persistence.tokens.size, 0);
  assert.equal(fixture.getEmailFailureLogs(), 0);
  assert.equal(fixture.sentEmails.length, 0);

  persistence.user.status = "active";
  await fixture.service.requestPasswordReset("customer@example.com");
  assert.equal(fixture.getEmailFailureLogs(), 1);
});

test("reset-password hashes the new password, consumes the token, and revokes active refresh tokens", async () => {
  const passwordHash = await bcrypt.hash(originalPassword, 4);
  const persistence = new FakePasswordResetPersistence({
    id: "user-1",
    email: "customer@example.com",
    passwordHash,
    status: "active",
    emailVerifiedAt: new Date("2026-01-01T00:00:00.000Z"),
    passwordChangedAt: null,
  });
  const tokenHash = hashAuthToken(validToken);
  persistence.tokens.set(tokenHash, {
    id: "reset-1",
    userId: "user-1",
    tokenHash,
    expiresAt: new Date(now.getTime() + 60_000),
    usedAt: null,
  });
  persistence.refreshTokens.push(
    { userId: "user-1", expiresAt: new Date(now.getTime() + 60_000), revokedAt: null },
    { userId: "user-1", expiresAt: new Date(now.getTime() - 60_000), revokedAt: null },
    { userId: "other-user", expiresAt: new Date(now.getTime() + 60_000), revokedAt: null },
  );
  const { service } = createPasswordResetFixture(persistence, {
    hashPassword: (password) => bcrypt.hash(password, 4),
  });

  assert.equal(await service.resetPassword(validToken, "new-password"), true);
  assert.ok(persistence.user?.passwordChangedAt);
  assert.equal(persistence.user.passwordChangedAt.getTime(), now.getTime());
  assert.equal(
    await bcrypt.compare("new-password", persistence.user.passwordHash),
    true,
  );
  assert.equal(persistence.tokens.get(tokenHash)?.usedAt?.getTime(), now.getTime());
  assert.equal(persistence.refreshTokens[0].revokedAt?.getTime(), now.getTime());
  assert.equal(persistence.refreshTokens[1].revokedAt, null);
  assert.equal(persistence.refreshTokens[2].revokedAt, null);
  assert.equal(await service.resetPassword(validToken, "another-password"), false);
});

test("unknown, expired, used, and ineligible reset tokens do not change the password", async () => {
  const states: Array<{
    label: string;
    token: FakeResetToken | null;
    status?: FakeUser["status"];
    verified?: Date | null;
  }> = [
    { label: "unknown", token: null },
    {
      label: "expired",
      token: {
        id: "expired",
        userId: "user-1",
        tokenHash: hashAuthToken(validToken),
        expiresAt: new Date(now.getTime() - 1),
        usedAt: null,
      },
    },
    {
      label: "used",
      token: {
        id: "used",
        userId: "user-1",
        tokenHash: hashAuthToken(validToken),
        expiresAt: new Date(now.getTime() + 60_000),
        usedAt: new Date(now.getTime() - 1),
      },
    },
    {
      label: "suspended",
      token: {
        id: "suspended",
        userId: "user-1",
        tokenHash: hashAuthToken(validToken),
        expiresAt: new Date(now.getTime() + 60_000),
        usedAt: null,
      },
      status: "suspended",
    },
    {
      label: "pending verification",
      token: {
        id: "pending",
        userId: "user-1",
        tokenHash: hashAuthToken(validToken),
        expiresAt: new Date(now.getTime() + 60_000),
        usedAt: null,
      },
      status: "pending_verification",
    },
    {
      label: "disabled",
      token: {
        id: "disabled",
        userId: "user-1",
        tokenHash: hashAuthToken(validToken),
        expiresAt: new Date(now.getTime() + 60_000),
        usedAt: null,
      },
      status: "disabled",
    },
    {
      label: "unverified",
      token: {
        id: "unverified",
        userId: "user-1",
        tokenHash: hashAuthToken(validToken),
        expiresAt: new Date(now.getTime() + 60_000),
        usedAt: null,
      },
      verified: null,
    },
  ];

  for (const state of states) {
    const persistence = new FakePasswordResetPersistence();
    if (state.token) {
      persistence.tokens.set(state.token.tokenHash, state.token);
    }
    if (state.status) {
      persistence.user!.status = state.status;
    }
    if (state.verified !== undefined) {
      persistence.user!.emailVerifiedAt = state.verified;
    }
    const { service } = createPasswordResetFixture(persistence);
    const result = await service.resetPassword(validToken, "new-password");

    assert.equal(result, false, state.label);
    assert.equal(persistence.user?.passwordHash, "old-hash", state.label);
  }

  for (const status of ["pending_verification", "suspended", "disabled"] as const) {
    const persistence = new FakePasswordResetPersistence({
      id: "user-1",
      email: "customer@example.com",
      passwordHash: "old-hash",
      status,
      emailVerifiedAt: new Date(),
      passwordChangedAt: null,
    });
    const { service, sentEmails } = createPasswordResetFixture(persistence);
    await service.requestPasswordReset("customer@example.com");
    assert.equal(sentEmails.length, 0, status);
  }
});

test("concurrent reset requests can consume a token only once", async () => {
  const persistence = new FakePasswordResetPersistence();
  const tokenHash = hashAuthToken(validToken);
  persistence.tokens.set(tokenHash, {
    id: "reset-1",
    userId: "user-1",
    tokenHash,
    expiresAt: new Date(now.getTime() + 60_000),
    usedAt: null,
  });
  const { service } = createPasswordResetFixture(persistence);

  const results = await Promise.all([
    service.resetPassword(validToken, "new-password"),
    service.resetPassword(validToken, "new-password"),
  ]);

  assert.deepEqual(results.sort(), [false, true]);
});

test("reset transaction rolls back password and token changes if refresh revocation fails", async () => {
  const persistence = new FakePasswordResetPersistence();
  const tokenHash = hashAuthToken(validToken);
  persistence.tokens.set(tokenHash, {
    id: "reset-1",
    userId: "user-1",
    tokenHash,
    expiresAt: new Date(now.getTime() + 60_000),
    usedAt: null,
  });
  persistence.refreshTokens.push({
    userId: "user-1",
    expiresAt: new Date(now.getTime() + 60_000),
    revokedAt: null,
  });
  persistence.throwDuringRefreshRevocation = true;
  const { service } = createPasswordResetFixture(persistence);

  await assert.rejects(service.resetPassword(validToken, "new-password"));
  assert.equal(persistence.user?.passwordHash, "old-hash");
  assert.equal(persistence.user?.passwordChangedAt, null);
  assert.equal(persistence.tokens.get(tokenHash)?.usedAt, null);
  assert.equal(persistence.refreshTokens[0].revokedAt, null);
});

test("reset request validation enforces email, token, matching password, and bcrypt byte limits", () => {
  const parsedEmail = parseEmailRequest({ email: " CUSTOMER@Example.COM " });
  assert.equal(parsedEmail.success, true);
  if (parsedEmail.success) {
    assert.equal(parsedEmail.value.email, "customer@example.com");
  }
  assert.equal(parseEmailRequest({ email: "bad-address" }).success, false);

  const valid = {
    token: validToken,
    password: "password-123",
    confirm_password: "password-123",
  };
  assert.equal(parsePasswordResetRequest(valid).success, true);
  assert.equal(
    parsePasswordResetRequest({
      ...valid,
      token: "not-a-token",
    }).success,
    false,
  );
  assert.equal(
    parsePasswordResetRequest({
      ...valid,
      password: "short",
      confirm_password: "short",
    }).success,
    false,
  );
  assert.equal(
    parsePasswordResetRequest({
      ...valid,
      password: "é".repeat(37),
      confirm_password: "é".repeat(37),
    }).success,
    false,
  );
  assert.equal(
    parsePasswordResetRequest({
      ...valid,
      password: "é".repeat(36),
      confirm_password: "é".repeat(36),
    }).success,
    true,
  );
  assert.equal(
    parsePasswordResetRequest({
      ...valid,
      confirm_password: "different-password",
    }).success,
    false,
  );
});

test("reset email includes a safely encoded link in HTML and text", () => {
  const message = createPasswordResetEmailMessage(
    "noreply@example.com",
    "customer@example.com",
    "token&value",
    "https://travel.example.com",
  );
  const textUrl = message.text.match(/https:\/\/\S+/)?.[0];
  assert.ok(textUrl);
  const parsedUrl = new URL(textUrl);
  assert.equal(parsedUrl.pathname, "/reset-password");
  assert.equal(parsedUrl.searchParams.get("token"), "token&value");
  assert.match(message.html, /token%26value/);
  assert.equal(message.html.includes("token&value"), false);
  assert.equal(message.text.includes("password_hash"), false);
});

test("password reset email sender requires SMTP acceptance", async () => {
  let submittedMessage: SendMailOptions | undefined;
  await sendPasswordResetEmail(
    "customer@example.com",
    validToken,
    {
      sendMail: async (message) => {
        submittedMessage = message;
        return { accepted: ["customer@example.com"] };
      },
    },
    "https://travel.example.com",
    "noreply@example.com",
  );
  assert.equal(submittedMessage?.to, "customer@example.com");
  assert.match(String(submittedMessage?.text), /reset-password\?token=/);

  await assert.rejects(
    sendPasswordResetEmail(
      "customer@example.com",
      validToken,
      { sendMail: async () => ({ accepted: [] }) },
      "https://travel.example.com",
      "noreply@example.com",
    ),
    /SMTP did not accept the password reset recipient/,
  );
});

test("forgot and reset controllers return generic/safe responses without tokens", async () => {
  const fixture = createPasswordResetFixture();
  const app = createControllerApp(fixture.service);

  await withServer(app, async (baseUrl) => {
    const forgotResponse = await fetch(`${baseUrl}/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "customer@example.com" }),
    });
    const forgotPayload = await forgotResponse.json();
    assert.equal(forgotResponse.status, 202);
    assert.equal(JSON.stringify(forgotPayload).includes(validToken), false);

    const resetResponse = await fetch(`${baseUrl}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: validToken,
        password: "new-password",
        confirm_password: "new-password",
      }),
    });
    const resetPayload = await resetResponse.json();
    assert.equal(resetResponse.status, 200);
    assert.equal(JSON.stringify(resetPayload).includes(validToken), false);
    assert.equal(JSON.stringify(resetPayload).includes("token_hash"), false);
    assert.equal(JSON.stringify(resetPayload).includes("password_hash"), false);
    assert.equal(JSON.stringify(resetPayload).includes("access_token"), false);
    assert.equal(resetResponse.headers.get("set-cookie"), null);
  });
});

test("forgot-password and reset-password rate limits return 429 without premature lockout", async () => {
  for (const [path, limiter, limit] of [
    ["/forgot", forgotPasswordRateLimiter, 5],
    ["/reset", resetPasswordRateLimiter, 10],
  ] as const) {
    const app = express();
    app.post(path, limiter, (_request, response) => {
      response.status(200).json({ status: "success" });
    });

    await withServer(app, async (baseUrl) => {
      const statuses: number[] = [];
      for (let index = 0; index <= limit; index += 1) {
        const response = await fetch(`${baseUrl}${path}`, { method: "POST" });
        statuses.push(response.status);
      }
      assert.deepEqual(statuses.slice(0, limit), Array(limit).fill(200));
      assert.equal(statuses.at(-1), 429);
    });
  }
});
