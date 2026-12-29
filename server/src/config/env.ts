function optionalString(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value || undefined;
}

function parseInteger(
  name: string,
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = value === undefined ? fallback : Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return parsed;
}

const port = parseInteger("PORT", process.env.PORT, 4000, 1, 65535);
const trustProxyHops = parseInteger(
  "TRUST_PROXY_HOPS",
  process.env.TRUST_PROXY_HOPS,
  0,
  0,
  5,
);
const bcryptSaltRounds = parseInteger(
  "BCRYPT_SALT_ROUNDS",
  process.env.BCRYPT_SALT_ROUNDS,
  12,
  10,
  15,
);
const loginMaxFailedAttempts = parseInteger(
  "LOGIN_MAX_FAILED_ATTEMPTS",
  process.env.LOGIN_MAX_FAILED_ATTEMPTS,
  5,
  1,
  20,
);
const loginLockoutDurationMinutes = parseInteger(
  "LOGIN_LOCKOUT_DURATION_MINUTES",
  process.env.LOGIN_LOCKOUT_DURATION_MINUTES,
  15,
  1,
  1440,
);
const jwtAccessExpiresIn = parseInteger(
  "JWT_ACCESS_EXPIRES_IN",
  process.env.JWT_ACCESS_EXPIRES_IN,
  900,
  60,
  86400,
);
const emailVerificationExpiresInHours = parseInteger(
  "EMAIL_VERIFICATION_EXPIRES_IN_HOURS",
  process.env.EMAIL_VERIFICATION_EXPIRES_IN_HOURS,
  24,
  1,
  168,
);
const passwordResetExpiresInMinutes = parseInteger(
  "PASSWORD_RESET_EXPIRES_IN_MINUTES",
  process.env.PASSWORD_RESET_EXPIRES_IN_MINUTES,
  30,
  1,
  1440,
);

const frontendUrlValue = optionalString("FRONTEND_URL");
let frontendUrl: string | undefined;

if (frontendUrlValue) {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(frontendUrlValue);
  } catch {
    throw new Error("FRONTEND_URL must be a valid HTTP or HTTPS origin");
  }

  if (
    (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") ||
    (process.env.NODE_ENV === "production" &&
      parsedUrl.protocol !== "https:") ||
    parsedUrl.pathname !== "/" ||
    parsedUrl.search ||
    parsedUrl.hash ||
    parsedUrl.username ||
    parsedUrl.password
  ) {
    throw new Error("FRONTEND_URL must be a valid HTTP or HTTPS origin");
  }
  frontendUrl = parsedUrl.origin;
}

function parseOrigin(value: string, name: string): string {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(value);
  } catch {
    throw new Error(`${name} must contain valid HTTP or HTTPS origins`);
  }

  if (
    (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") ||
    (process.env.NODE_ENV === "production" &&
      parsedUrl.protocol !== "https:") ||
    parsedUrl.pathname !== "/" ||
    parsedUrl.search ||
    parsedUrl.hash ||
    parsedUrl.username ||
    parsedUrl.password ||
    parsedUrl.origin !== value
  ) {
    throw new Error(`${name} must contain valid HTTP or HTTPS origins`);
  }
  return parsedUrl.origin;
}

const corsAllowedOriginsValue = optionalString("CORS_ALLOWED_ORIGINS");
const corsAllowedOrigins = [
  ...new Set(
    (corsAllowedOriginsValue ?? frontendUrl ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
      .map((origin) => parseOrigin(origin, "CORS_ALLOWED_ORIGINS")),
  ),
];

const jwtRefreshExpiresInDays = parseInteger(
  "JWT_REFRESH_EXPIRES_IN_DAYS",
  process.env.JWT_REFRESH_EXPIRES_IN_DAYS,
  30,
  1,
  365,
);
const cookieSecureValue = optionalString("COOKIE_SECURE");
let cookieSecure = process.env.NODE_ENV === "production";
if (cookieSecureValue !== undefined) {
  const normalizedSecureValue = cookieSecureValue.toLowerCase();
  if (
    normalizedSecureValue !== "true" &&
    normalizedSecureValue !== "false"
  ) {
    throw new Error("COOKIE_SECURE must be true or false");
  }
  cookieSecure = normalizedSecureValue === "true";
}
if (process.env.NODE_ENV === "production" && !cookieSecure) {
  throw new Error("COOKIE_SECURE must be true in production");
}

const cookieSameSiteInput = (
  optionalString("COOKIE_SAME_SITE") ?? "lax"
).toLowerCase();
let cookieSameSiteValue: "lax" | "strict" | "none";
switch (cookieSameSiteInput) {
  case "lax":
  case "strict":
  case "none":
    cookieSameSiteValue = cookieSameSiteInput;
    break;
  default:
    throw new Error("COOKIE_SAME_SITE must be lax, strict, or none");
}
if (cookieSameSiteValue === "none" && !cookieSecure) {
  throw new Error("COOKIE_SECURE must be true when COOKIE_SAME_SITE is none");
}

const cookieDomain = optionalString("COOKIE_DOMAIN");
if (
  cookieDomain &&
  (!/^(?:\.)?[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$/.test(cookieDomain) ||
    cookieDomain.includes(".."))
) {
  throw new Error("COOKIE_DOMAIN must be a valid cookie domain");
}

const smtpHost = optionalString("SMTP_HOST");
const smtpUser = optionalString("SMTP_USER");
const smtpPass = process.env.SMTP_PASS || undefined;
const smtpFrom = optionalString("SMTP_FROM");
const configuredSmtpFields = [smtpHost, smtpUser, smtpPass, smtpFrom].filter(
  Boolean,
).length;

if (configuredSmtpFields !== 0 && configuredSmtpFields !== 4) {
  throw new Error(
    "SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM must be configured together",
  );
}

const smtpSecureValue = optionalString("SMTP_SECURE");
let smtpSecure = false;
if (smtpSecureValue !== undefined) {
  const normalizedSecureValue = smtpSecureValue.toLowerCase();
  if (
    normalizedSecureValue !== "true" &&
    normalizedSecureValue !== "false"
  ) {
    throw new Error("SMTP_SECURE must be true or false");
  }
  smtpSecure = normalizedSecureValue === "true";
}

const smtpPort = parseInteger(
  "SMTP_PORT",
  optionalString("SMTP_PORT"),
  587,
  1,
  65535,
);
const jwtAccessSecret = process.env.JWT_ACCESS_SECRET || undefined;

if (jwtAccessSecret && Buffer.byteLength(jwtAccessSecret, "utf8") < 32) {
  throw new Error("JWT_ACCESS_SECRET must be at least 32 bytes when configured");
}

const smtp =
  smtpHost && smtpUser && smtpPass && smtpFrom
    ? {
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        user: smtpUser,
        pass: smtpPass,
        from: smtpFrom,
      }
    : undefined;

export const env = {
  port,
  trustProxyHops,
  bcryptSaltRounds,
  loginMaxFailedAttempts,
  loginLockoutDurationMinutes,
  jwtAccessExpiresIn,
  jwtRefreshExpiresInDays,
  emailVerificationExpiresInHours,
  passwordResetExpiresInMinutes,
  frontendUrl,
  corsAllowedOrigins,
  refreshCookie: {
    secure: cookieSecure,
    sameSite: cookieSameSiteValue,
    path: "/api/auth",
    maxAgeMilliseconds: jwtRefreshExpiresInDays * 24 * 60 * 60 * 1000,
    domain: cookieDomain,
  },
  jwtAccessSecret,
  smtp,
};
