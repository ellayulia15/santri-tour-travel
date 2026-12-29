import { randomBytes } from "node:crypto";
import { HttpError } from "../utils/http-error.js";
import type { RefreshTokenPersistence } from "../repositories/auth.persistence.js";
import { hashAuthToken } from "../utils/auth-token.js";
import { signAccessToken } from "../utils/access-token.js";

const genericRefreshFailure = "Authentication required.";
const refreshTokenPattern = /^[0-9a-f]{64}$/;

export interface RefreshTokenServiceConfig {
  jwtAccessSecret: string | undefined;
  jwtAccessExpiresInSeconds: number;
  jwtRefreshExpiresInDays: number;
}

export interface RefreshedSession {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
}

export class RefreshTokenService {
  private readonly jwtAccessSecret: string;

  constructor(
    private readonly persistence: RefreshTokenPersistence,
    private readonly config: RefreshTokenServiceConfig,
  ) {
    if (
      !config.jwtAccessSecret ||
      Buffer.byteLength(config.jwtAccessSecret, "utf8") < 32
    ) {
      throw new Error(
        "JWT_ACCESS_SECRET must be configured with at least 32 bytes before refresh service initialization.",
      );
    }

    this.jwtAccessSecret = config.jwtAccessSecret;
  }

  async refresh(rawToken: string): Promise<RefreshedSession> {
    if (!refreshTokenPattern.test(rawToken)) {
      throw new HttpError(401, genericRefreshFailure);
    }

    const now = new Date();
    const replacementToken = randomBytes(32).toString("hex");
    const user = await this.persistence.rotateRefreshToken(
      hashAuthToken(rawToken),
      {
        tokenHash: hashAuthToken(replacementToken),
        expiresAt: new Date(
          now.getTime() +
            this.config.jwtRefreshExpiresInDays * 24 * 60 * 60 * 1000,
        ),
      },
      now,
    );

    if (!user) {
      throw new HttpError(401, genericRefreshFailure);
    }

    return {
      accessToken: signAccessToken(
        user.id,
        user.role,
        this.jwtAccessSecret,
        this.config.jwtAccessExpiresInSeconds,
      ),
      refreshToken: replacementToken,
      tokenType: "Bearer",
      expiresIn: this.config.jwtAccessExpiresInSeconds,
    };
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken || !refreshTokenPattern.test(rawToken)) {
      return;
    }

    await this.persistence.revokeRefreshTokenFamily(
      hashAuthToken(rawToken),
      new Date(),
    );
  }
}
