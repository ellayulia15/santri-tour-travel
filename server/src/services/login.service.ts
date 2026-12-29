import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type {
  LoginPersistence,
  LoginUser,
} from "../repositories/auth.persistence.js";
import { normalizeEmail } from "../utils/auth-validation.js";
import { HttpError } from "../utils/http-error.js";

const genericLoginFailure = "Invalid email or password.";

export interface LoginServiceConfig {
  jwtAccessSecret: string | undefined;
  jwtAccessExpiresInSeconds: number;
  maximumFailedAttempts: number;
  lockoutDurationMinutes: number;
  bcryptSaltRounds: number;
}

export interface LoginResult {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: {
    id: string;
    email: string;
    role: LoginUser["role"];
    profile: {
      fullName: string;
    };
  };
}

export class LoginService {
  private readonly jwtAccessSecret: string;
  private readonly dummyPasswordHash: Promise<string>;

  constructor(
    private readonly persistence: LoginPersistence,
    private readonly config: LoginServiceConfig,
  ) {
    if (
      !config.jwtAccessSecret ||
      Buffer.byteLength(config.jwtAccessSecret, "utf8") < 32
    ) {
      throw new Error(
        "JWT_ACCESS_SECRET must be configured with at least 32 bytes before login service initialization.",
      );
    }

    this.jwtAccessSecret = config.jwtAccessSecret;
    this.dummyPasswordHash = bcrypt.hash(
      randomBytes(32).toString("hex"),
      config.bcryptSaltRounds,
    );
  }

  async login(emailInput: string, password: string): Promise<LoginResult> {
    const now = new Date();
    const candidate = await this.persistence.findLoginCandidate(
      normalizeEmail(emailInput),
      now,
    );

    if (!candidate) {
      await this.compareWithDummyHash(password);
      throw new HttpError(401, genericLoginFailure);
    }

    if (candidate.lockedUntil && candidate.lockedUntil > now) {
      throw new HttpError(401, genericLoginFailure);
    }

    const accountIsActive =
      candidate.status === "active" &&
      candidate.emailVerifiedAt instanceof Date;
    if (!accountIsActive) {
      await this.compareWithDummyHash(password);
      await this.recordFailure(candidate.id);
      throw new HttpError(401, genericLoginFailure);
    }

    const passwordMatches = await bcrypt.compare(
      password,
      candidate.passwordHash,
    );
    if (!passwordMatches) {
      await this.recordFailure(candidate.id);
      throw new HttpError(401, genericLoginFailure);
    }

    const user = await this.persistence.completeSuccessfulLogin(
      candidate.id,
      new Date(),
    );
    if (!user) {
      throw new HttpError(401, genericLoginFailure);
    }

    const accessToken = jwt.sign(
      { role: user.role },
      this.jwtAccessSecret,
      {
        algorithm: "HS256",
        subject: user.id,
        expiresIn: this.config.jwtAccessExpiresInSeconds,
      },
    );

    return {
      accessToken,
      tokenType: "Bearer",
      expiresIn: this.config.jwtAccessExpiresInSeconds,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        profile: { fullName: user.fullName },
      },
    };
  }

  private async compareWithDummyHash(password: string): Promise<void> {
    await bcrypt.compare(password, await this.dummyPasswordHash);
  }

  private async recordFailure(userId: string): Promise<void> {
    await this.persistence.recordLoginFailure(
      userId,
      new Date(),
      this.config.maximumFailedAttempts,
      this.config.lockoutDurationMinutes,
    );
  }
}
