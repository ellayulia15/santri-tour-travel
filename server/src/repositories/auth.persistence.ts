import {
  Op,
  UniqueConstraintError,
  col,
  fn,
  where,
  type Transaction,
} from "sequelize";
import { getSequelize } from "../config/database.js";
import {
  EmailVerificationToken,
  User,
  UserProfile,
  type UserRole,
  type UserStatus,
} from "../models/user-auth.models.js";
import { HttpError } from "../utils/http-error.js";

export interface CustomerAccountInput {
  email: string;
  passwordHash: string;
  fullName: string;
  verificationTokenHash: string;
  verificationExpiresAt: Date;
}

export interface CreatedCustomer {
  id: string;
  email: string;
}

export interface VerificationRecipient {
  email: string;
  fullName: string;
}

export interface LoginCandidate {
  id: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  lockedUntil: Date | null;
}

export interface LoginUser {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
}

export interface AuthPersistence {
  createCustomerAccount(input: CustomerAccountInput): Promise<CreatedCustomer>;
  verifyEmail(tokenHash: string, now: Date): Promise<boolean>;
  replaceVerificationToken(
    email: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<VerificationRecipient | null>;
}

export interface LoginPersistence {
  findLoginCandidate(email: string, now: Date): Promise<LoginCandidate | null>;
  recordLoginFailure(
    userId: string,
    now: Date,
    maximumAttempts: number,
    lockoutDurationMinutes: number,
  ): Promise<void>;
  completeSuccessfulLogin(userId: string, now: Date): Promise<LoginUser | null>;
}

function emailEquals(email: string) {
  return where(fn("LOWER", col("email")), email);
}

function hasEmailUniqueConstraint(error: unknown): boolean {
  if (!(error instanceof UniqueConstraintError)) {
    return false;
  }

  return [error.parent, error.original].some(
    (parent) =>
      typeof parent === "object" &&
      parent !== null &&
      "constraint" in parent &&
      parent.constraint === "users_email_lower_uq",
  );
}

export class SequelizeAuthPersistence
  implements AuthPersistence, LoginPersistence
{
  async createCustomerAccount(
    input: CustomerAccountInput,
  ): Promise<CreatedCustomer> {
    try {
      return await getSequelize().transaction(
        async (transaction: Transaction) => {
          const existingUser = await User.unscoped().findOne({
            where: emailEquals(input.email),
            transaction,
          });
          if (existingUser) {
            throw new HttpError(409, "An account with this email already exists.");
          }

          const user = await User.create(
            {
              email: input.email,
              passwordHash: input.passwordHash,
              role: "customer",
              status: "pending_verification",
            },
            { transaction },
          );

          await UserProfile.create(
            {
              userId: user.id,
              fullName: input.fullName,
            },
            { transaction },
          );

          await EmailVerificationToken.create(
            {
              userId: user.id,
              tokenHash: input.verificationTokenHash,
              expiresAt: input.verificationExpiresAt,
            },
            { transaction },
          );

          return { id: user.id, email: user.email };
        },
      );
    } catch (error) {
      if (hasEmailUniqueConstraint(error)) {
        throw new HttpError(409, "An account with this email already exists.");
      }
      throw error;
    }
  }

  async verifyEmail(tokenHash: string, now: Date): Promise<boolean> {
    return getSequelize().transaction(async (transaction) => {
      const token = await EmailVerificationToken.unscoped().findOne({
        where: {
          tokenHash,
          usedAt: null,
          expiresAt: { [Op.gt]: now },
        },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!token) {
        return false;
      }

      const [tokenCount] = await EmailVerificationToken.unscoped().update(
        { usedAt: now },
        {
          where: {
            id: token.id,
            usedAt: null,
            expiresAt: { [Op.gt]: now },
          },
          transaction,
        },
      );
      if (tokenCount !== 1) {
        return false;
      }

      const [userCount] = await User.unscoped().update(
        {
          emailVerifiedAt: now,
          status: "active",
        },
        {
          where: {
            id: token.userId,
            status: "pending_verification",
            emailVerifiedAt: null,
          },
          transaction,
        },
      );

      return userCount === 1;
    });
  }

  async replaceVerificationToken(
    email: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<VerificationRecipient | null> {
    return getSequelize().transaction(async (transaction) => {
      const user = await User.unscoped().findOne({
        where: {
          [Op.and]: [
            emailEquals(email),
            { status: "pending_verification", emailVerifiedAt: null },
          ],
        },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!user) {
        return null;
      }

      const profile = await UserProfile.findOne({
        where: { userId: user.id },
        transaction,
      });
      if (!profile) {
        return null;
      }

      await EmailVerificationToken.unscoped().destroy({
        where: { userId: user.id, usedAt: null },
        transaction,
      });

      await EmailVerificationToken.create(
        {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
        { transaction },
      );

      return { email: user.email, fullName: profile.fullName };
    });
  }

  async findLoginCandidate(
    email: string,
    now: Date,
  ): Promise<LoginCandidate | null> {
    return getSequelize().transaction(async (transaction) => {
      const user = await User.unscoped().findOne({
        where: emailEquals(email),
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!user) {
        return null;
      }

      if (user.lockedUntil && user.lockedUntil <= now) {
        await user.update(
          { failedLoginAttempts: 0, lockedUntil: null },
          { transaction },
        );
      }

      return {
        id: user.id,
        email: user.email,
        passwordHash: user.passwordHash,
        role: user.role,
        status: user.status,
        emailVerifiedAt: user.emailVerifiedAt,
        lockedUntil: user.lockedUntil,
      };
    });
  }

  async recordLoginFailure(
    userId: string,
    now: Date,
    maximumAttempts: number,
    lockoutDurationMinutes: number,
  ): Promise<void> {
    await getSequelize().transaction(async (transaction) => {
      const user = await User.unscoped().findByPk(userId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!user || (user.lockedUntil && user.lockedUntil > now)) {
        return;
      }

      const expiredLock = Boolean(user.lockedUntil && user.lockedUntil <= now);
      const failedAttempts = expiredLock ? 0 : user.failedLoginAttempts;
      const nextFailedAttempts = failedAttempts + 1;
      const lockedUntil =
        nextFailedAttempts >= maximumAttempts
          ? new Date(now.getTime() + lockoutDurationMinutes * 60 * 1000)
          : null;

      await user.update(
        {
          failedLoginAttempts: nextFailedAttempts,
          lockedUntil,
        },
        { transaction },
      );
    });
  }

  async completeSuccessfulLogin(
    userId: string,
    now: Date,
  ): Promise<LoginUser | null> {
    return getSequelize().transaction(async (transaction) => {
      const user = await User.unscoped().findByPk(userId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (
        !user ||
        user.status !== "active" ||
        !user.emailVerifiedAt ||
        (user.lockedUntil && user.lockedUntil > now)
      ) {
        return null;
      }

      const profile = await UserProfile.findOne({
        where: { userId: user.id },
        transaction,
      });
      if (!profile) {
        return null;
      }

      await user.update(
        {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: now,
        },
        { transaction },
      );

      return {
        id: user.id,
        email: user.email,
        role: user.role,
        fullName: profile.fullName,
      };
    });
  }
}
