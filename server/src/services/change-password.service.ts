import bcrypt from "bcryptjs";
import type { PasswordChangePersistence } from "../repositories/auth.persistence.js";

export type ChangePasswordResult =
  | "updated"
  | "account-unavailable"
  | "password-changed"
  | "current-password-invalid"
  | "same-password";

export interface ChangePasswordServiceConfig {
  bcryptSaltRounds: number;
  now: () => Date;
}

export class ChangePasswordService {
  constructor(
    private readonly persistence: PasswordChangePersistence,
    private readonly config: ChangePasswordServiceConfig,
  ) {}

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<ChangePasswordResult> {
    const currentPasswordHash =
      await this.persistence.findCurrentPasswordHash(userId);
    if (!currentPasswordHash) {
      return "account-unavailable";
    }

    if (!(await bcrypt.compare(currentPassword, currentPasswordHash))) {
      return "current-password-invalid";
    }
    if (await bcrypt.compare(newPassword, currentPasswordHash)) {
      return "same-password";
    }

    const newPasswordHash = await bcrypt.hash(
      newPassword,
      this.config.bcryptSaltRounds,
    );
    return this.persistence.updatePasswordAfterCurrentCheck(
      userId,
      currentPasswordHash,
      newPasswordHash,
      this.config.now,
    );
  }
}
