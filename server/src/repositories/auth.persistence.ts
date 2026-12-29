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
  PasswordResetToken,
  RefreshToken,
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

export interface PasswordResetRecipient {
  email: string;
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

export interface RefreshTokenReplacement {
  tokenHash: string;
  expiresAt: Date;
}

export interface NewRefreshToken extends RefreshTokenReplacement {
  familyId: string;
}

export interface RefreshSessionUser {
  id: string;
  role: UserRole;
}

export interface AuthenticatedUserRecord {
  id: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerifiedAt: Date | null;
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
  completeSuccessfulLogin(
    userId: string,
    now: Date,
    refreshToken: NewRefreshToken,
    expectedPasswordHash: string,
  ): Promise<LoginUser | null>;
}

export interface PasswordResetPersistence {
  replacePasswordResetToken(
    email: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<PasswordResetRecipient | null>;
  resetPassword(
    tokenHash: string,
    passwordHash: string,
    now: () => Date,
  ): Promise<boolean>;
}

export interface PasswordChangePersistence {
  findCurrentPasswordHash(userId: string): Promise<string | null>;
  updatePasswordAfterCurrentCheck(
    userId: string,
    expectedPasswordHash: string,
    newPasswordHash: string,
    now: () => Date,
  ): Promise<"updated" | "account-unavailable" | "password-changed">;
}

export interface RefreshTokenPersistence {
  rotateRefreshToken(
    tokenHash: string,
    replacement: RefreshTokenReplacement,
    now: Date,
  ): Promise<RefreshSessionUser | null>;
  revokeRefreshTokenFamily(tokenHash: string, now: Date): Promise<void>;
}

export interface AuthenticatedUserPersistence {
  findCurrentUserById(userId: string): Promise<AuthenticatedUserRecord | null>;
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
  implements
    AuthPersistence,
    LoginPersistence,
    PasswordResetPersistence,
    PasswordChangePersistence,
    RefreshTokenPersistence,
    AuthenticatedUserPersistence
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

  async replacePasswordResetToken(
    email: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<PasswordResetRecipient | null> {
    return getSequelize().transaction(async (transaction) => {
      const user = await User.unscoped().findOne({
        where: {
          [Op.and]: [
            emailEquals(email),
            { status: "active", emailVerifiedAt: { [Op.not]: null } },
          ],
        },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!user) {
        return null;
      }

      await PasswordResetToken.unscoped().destroy({
        where: { userId: user.id, usedAt: null },
        transaction,
      });

      await PasswordResetToken.create(
        {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
        { transaction },
      );

      return { email: user.email };
    });
  }

  async resetPassword(
    tokenHash: string,
    passwordHash: string,
    now: () => Date,
  ): Promise<boolean> {
    return getSequelize().transaction(async (transaction) => {
      const candidate = await PasswordResetToken.unscoped().findOne({
        where: { tokenHash },
        attributes: ["id", "userId"],
        transaction,
      });
      if (!candidate) {
        return false;
      }

      const user = await User.unscoped().findByPk(candidate.userId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!user) {
        return false;
      }

      const token = await PasswordResetToken.unscoped().findByPk(candidate.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (
        !token ||
        token.userId !== user.id ||
        token.tokenHash !== tokenHash ||
        token.usedAt
      ) {
        return false;
      }

      const resetAt = now();
      if (token.expiresAt <= resetAt) {
        return false;
      }

      if (user.status !== "active" || !user.emailVerifiedAt) {
        await token.update({ usedAt: resetAt }, { transaction });
        return false;
      }

      await this.updatePasswordAndRevokeRefreshTokens(
        user,
        passwordHash,
        resetAt,
        transaction,
      );
      await token.update({ usedAt: resetAt }, { transaction });

      return true;
    });
  }

  async findCurrentPasswordHash(userId: string): Promise<string | null> {
    const user = await User.unscoped().findByPk(userId, {
      attributes: ["id", "passwordHash", "status", "emailVerifiedAt"],
    });
    if (!user || user.status !== "active" || !user.emailVerifiedAt) {
      return null;
    }

    return user.passwordHash;
  }

  async updatePasswordAfterCurrentCheck(
    userId: string,
    expectedPasswordHash: string,
    newPasswordHash: string,
    now: () => Date,
  ): Promise<"updated" | "account-unavailable" | "password-changed"> {
    return getSequelize().transaction(async (transaction) => {
      const user = await User.unscoped().findByPk(userId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!user || user.status !== "active" || !user.emailVerifiedAt) {
        return "account-unavailable";
      }
      if (user.passwordHash !== expectedPasswordHash) {
        return "password-changed";
      }

      await this.updatePasswordAndRevokeRefreshTokens(
        user,
        newPasswordHash,
        now(),
        transaction,
      );
      return "updated";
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

  async findCurrentUserById(
    userId: string,
  ): Promise<AuthenticatedUserRecord | null> {
    const user = await User.findByPk(userId);
    if (!user) {
      return null;
    }

    const profile = await UserProfile.findOne({
      where: { userId: user.id },
      attributes: ["fullName"],
    });

    return {
      id: user.id,
      email: user.email,
      fullName: profile?.fullName ?? null,
      role: user.role,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
    };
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
    refreshToken: NewRefreshToken,
    expectedPasswordHash: string,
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
        user.passwordHash !== expectedPasswordHash ||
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
      await RefreshToken.create(
        {
          userId: user.id,
          tokenHash: refreshToken.tokenHash,
          familyId: refreshToken.familyId,
          expiresAt: refreshToken.expiresAt,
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

  async rotateRefreshToken(
    tokenHash: string,
    replacement: RefreshTokenReplacement,
    now: Date,
  ): Promise<RefreshSessionUser | null> {
    return getSequelize().transaction(async (transaction) => {
      const candidate = await RefreshToken.unscoped().findOne({
        where: { tokenHash },
        attributes: ["id", "userId"],
        transaction,
      });
      if (!candidate) {
        return null;
      }

      const user = await User.unscoped().findByPk(candidate.userId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!user) {
        return null;
      }

      const token = await RefreshToken.unscoped().findByPk(candidate.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!token || token.userId !== user.id) {
        return null;
      }

      const tokenFromAnotherUser = await RefreshToken.unscoped().findOne({
        where: {
          familyId: token.familyId,
          userId: { [Op.ne]: user.id },
        },
        attributes: ["id"],
        transaction,
      });
      if (tokenFromAnotherUser) {
        await this.revokeFamilyForUser(
          token.userId,
          token.familyId,
          now,
          transaction,
        );
        return null;
      }

      if (token.revokedAt) {
        await this.revokeFamilyForUser(
          token.userId,
          token.familyId,
          now,
          transaction,
        );
        return null;
      }

      if (token.expiresAt <= now) {
        return null;
      }

      if (user.status !== "active" || !user.emailVerifiedAt) {
        await this.revokeFamilyForUser(
          token.userId,
          token.familyId,
          now,
          transaction,
        );
        return null;
      }

      const replacementToken = await RefreshToken.create(
        {
          userId: user.id,
          tokenHash: replacement.tokenHash,
          familyId: token.familyId,
          expiresAt: replacement.expiresAt,
        },
        { transaction },
      );
      await token.update(
        {
          revokedAt: now,
          replacedByTokenId: replacementToken.id,
        },
        { transaction },
      );

      return { id: user.id, role: user.role };
    });
  }

  async revokeRefreshTokenFamily(
    tokenHash: string,
    now: Date,
  ): Promise<void> {
    await getSequelize().transaction(async (transaction) => {
      const candidate = await RefreshToken.unscoped().findOne({
        where: { tokenHash },
        attributes: ["id", "userId"],
        transaction,
      });
      if (!candidate) {
        return;
      }

      const user = await User.unscoped().findByPk(candidate.userId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!user) {
        return;
      }

      const token = await RefreshToken.unscoped().findByPk(candidate.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!token || token.userId !== user.id) {
        return;
      }

      await this.revokeFamilyForUser(
        token.userId,
        token.familyId,
        now,
        transaction,
      );
    });
  }

  private async revokeFamilyForUser(
    userId: string,
    familyId: string,
    now: Date,
    transaction: Transaction,
  ): Promise<void> {
    await RefreshToken.unscoped().update(
      { revokedAt: now },
      {
        where: { userId, familyId, revokedAt: null },
        transaction,
      },
    );
  }

  private async updatePasswordAndRevokeRefreshTokens(
    user: User,
    passwordHash: string,
    changedAt: Date,
    transaction: Transaction,
  ): Promise<void> {
    await user.update(
      { passwordHash, passwordChangedAt: changedAt },
      { transaction },
    );
    await RefreshToken.unscoped().update(
      { revokedAt: changedAt },
      {
        where: {
          userId: user.id,
          revokedAt: null,
          expiresAt: { [Op.gt]: changedAt },
        },
        transaction,
      },
    );
  }
}
