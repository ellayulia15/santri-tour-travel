import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { col, fn, where } from "sequelize";
import { test } from "node:test";
import validator from "validator";

const enabled = process.env.AUTH_INTEGRATION_TESTS === "true";
const explicitOptInMessage =
  "Set AUTH_INTEGRATION_TESTS=true and the dedicated test database, inbox, and SMTP variables to enable this suite.";

function requiredValue(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`Integration test requires ${name}.`);
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredIntegrationConfig(): {
  databaseUrl: string;
  testEmail: string;
} {
  const requiredNames = [
    "AUTH_TEST_DATABASE_URL",
    "AUTH_TEST_DATABASE_CONFIRMATION",
    "AUTH_TEST_EMAIL",
    "AUTH_TEST_EMAIL_CONFIRMATION",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_SECURE",
    "SMTP_USER",
    "SMTP_PASS",
    "SMTP_FROM",
    "FRONTEND_URL",
    "JWT_ACCESS_SECRET",
  ];
  const missing = requiredNames.filter(
    (name) => !process.env[name] || process.env[name]?.trim() === "",
  );
  if (missing.length > 0) {
    throw new Error(
      `Integration test configuration is incomplete: ${missing.join(", ")}`,
    );
  }

  const databaseUrl = requiredValue("AUTH_TEST_DATABASE_URL");
  const testEmail = requiredValue("AUTH_TEST_EMAIL").trim().toLowerCase();

  if (
    process.env.AUTH_TEST_DATABASE_CONFIRMATION !==
    "I_CONFIRM_THIS_IS_A_NON_PRODUCTION_TEST_DATABASE"
  ) {
    throw new Error("Explicit non-production database confirmation is required.");
  }
  if (
    process.env.AUTH_TEST_EMAIL_CONFIRMATION?.trim().toLowerCase() !== testEmail
  ) {
    throw new Error("AUTH_TEST_EMAIL_CONFIRMATION must match AUTH_TEST_EMAIL.");
  }
  if (!validator.isEmail(testEmail)) {
    throw new Error("AUTH_TEST_EMAIL must be a valid controlled test inbox.");
  }

  let testUrl: URL;
  try {
    testUrl = new URL(databaseUrl);
  } catch {
    throw new Error("AUTH_TEST_DATABASE_URL must be a valid PostgreSQL URL.");
  }
  if (
    testUrl.protocol !== "postgres:" &&
    testUrl.protocol !== "postgresql:"
  ) {
    throw new Error("AUTH_TEST_DATABASE_URL must use PostgreSQL.");
  }

  const currentDatabaseUrl = process.env.DATABASE_URL;
  if (
    currentDatabaseUrl &&
    sameDatabaseIdentity(currentDatabaseUrl, databaseUrl)
  ) {
    throw new Error(
      "AUTH_TEST_DATABASE_URL must not point to the configured DATABASE_URL database.",
    );
  }

  return { databaseUrl, testEmail };
}

function sameDatabaseIdentity(first: string, second: string): boolean {
  try {
    const left = new URL(first);
    const right = new URL(second);
    return (
      left.hostname === right.hostname &&
      (left.port || "5432") === (right.port || "5432") &&
      decodeURIComponent(left.pathname) === decodeURIComponent(right.pathname)
    );
  } catch {
    return false;
  }
}

function aliasedTestEmail(
  baseEmail: string,
  purpose: string,
  uniquePart: string,
): string {
  const separator = baseEmail.lastIndexOf("@");
  return `${baseEmail.slice(0, separator)}+auth-${purpose}-${uniquePart}${baseEmail.slice(separator)}`;
}

test(
  "auth integration with dedicated PostgreSQL and SMTP",
  { skip: enabled ? false : explicitOptInMessage },
  async () => {
    const { databaseUrl, testEmail } = requiredIntegrationConfig();
    const originalDatabaseUrl = process.env.DATABASE_URL;
    const originalNodeEnv = process.env.NODE_ENV;
    const createdUserIds: string[] = [];
    let sequelize: import("sequelize").Sequelize | undefined;
    let server: Server | undefined;

    try {
      process.env.DATABASE_URL = databaseUrl;
      process.env.NODE_ENV = "test";

      const { getSequelize } = await import("../config/database.js");
      const { env } = await import("../config/env.js");
      const { createApp } = await import("../app.js");
      const {
        EmailVerificationToken,
        RefreshToken,
        User,
        UserProfile,
      } = await import("../models/user-auth.models.js");
      const { SequelizeAuthPersistence } = await import(
        "../repositories/auth.persistence.js"
      );
      const { AuthService } = await import("../services/auth.service.js");
      const { LoginService } = await import("../services/login.service.js");
      const { sendVerificationEmail } = await import(
        "../services/email.service.js"
      );
      const { hashAuthToken } = await import("../utils/auth-token.js");
      const { HttpError } = await import("../utils/http-error.js");

      const integrationOrigin = env.corsAllowedOrigins[0];
      if (!integrationOrigin) {
        throw new Error(
          "The test environment must allow at least one configured CORS origin.",
        );
      }

      sequelize = getSequelize();
      try {
        await sequelize.authenticate();
        await Promise.all([
          sequelize.getQueryInterface().describeTable("users"),
          sequelize.getQueryInterface().describeTable("user_profiles"),
          sequelize
            .getQueryInterface()
            .describeTable("email_verification_tokens"),
          sequelize.getQueryInterface().describeTable("refresh_tokens"),
        ]);
      } catch {
        throw new Error(
          "The configured test database is unavailable or lacks the required existing auth tables; no migration was run.",
        );
      }

      const preexistingInboxUser = await User.unscoped().findOne({
        where: where(fn("LOWER", col("email")), testEmail),
      });
      if (preexistingInboxUser) {
        throw new Error(
          "The controlled test inbox already has a database account; the suite will not alter it.",
        );
      }

      const uniquePart = randomUUID();
      const plainPassword = `Integration-${uniquePart}`;
      let deliveredVerificationToken: string | undefined;
      const persistence = new SequelizeAuthPersistence();
      const smtpAuthService = new AuthService({
        persistence,
        sendEmail: async (email, fullName, token) => {
          await sendVerificationEmail(email, fullName, token);
          deliveredVerificationToken = token;
        },
        hashPassword: (password) =>
          bcrypt.hash(password, env.bcryptSaltRounds),
        createToken: () => randomBytes(32).toString("hex"),
        hashToken: hashAuthToken,
        now: () => new Date(),
        logEmailFailure: () => undefined,
      });

      const registration = await smtpAuthService.register({
        fullName: "Integration Test Customer",
        email: testEmail,
        password: plainPassword,
      });
      createdUserIds.push(registration.user.id);

      assert.equal(registration.verificationEmailSent, true);
      assert.ok(deliveredVerificationToken);
      assert.equal(registration.user.role, "customer");
      assert.equal(registration.user.status, "pending_verification");
      assert.equal(
        JSON.stringify(registration).includes(deliveredVerificationToken),
        false,
      );

      const user = await User.unscoped().findByPk(registration.user.id);
      const profile = await UserProfile.findOne({
        where: { userId: registration.user.id },
      });
      const storedToken = await EmailVerificationToken.unscoped().findOne({
        where: { userId: registration.user.id },
      });

      assert.ok(user, "registered user should be persisted");
      assert.ok(profile, "registered profile should be persisted");
      assert.ok(storedToken, "verification token row should be persisted");
      assert.equal(user.email, testEmail);
      assert.equal(user.role, "customer");
      assert.equal(user.status, "pending_verification");
      assert.equal(user.emailVerifiedAt, null);
      assert.equal(profile.fullName, "Integration Test Customer");
      assert.notEqual(user.passwordHash, plainPassword);
      assert.equal(await bcrypt.compare(plainPassword, user.passwordHash), true);
      assert.match(storedToken.tokenHash, /^[0-9a-f]{64}$/);
      assert.equal(storedToken.tokenHash, hashAuthToken(deliveredVerificationToken));
      assert.notEqual(storedToken.tokenHash, deliveredVerificationToken);

      const app = createApp();
      server = app.listen(0, "127.0.0.1");
      await once(server, "listening");
      const address = server.address();
      if (!address || typeof address === "string") {
        throw new Error("Integration test HTTP server did not expose a TCP port.");
      }
      const port = address.port;

      async function postVerificationToken(token: string): Promise<number> {
        const response = await fetch(
          `http://127.0.0.1:${port}/api/auth/verify-email`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ token }),
          },
        );
        return response.status;
      }

      assert.equal(
        await postVerificationToken(deliveredVerificationToken),
        200,
      );

      const activatedUser = await User.unscoped().findByPk(registration.user.id);
      const usedToken = await EmailVerificationToken.unscoped().findByPk(
        storedToken.id,
      );
      assert.ok(activatedUser);
      assert.ok(activatedUser.emailVerifiedAt instanceof Date);
      assert.equal(activatedUser.status, "active");
      assert.ok(usedToken?.usedAt instanceof Date);
      assert.equal(
        await postVerificationToken(deliveredVerificationToken),
        400,
      );
      assert.equal(
        await postVerificationToken(randomBytes(32).toString("hex")),
        400,
      );

      await activatedUser.update({
        failedLoginAttempts: 2,
        lockedUntil: null,
      });
      const loginResponse = await fetch(
        `http://127.0.0.1:${port}/api/auth/login`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email: testEmail,
            password: plainPassword,
          }),
        },
      );
      if (loginResponse.status !== 200) {
        throw new Error("Active verified test account did not log in.");
      }
      const loginCookie = loginResponse.headers.get("set-cookie");
      const loginCookieMatch =
        loginCookie?.match(/santri_refresh=([0-9a-f]{64})/) ?? null;
      if (!loginCookieMatch) {
        throw new Error("Login response did not set a refresh cookie.");
      }
      const loginRefreshToken = loginCookieMatch[1];
      const loginResponseBody: unknown = await loginResponse.json();
      if (
        !isRecord(loginResponseBody) ||
        !isRecord(loginResponseBody.data) ||
        typeof loginResponseBody.data.access_token !== "string" ||
        !isRecord(loginResponseBody.data.user)
      ) {
        throw new Error("Login response did not contain the safe token DTO.");
      }
      const accessToken = loginResponseBody.data.access_token;
      const accessTokenString = JSON.stringify(loginResponseBody);
      if (
        accessTokenString.includes("passwordHash") ||
        accessTokenString.includes("failedLoginAttempts") ||
        accessTokenString.includes(loginRefreshToken) ||
        accessTokenString.includes("refresh_token") ||
        accessTokenString.includes(plainPassword)
      ) {
        throw new Error("Login response contained an internal or sensitive field.");
      }

      let accessPayload: string | jwt.JwtPayload;
      try {
        accessPayload = jwt.verify(
          accessToken,
          requiredValue("JWT_ACCESS_SECRET"),
          { algorithms: ["HS256"] },
        );
      } catch {
        throw new Error("Login access token failed local signature validation.");
      }
      if (
        typeof accessPayload === "string" ||
        accessPayload.sub !== registration.user.id ||
        accessPayload.role !== "customer" ||
        typeof accessPayload.iat !== "number" ||
        typeof accessPayload.exp !== "number" ||
        accessPayload.exp - accessPayload.iat !== env.jwtAccessExpiresIn
      ) {
        throw new Error("Login access token claims were invalid.");
      }

      const loginRefreshRow = await RefreshToken.unscoped().findOne({
        where: { userId: registration.user.id },
      });
      if (
        !loginRefreshRow ||
        loginRefreshRow.tokenHash !== hashAuthToken(loginRefreshToken) ||
        loginRefreshRow.familyId.length !== 36 ||
        !loginCookie?.includes("HttpOnly") ||
        !loginCookie.includes(`Path=${env.refreshCookie.path}`) ||
        !loginCookie.toLowerCase().includes(`samesite=${env.refreshCookie.sameSite}`)
      ) {
        throw new Error("Login refresh cookie or persisted hash was invalid.");
      }

      const refreshResponse = await fetch(
        `http://127.0.0.1:${port}/api/auth/refresh`,
        {
          method: "POST",
          headers: {
            cookie: `santri_refresh=${loginRefreshToken}`,
            origin: integrationOrigin,
          },
        },
      );
      if (refreshResponse.status !== 200) {
        throw new Error("Valid refresh cookie did not rotate successfully.");
      }
      const rotatedCookie = refreshResponse.headers.get("set-cookie");
      const rotatedCookieMatch =
        rotatedCookie?.match(/santri_refresh=([0-9a-f]{64})/) ?? null;
      if (!rotatedCookieMatch) {
        throw new Error("Refresh response did not set a replacement cookie.");
      }
      const rotatedToken = rotatedCookieMatch[1];
      const refreshResponseBody: unknown = await refreshResponse.json();
      if (
        !isRecord(refreshResponseBody) ||
        JSON.stringify(refreshResponseBody).includes(rotatedToken)
      ) {
        throw new Error("Refresh response exposed the raw refresh token.");
      }
      const rotatedRow = await RefreshToken.unscoped().findOne({
        where: { tokenHash: hashAuthToken(rotatedToken) },
      });
      const revokedLoginRow = await RefreshToken.unscoped().findByPk(
        loginRefreshRow.id,
      );
      if (
        !rotatedRow ||
        !revokedLoginRow ||
        rotatedRow.familyId !== loginRefreshRow.familyId ||
        revokedLoginRow.revokedAt === null ||
        revokedLoginRow.replacedByTokenId !== rotatedRow.id
      ) {
        throw new Error("Refresh token rotation was not persisted atomically.");
      }

      const reusedResponse = await fetch(
        `http://127.0.0.1:${port}/api/auth/refresh`,
        {
          method: "POST",
          headers: {
            cookie: `santri_refresh=${loginRefreshToken}`,
            origin: integrationOrigin,
          },
        },
      );
      if (
        reusedResponse.status !== 401 ||
        !reusedResponse.headers.get("set-cookie")?.includes("Expires=")
      ) {
        throw new Error("Refresh token reuse was not rejected and cleared.");
      }
      const familyRows = await RefreshToken.unscoped().findAll({
        where: { userId: registration.user.id, familyId: loginRefreshRow.familyId },
      });
      if (familyRows.some((token) => token.revokedAt === null)) {
        throw new Error("Reuse detection did not revoke the entire token family.");
      }

      const loggedInUser = await User.unscoped().findByPk(registration.user.id);
      if (
        !loggedInUser ||
        loggedInUser.failedLoginAttempts !== 0 ||
        loggedInUser.lockedUntil !== null ||
        !(loggedInUser.lastLoginAt instanceof Date)
      ) {
        throw new Error("Successful login did not reset account lockout fields.");
      }

      const concurrentLoginEmail = aliasedTestEmail(
        testEmail,
        "concurrent-login",
        randomUUID(),
      );
      const concurrentLoginUser = await sequelize.transaction(
        async (transaction) => {
          const testUser = await User.create(
            {
              email: concurrentLoginEmail,
              passwordHash: await bcrypt.hash(
                plainPassword,
                env.bcryptSaltRounds,
              ),
              role: "customer",
              status: "active",
              emailVerifiedAt: new Date(),
            },
            { transaction },
          );
          await UserProfile.create(
            {
              userId: testUser.id,
              fullName: "Concurrent Login Integration Test",
            },
            { transaction },
          );
          return testUser;
        },
      );
      createdUserIds.push(concurrentLoginUser.id);

      const integrationLoginService = new LoginService(persistence, {
        jwtAccessSecret: env.jwtAccessSecret,
        jwtAccessExpiresInSeconds: env.jwtAccessExpiresIn,
        jwtRefreshExpiresInDays: env.jwtRefreshExpiresInDays,
        maximumFailedAttempts: env.loginMaxFailedAttempts,
        lockoutDurationMinutes: env.loginLockoutDurationMinutes,
        bcryptSaltRounds: env.bcryptSaltRounds,
      });
      const concurrentResults = await Promise.all(
        Array.from(
          { length: env.loginMaxFailedAttempts + 3 },
          async () => {
            try {
              await integrationLoginService.login(
                concurrentLoginEmail,
                "incorrect-integration-password",
              );
              return 200;
            } catch (error) {
              return error instanceof HttpError ? error.statusCode : 500;
            }
          },
        ),
      );
      if (!concurrentResults.every((status) => status === 401)) {
        throw new Error("Concurrent incorrect logins did not fail generically.");
      }

      const lockedTestUser = await User.unscoped().findByPk(
        concurrentLoginUser.id,
      );
      if (
        !lockedTestUser ||
        lockedTestUser.failedLoginAttempts !== env.loginMaxFailedAttempts ||
        !(lockedTestUser.lockedUntil instanceof Date) ||
        lockedTestUser.lockedUntil <= new Date()
      ) {
        throw new Error("Concurrent failed logins did not atomically lock the account.");
      }

      const expiredUserEmail = aliasedTestEmail(
        testEmail,
        "expired",
        randomUUID(),
      );
      const expiredToken = randomBytes(32).toString("hex");
      const createdAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
      const expiresAt = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const expiredUser = await sequelize.transaction(async (transaction) => {
        const testUser = await User.create(
          {
            email: expiredUserEmail,
            passwordHash: await bcrypt.hash(
              plainPassword,
              env.bcryptSaltRounds,
            ),
            role: "customer",
            status: "pending_verification",
            createdAt,
            updatedAt: createdAt,
          },
          { transaction },
        );
        await UserProfile.create(
          {
            userId: testUser.id,
            fullName: "Expired Integration Test",
          },
          { transaction },
        );
        await EmailVerificationToken.create(
          {
            userId: testUser.id,
            tokenHash: hashAuthToken(expiredToken),
            expiresAt,
            createdAt,
            updatedAt: createdAt,
          },
          { transaction },
        );
        return testUser;
      });
      createdUserIds.push(expiredUser.id);

      assert.equal(await postVerificationToken(expiredToken), 400);
      const stillPendingUser = await User.unscoped().findByPk(expiredUser.id);
      assert.equal(stillPendingUser?.status, "pending_verification");
      assert.equal(stillPendingUser?.emailVerifiedAt, null);

      const failedEmail = aliasedTestEmail(
        testEmail,
        "smtp-failure",
        randomUUID(),
      );
      const failingAuthService = new AuthService({
        persistence,
        sendEmail: async () => {
          throw new Error("Simulated SMTP failure");
        },
        hashPassword: (password) =>
          bcrypt.hash(password, env.bcryptSaltRounds),
        createToken: () => randomBytes(32).toString("hex"),
        hashToken: hashAuthToken,
        now: () => new Date(),
        logEmailFailure: () => undefined,
      });

      const failedEmailRegistration = await failingAuthService.register({
        fullName: "SMTP Failure Integration Test",
        email: failedEmail,
        password: plainPassword,
      });
      createdUserIds.push(failedEmailRegistration.user.id);
      assert.equal(failedEmailRegistration.verificationEmailSent, false);

      const persistedAfterEmailFailure = await User.unscoped().findByPk(
        failedEmailRegistration.user.id,
      );
      const failureProfile = await UserProfile.findOne({
        where: { userId: failedEmailRegistration.user.id },
      });
      assert.ok(persistedAfterEmailFailure);
      assert.ok(failureProfile);
      assert.equal(
        persistedAfterEmailFailure.status,
        "pending_verification",
      );
    } finally {
      let cleanupFailed = false;
      if (server) {
        try {
          await new Promise<void>((resolve, reject) => {
            server?.close((error) => {
              if (error) {
                reject(
                  new Error("Integration test HTTP server did not close."),
                );
                return;
              }
              resolve();
            });
          });
        } catch {
          cleanupFailed = true;
        }
      }

      if (sequelize && createdUserIds.length > 0) {
        try {
          const {
            EmailVerificationToken,
            User,
            UserProfile,
          } = await import("../models/user-auth.models.js");
          await sequelize.transaction(async (transaction) => {
            await EmailVerificationToken.unscoped().destroy({
              where: { userId: createdUserIds },
              transaction,
            });
            await UserProfile.destroy({
              where: { userId: createdUserIds },
              transaction,
            });
            await User.unscoped().destroy({
              where: { id: createdUserIds },
              transaction,
            });
          });
        } catch {
          cleanupFailed = true;
        }
      }

      if (sequelize) {
        try {
          await sequelize.close();
        } catch {
          cleanupFailed = true;
        }
      }

      if (originalDatabaseUrl === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = originalDatabaseUrl;
      }
      if (originalNodeEnv === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = originalNodeEnv;
      }

      if (cleanupFailed) {
        throw new Error(
          "Integration cleanup failed; only the test-created user IDs were targeted.",
        );
      }
    }
  },
);
