import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import {
  SequelizeAuthPersistence,
  type AuthPersistence,
} from "../repositories/auth.persistence.js";
import { sendVerificationEmail } from "./email.service.js";
import {
  createVerificationToken,
  hashAuthToken,
  isVerificationToken,
} from "../utils/auth-token.js";
import { normalizeEmail, type RegisterRequest } from "../utils/auth-validation.js";

export interface AuthServiceDependencies {
  persistence: AuthPersistence;
  sendEmail: (email: string, fullName: string, token: string) => Promise<void>;
  hashPassword: (password: string) => Promise<string>;
  createToken: () => string;
  hashToken: (token: string) => string;
  now: () => Date;
  logEmailFailure: () => void;
}

export interface RegisterResult {
  user: {
    id: string;
    email: string;
    role: "customer";
    status: "pending_verification";
  };
  verificationEmailSent: boolean;
}

export class AuthService {
  constructor(private readonly dependencies: AuthServiceDependencies) {}

  async register(input: RegisterRequest): Promise<RegisterResult> {
    const email = normalizeEmail(input.email);
    const fullName = input.fullName.trim();
    const token = this.dependencies.createToken();
    const passwordHash = await this.dependencies.hashPassword(input.password);
    const user = await this.dependencies.persistence.createCustomerAccount({
      email,
      passwordHash,
      fullName,
      verificationTokenHash: this.dependencies.hashToken(token),
      verificationExpiresAt: this.getVerificationExpiry(),
    });

    const verificationEmailSent = await this.trySendVerificationEmail(
      user.email,
      fullName,
      token,
    );

    return {
      user: {
        id: user.id,
        email: user.email,
        role: "customer",
        status: "pending_verification",
      },
      verificationEmailSent,
    };
  }

  async verifyEmail(token: string): Promise<boolean> {
    if (!isVerificationToken(token)) {
      return false;
    }

    return this.dependencies.persistence.verifyEmail(
      this.dependencies.hashToken(token),
      this.dependencies.now(),
    );
  }

  async resendVerification(emailInput: string): Promise<void> {
    const email = normalizeEmail(emailInput);
    const token = this.dependencies.createToken();
    const recipient =
      await this.dependencies.persistence.replaceVerificationToken(
        email,
        this.dependencies.hashToken(token),
        this.getVerificationExpiry(),
      );

    if (recipient) {
      await this.trySendVerificationEmail(
        recipient.email,
        recipient.fullName,
        token,
      );
    }
  }

  private getVerificationExpiry(): Date {
    return new Date(
      this.dependencies.now().getTime() +
        env.emailVerificationExpiresInHours * 60 * 60 * 1000,
    );
  }

  private async trySendVerificationEmail(
    email: string,
    fullName: string,
    token: string,
  ): Promise<boolean> {
    try {
      await this.dependencies.sendEmail(email, fullName, token);
      return true;
    } catch {
      this.dependencies.logEmailFailure();
      return false;
    }
  }
}

export const authService = new AuthService({
  persistence: new SequelizeAuthPersistence(),
  sendEmail: sendVerificationEmail,
  hashPassword: (password) => bcrypt.hash(password, env.bcryptSaltRounds),
  createToken: createVerificationToken,
  hashToken: hashAuthToken,
  now: () => new Date(),
  logEmailFailure: () => console.error("Verification email delivery failed"),
});
