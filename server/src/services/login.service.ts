import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import type {
  LoginPersistence,
  LoginUser,
} from "../repositories/auth.persistence.js";
import { hashAuthToken } from "../utils/auth-token.js";
import { signAccessToken } from "../utils/access-token.js";
import { normalizeEmail } from "../utils/auth-validation.js";
import { HttpError } from "../utils/http-error.js";

const genericLoginFailure = "Invalid email or password.";

export interface LoginServiceConfig {
  jwtAccessSecret: string | undefined;
  jwtAccessExpiresInSeconds: number;
  jwtRefreshExpiresInDays: number;
  maximumFailedAttempts: number;
  lockoutDurationMinutes: number;
  bcryptSaltRounds: number;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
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

    const sessionStartedAt = new Date();
    const refreshToken = randomBytes(32).toString("hex");
    const familyId = randomUUID();
    const user = await this.persistence.completeSuccessfulLogin(
      candidate.id,
      sessionStartedAt,
      {
        tokenHash: hashAuthToken(refreshToken),
        familyId,
        expiresAt: new Date(
          sessionStartedAt.getTime() +
            this.config.jwtRefreshExpiresInDays * 24 * 60 * 60 * 1000,
        ),
      },
      candidate.passwordHash,
    );
    if (!user) {
      throw new HttpError(401, genericLoginFailure);
    }

    const accessToken = signAccessToken(
      user.id,
      user.role,
      this.jwtAccessSecret,
      this.config.jwtAccessExpiresInSeconds,
    );

    return {
      accessToken,
      refreshToken,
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
