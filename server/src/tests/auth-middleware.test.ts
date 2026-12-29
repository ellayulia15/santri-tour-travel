import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import express from "express";
import jwt from "jsonwebtoken";
import { test } from "node:test";
import { getCurrentUser } from "../controllers/current-user.controller.js";
import { createAuthenticateMiddleware } from "../middlewares/authenticate.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";
import type { AuthenticatedUserRecord } from "../repositories/auth.persistence.js";
import type { AuthenticatedUserPersistence } from "../repositories/auth.persistence.js";
import { USER_ROLES } from "../models/user-auth.models.js";

const jwtSecret = randomBytes(32).toString("hex");
const currentUserId = randomUUID();

class FakeAuthenticatedUserPersistence
  implements AuthenticatedUserPersistence
{
  user: AuthenticatedUserRecord | null = {
    id: currentUserId,
    email: "customer@example.com",
    fullName: "Customer Name",
    role: "customer",
    status: "active",
    emailVerifiedAt: new Date("2026-01-15T12:00:00.000Z"),
  };
  reads = 0;

  async findCurrentUserById(userId: string): Promise<AuthenticatedUserRecord | null> {
    this.reads += 1;
    return this.user?.id === userId ? { ...this.user } : null;
  }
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
      throw new Error("Authentication middleware test server has no TCP port.");
    }
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

function tokenFor(
  role: string = "customer",
  secret: string = jwtSecret,
  expiresIn: number = 300,
): string {
  return jwt.sign({ role }, secret, {
    algorithm: "HS256",
    subject: currentUserId,
    expiresIn,
  });
}

function signRawClaims(
  claims: Record<string, unknown>,
  secret: string = jwtSecret,
): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signingInput = `${header}.${payload}`;
  const signature = createHmac("sha256", secret)
    .update(signingInput)
    .digest("base64url");
  return `${signingInput}.${signature}`;
}

function createCurrentUserApp(
  persistence: AuthenticatedUserPersistence,
): express.Express {
  const app = express();
  const authenticate = createAuthenticateMiddleware(persistence, jwtSecret);
  app.get("/api/auth/me", authenticate, getCurrentUser);
  return app;
}

function createAuthorizationApp(
  persistence: AuthenticatedUserPersistence,
): express.Express {
  const app = express();
  const authenticate = createAuthenticateMiddleware(persistence, jwtSecret);
  app.get(
    "/customer",
    authenticate,
    authorize("customer"),
    (_request, response) => response.status(200).json({ route: "customer" }),
  );
  app.get(
    "/admin",
    authenticate,
    authorize("admin"),
    (_request, response) => response.status(200).json({ route: "admin" }),
  );
  return app;
}

test("authenticate accepts a valid Bearer JWT and attaches only current safe user data", async () => {
  const persistence = new FakeAuthenticatedUserPersistence();
  const app = express();
  const authenticate = createAuthenticateMiddleware(persistence, jwtSecret);
  app.get("/private", authenticate, (request, response) => {
    response.json(request.authUser);
  });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/private`, {
      headers: { authorization: `Bearer ${tokenFor()}` },
    });
    assert.equal(response.status, 200);
    const context: unknown = await response.json();
    assert.deepEqual(context, {
      id: currentUserId,
      email: "customer@example.com",
      fullName: "Customer Name",
      role: "customer",
      status: "active",
      emailVerifiedAt: "2026-01-15T12:00:00.000Z",
    });
  });
});

test("authenticate rejects missing, malformed, expired, wrong-signature, and non-HS256 tokens", async () => {
  const persistence = new FakeAuthenticatedUserPersistence();
  const app = createCurrentUserApp(persistence);
  const wrongAlgorithm = jwt.sign(
    { role: "customer" },
    jwtSecret,
    {
      algorithm: "HS384",
      subject: currentUserId,
      expiresIn: 300,
    },
  );
  const expiredToken = tokenFor("customer", jwtSecret, -1);
  const requests: Array<{ authorization?: string }> = [
    {},
    { authorization: "Basic not-a-bearer" },
    { authorization: "Bearer" },
    { authorization: `Bearer ${tokenFor().slice(0, 20)}` },
    { authorization: `Bearer ${tokenFor("customer", randomBytes(32).toString("hex"))}` },
    { authorization: `Bearer ${expiredToken}` },
    { authorization: `Bearer ${wrongAlgorithm}` },
    { authorization: `Bearer ${tokenFor()} extra` },
  ];

  await withServer(app, async (baseUrl) => {
    for (const headers of requests) {
      const response = await fetch(`${baseUrl}/api/auth/me`, { headers });
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), {
        status: "error",
        message: "Authentication required.",
      });
    }
  });
  assert.equal(persistence.reads, 0);
});

test("authenticate rejects missing, malformed, or unsupported JWT claims", async () => {
  const persistence = new FakeAuthenticatedUserPersistence();
  const app = createCurrentUserApp(persistence);
  const now = Math.floor(Date.now() / 1000);
  const tokens = [
    signRawClaims({ role: "customer", iat: now, exp: now + 300 }),
    signRawClaims({ sub: currentUserId, iat: now, exp: now + 300 }),
    signRawClaims({
      sub: currentUserId,
      role: "customer",
      iat: now,
    }),
    signRawClaims({
      sub: 22,
      role: "customer",
      iat: now,
      exp: now + 300,
    }),
    signRawClaims({
      sub: currentUserId,
      role: "root",
      iat: now,
      exp: now + 300,
    }),
    signRawClaims({
      sub: currentUserId,
      role: "customer",
      iat: "now",
      exp: now + 300,
    }),
    signRawClaims({
      sub: currentUserId,
      role: "customer",
      iat: now,
      exp: "later",
    }),
    signRawClaims({
      sub: currentUserId,
      role: "customer",
      iat: now + 301,
      exp: now + 600,
    }),
  ];

  await withServer(app, async (baseUrl) => {
    for (const token of tokens) {
      const response = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(response.status, 401);
    }
  });
  assert.equal(persistence.reads, 0);
});

test("authenticate rejects unknown, pending, suspended, disabled, and unverified users", async () => {
  const persistence = new FakeAuthenticatedUserPersistence();
  const app = createCurrentUserApp(persistence);
  const validToken = tokenFor();

  await withServer(app, async (baseUrl) => {
    persistence.user = null;
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auth/me`, {
          headers: { authorization: `Bearer ${validToken}` },
        })
      ).status,
      401,
    );

    for (const state of [
      { status: "pending_verification" as const, verified: true },
      { status: "suspended" as const, verified: true },
      { status: "disabled" as const, verified: true },
      { status: "active" as const, verified: false },
    ]) {
      persistence.user = {
        id: currentUserId,
        email: "customer@example.com",
        fullName: "Customer Name",
        role: "customer",
        status: state.status,
        emailVerifiedAt: state.verified ? new Date() : null,
      };
      const response = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { authorization: `Bearer ${validToken}` },
      });
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), {
        status: "error",
        message: "Authentication required.",
      });
    }
  });
});

test("GET /api/auth/me returns safe customer and admin DTOs without mutations", async () => {
  const persistence = new FakeAuthenticatedUserPersistence();
  const initialUser = { ...persistence.user! };
  const app = createCurrentUserApp(persistence);

  await withServer(app, async (baseUrl) => {
    for (const role of USER_ROLES) {
      persistence.user = { ...initialUser, role };
      const response = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { authorization: `Bearer ${tokenFor()}` },
      });
      assert.equal(response.status, 200);
      const body: unknown = await response.json();
      assert.ok(body && typeof body === "object" && "data" in body);
      const data = body.data;
      assert.ok(data && typeof data === "object");
      assert.deepEqual(Object.keys(data).sort(), [
        "email",
        "email_verified_at",
        "full_name",
        "id",
        "role",
        "status",
      ]);
      assert.equal("role" in data && data.role, role);
      const serialized = JSON.stringify(body);
      for (const sensitiveField of [
        "password_hash",
        "passwordHash",
        "token_hash",
        "tokenHash",
        "refresh_token",
        "refreshToken",
        "failed_login_attempts",
        "failedLoginAttempts",
        "locked_until",
        "lockedUntil",
      ]) {
        assert.equal(serialized.includes(sensitiveField), false);
      }
    }
  });

  persistence.user = initialUser;
  assert.deepEqual(persistence.user, initialUser);
  assert.equal(persistence.reads, 2);
});

test("authorization grants only the current database role and returns 401 before role checks", async () => {
  const persistence = new FakeAuthenticatedUserPersistence();
  const app = createAuthorizationApp(persistence);
  const customerToken = tokenFor("customer");
  const adminToken = tokenFor("admin");

  await withServer(app, async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/customer`)).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/admin`, {
          headers: { authorization: `Bearer ${customerToken}` },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/customer`, {
          headers: { authorization: `Bearer ${adminToken}` },
        })
      ).status,
      200,
    );

    persistence.user = { ...persistence.user!, role: "admin" };
    const staleCustomerJwtToAdminRoute = await fetch(`${baseUrl}/admin`, {
      headers: { authorization: `Bearer ${customerToken}` },
    });
    const adminToCustomerRoute = await fetch(`${baseUrl}/customer`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const staleCustomerJwtToCustomerRoute = await fetch(
      `${baseUrl}/customer`,
      { headers: { authorization: `Bearer ${customerToken}` } },
    );
    assert.equal(staleCustomerJwtToAdminRoute.status, 200);
    assert.equal(adminToCustomerRoute.status, 403);
    assert.equal(staleCustomerJwtToCustomerRoute.status, 403);

    persistence.user = { ...persistence.user!, role: "customer" };
    assert.equal(
      (
        await fetch(`${baseUrl}/admin`, {
          headers: { authorization: `Bearer ${adminToken}` },
        })
      ).status,
      403,
    );
  });
});
