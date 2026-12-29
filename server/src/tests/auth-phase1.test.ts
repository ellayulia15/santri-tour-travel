import assert from "node:assert/strict";
import { once } from "node:events";
import { createHash } from "node:crypto";
import express from "express";
import type { SendMailOptions } from "nodemailer";
import { Sequelize } from "sequelize";
import { test } from "node:test";
import {
  registerRateLimiter,
} from "../middlewares/auth-rate-limit.middleware.js";
import {
  EmailVerificationToken,
  PasswordResetToken,
  RefreshToken,
  User,
  UserProfile,
  initializeUserAuthModels,
} from "../models/user-auth.models.js";
import type {
  AuthPersistence,
  CustomerAccountInput,
  CreatedCustomer,
  VerificationRecipient,
} from "../repositories/auth.persistence.js";
import { AuthService } from "../services/auth.service.js";
import {
  createVerificationEmailMessage,
  sendVerificationEmail,
} from "../services/email.service.js";
import {
  createVerificationToken,
  hashAuthToken,
} from "../utils/auth-token.js";
import {
  parseEmailRequest,
  parseRegisterRequest,
  parseVerifyEmailRequest,
} from "../utils/auth-validation.js";

class FakeAuthPersistence implements AuthPersistence {
  registrationInput: CustomerAccountInput | undefined;
  verifiedHash: string | undefined;
  resendInput:
    | { email: string; tokenHash: string; expiresAt: Date }
    | undefined;
  verificationResult = true;
  recipient: VerificationRecipient | null = {
    email: "customer@example.com",
    fullName: "Customer",
  };

  async createCustomerAccount(
    input: CustomerAccountInput,
  ): Promise<CreatedCustomer> {
    this.registrationInput = input;
    return { id: "customer-id", email: input.email };
  }

  async verifyEmail(tokenHash: string): Promise<boolean> {
    this.verifiedHash = tokenHash;
    return this.verificationResult;
  }

  async replaceVerificationToken(
    email: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<VerificationRecipient | null> {
    this.resendInput = { email, tokenHash, expiresAt };
    return this.recipient;
  }
}

function createTestAuthService(
  persistence: AuthPersistence,
  options: {
    sendEmail?: (email: string, fullName: string, token: string) => Promise<void>;
    createToken?: () => string;
    onEmailFailure?: () => void;
  } = {},
): AuthService {
  return new AuthService({
    persistence,
    sendEmail: options.sendEmail ?? (async () => undefined),
    hashPassword: async (password) => `bcrypt-hash:${password}`,
    createToken: options.createToken ?? (() => "a".repeat(64)),
    hashToken: hashAuthToken,
    now: () => new Date("2026-01-01T00:00:00.000Z"),
    logEmailFailure: options.onEmailFailure ?? (() => undefined),
  });
}

test("register validation normalizes email and rejects role manipulation", () => {
  const valid = parseRegisterRequest({
    full_name: "  Customer Name  ",
    email: "  PERSON@Example.COM ",
    password: "valid-password",
    confirm_password: "valid-password",
  });

  assert.equal(valid.success, true);
  if (valid.success) {
    assert.deepEqual(valid.value, {
      fullName: "Customer Name",
      email: "person@example.com",
      password: "valid-password",
    });
  }

  const manipulatedRole = parseRegisterRequest({
    full_name: "Customer Name",
    email: "person@example.com",
    password: "valid-password",
    confirm_password: "valid-password",
    role: "admin",
  });
  assert.equal(manipulatedRole.success, false);
});

test("register validation rejects invalid email and password edge cases", () => {
  const base = {
    full_name: "Customer",
    email: "person@example.com",
    password: "valid-password",
    confirm_password: "valid-password",
  };

  assert.equal(
    parseRegisterRequest({ ...base, email: "not-an-email" }).success,
    false,
  );
  assert.equal(
    parseRegisterRequest({
      ...base,
      password: "short",
      confirm_password: "short",
    }).success,
    false,
  );
  assert.equal(
    parseRegisterRequest({
      ...base,
      password: "a".repeat(73),
      confirm_password: "a".repeat(73),
    }).success,
    false,
  );
  assert.equal(
    parseRegisterRequest({
      ...base,
      password: "a".repeat(72),
      confirm_password: "a".repeat(72),
    }).success,
    true,
  );
  assert.equal(
    parseRegisterRequest({
      ...base,
      confirm_password: "different-password",
    }).success,
    false,
  );
});

test("email and verification request validation reject unsupported fields", () => {
  assert.equal(parseEmailRequest({ email: "person@example.com" }).success, true);
  assert.equal(
    parseEmailRequest({ email: "person@example.com", role: "admin" }).success,
    false,
  );
  assert.equal(
    parseVerifyEmailRequest({ token: "a".repeat(64) }).success,
    true,
  );
  assert.equal(
    parseVerifyEmailRequest({
      token: "a".repeat(64),
      user_id: "attacker-controlled",
    }).success,
    false,
  );
});

test("verification tokens are cryptographically random-shaped and SHA-256 hashed", () => {
  const token = createVerificationToken();
  assert.match(token, /^[0-9a-f]{64}$/);
  assert.equal(
    hashAuthToken(token),
    createHash("sha256").update(token, "utf8").digest("hex"),
  );
});

test("verification email content escapes names and includes the frontend token link", () => {
  const message = createVerificationEmailMessage(
    "Santri Travel <noreply@example.com>",
    "person@example.com",
    "<Customer>",
    "a".repeat(64),
    "https://travel.example.com",
  );

  assert.match(message.html, /&lt;Customer&gt;/);
  assert.doesNotMatch(message.html, /<Customer>/);
  assert.match(
    message.html,
    /https:\/\/travel\.example\.com\/verify-email\?token=a{64}/,
  );
  assert.match(message.text, /https:\/\/travel\.example\.com\/verify-email\?token=/);
});

test("email service only reports success when SMTP accepts a recipient", async () => {
  let submittedMessage: SendMailOptions | undefined;
  await sendVerificationEmail(
    "person@example.com",
    "Customer",
    "a".repeat(64),
    {
      sendMail: async (message) => {
        submittedMessage = message;
        return { accepted: ["person@example.com"] };
      },
    },
    "https://travel.example.com",
    "noreply@example.com",
  );
  assert.equal(submittedMessage?.to, "person@example.com");

  await assert.rejects(
    sendVerificationEmail(
      "person@example.com",
      "Customer",
      "a".repeat(64),
      { sendMail: async () => ({ accepted: [], rejected: ["person@example.com"] }) },
      "https://travel.example.com",
      "noreply@example.com",
    ),
    /SMTP did not accept the verification recipient/,
  );
});

test("registration persists hashes and reports SMTP failure without exposing secrets", async () => {
  const persistence = new FakeAuthPersistence();
  let emailFailureLogged = false;
  const service = createTestAuthService(persistence, {
    sendEmail: async () => {
      throw new Error("Contains secret SMTP details");
    },
    onEmailFailure: () => {
      emailFailureLogged = true;
    },
  });

  const result = await service.register({
    fullName: "Customer",
    email: " PERSON@example.com ",
    password: "valid-password",
  });

  assert.equal(persistence.registrationInput?.email, "person@example.com");
  assert.equal(
    persistence.registrationInput?.passwordHash,
    "bcrypt-hash:valid-password",
  );
  assert.equal(
    persistence.registrationInput?.verificationTokenHash,
    hashAuthToken("a".repeat(64)),
  );
  assert.deepEqual(result.user, {
    id: "customer-id",
    email: "person@example.com",
    role: "customer",
    status: "pending_verification",
  });
  assert.equal(result.verificationEmailSent, false);
  assert.equal(JSON.stringify(result).includes("valid-password"), false);
  assert.equal(JSON.stringify(result).includes("a".repeat(64)), false);
  assert.equal(emailFailureLogged, true);
});

test("verification delegates only the token hash and rejects malformed tokens", async () => {
  const persistence = new FakeAuthPersistence();
  const service = createTestAuthService(persistence);
  const token = "b".repeat(64);

  assert.equal(await service.verifyEmail(token), true);
  assert.equal(persistence.verifiedHash, hashAuthToken(token));
  assert.equal(await service.verifyEmail("not-a-token"), false);
});

test("concurrent verification attempts can consume a token only once", async () => {
  class OneTimePersistence extends FakeAuthPersistence {
    private used = false;

    override async verifyEmail(): Promise<boolean> {
      if (this.used) {
        return false;
      }
      await Promise.resolve();
      if (this.used) {
        return false;
      }
      this.used = true;
      return true;
    }
  }

  const service = createTestAuthService(new OneTimePersistence());
  const outcomes = await Promise.all([
    service.verifyEmail("d".repeat(64)),
    service.verifyEmail("d".repeat(64)),
  ]);

  assert.deepEqual(outcomes.sort(), [false, true]);
});

test("resend invalidates through persistence and never returns the raw token", async () => {
  const persistence = new FakeAuthPersistence();
  const sentTokens: string[] = [];
  const service = createTestAuthService(persistence, {
    sendEmail: async (_email, _fullName, token) => {
      sentTokens.push(token);
    },
    createToken: () => "c".repeat(64),
  });

  await service.resendVerification(" PERSON@example.com ");

  assert.equal(persistence.resendInput?.email, "person@example.com");
  assert.equal(
    persistence.resendInput?.tokenHash,
    hashAuthToken("c".repeat(64)),
  );
  assert.deepEqual(sentTokens, ["c".repeat(64)]);
});

test("register rate limiter returns 429 after the configured request budget", async () => {
  const app = express();
  app.get("/", registerRateLimiter, (_request, response) => {
    response.status(200).json({ status: "success" });
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");

  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const statuses: number[] = [];
    for (let index = 0; index < 6; index += 1) {
      const response = await fetch(`http://127.0.0.1:${address.port}/`);
      statuses.push(response.status);
    }

    assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);
  } finally {
    server.close();
    await once(server, "close");
  }
});

test("all user-auth models initialize with the expected associations", async () => {
  const sequelize = new Sequelize({
    dialect: "postgres",
    host: "127.0.0.1",
    database: "auth_model_init_test",
    username: "test",
    password: "test",
    logging: false,
  });

  try {
    initializeUserAuthModels(sequelize);

    assert.ok(User.associations.profile);
    assert.ok(UserProfile.associations.user);
    assert.ok(User.associations.emailVerificationTokens);
    assert.ok(EmailVerificationToken.associations.user);
    assert.ok(User.associations.passwordResetTokens);
    assert.ok(PasswordResetToken.associations.user);
    assert.ok(RefreshToken.associations.replacedByToken);
    assert.ok(RefreshToken.associations.replacedTokens);
  } finally {
    await sequelize.close();
  }
});
