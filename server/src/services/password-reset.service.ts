import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import {
  SequelizeAuthPersistence,
  type PasswordResetPersistence,
} from "../repositories/auth.persistence.js";
import { sendPasswordResetEmail } from "./email.service.js";
import {
  createVerificationToken,
  hashAuthToken,
  isVerificationToken,
} from "../utils/auth-token.js";
import { normalizeEmail } from "../utils/auth-validation.js";

export interface PasswordResetServiceDependencies {
  persistence: PasswordResetPersistence;
  sendEmail: (email: string, token: string) => Promise<void>;
  hashPassword: (password: string) => Promise<string>;
  createToken: () => string;
  hashToken: (token: string) => string;
  isToken: (token: string) => boolean;
  now: () => Date;
  expiresInMinutes: number;
  logEmailFailure: () => void;
}

export class PasswordResetService {
  constructor(
    private readonly dependencies: PasswordResetServiceDependencies,
  ) {}

  async requestPasswordReset(emailInput: string): Promise<void> {
    const token = this.dependencies.createToken();
    const recipient =
      await this.dependencies.persistence.replacePasswordResetToken(
        normalizeEmail(emailInput),
        this.dependencies.hashToken(token),
        new Date(
          this.dependencies.now().getTime() +
            this.dependencies.expiresInMinutes * 60 * 1000,
        ),
      );

    if (!recipient) {
      return;
    }

    try {
      await this.dependencies.sendEmail(recipient.email, token);
    } catch {
      this.dependencies.logEmailFailure();
    }
  }

  async resetPassword(token: string, password: string): Promise<boolean> {
    if (!this.dependencies.isToken(token)) {
      return false;
    }

    const passwordHash = await this.dependencies.hashPassword(password);
    return this.dependencies.persistence.resetPassword(
      this.dependencies.hashToken(token),
      passwordHash,
      this.dependencies.now,
    );
  }
}

export const passwordResetService = new PasswordResetService({
  persistence: new SequelizeAuthPersistence(),
  sendEmail: sendPasswordResetEmail,
  hashPassword: (password) => bcrypt.hash(password, env.bcryptSaltRounds),
  createToken: createVerificationToken,
  hashToken: hashAuthToken,
  isToken: isVerificationToken,
  now: () => new Date(),
  expiresInMinutes: env.passwordResetExpiresInMinutes,
  logEmailFailure: () =>
    console.error("Password reset email delivery failed"),
});
