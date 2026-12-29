import validator from "validator";
import { isVerificationToken } from "./auth-token.js";

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface PasswordResetRequest {
  token: string;
  password: string;
  confirmPassword: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export type ParseResult<T> =
  | { success: true; value: T }
  | { success: false; errors: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(
  body: Record<string, unknown>,
  allowedKeys: readonly string[],
): boolean {
  return Object.keys(body).every((key) => allowedKeys.includes(key));
}

function isValidEmail(email: string): boolean {
  return (
    email.length <= 255 &&
    validator.isEmail(email, {
      allow_display_name: false,
      allow_utf8_local_part: true,
      require_tld: true,
    })
  );
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function addNewPasswordErrors(
  errors: string[],
  password: string,
  passwordField: string,
  confirmPassword: string,
  confirmPasswordField: string,
): void {
  if ([...password].length < 8) {
    errors.push(`${passwordField} must be at least 8 characters.`);
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    errors.push(`${passwordField} must be at most 72 bytes.`);
  }
  if (password !== confirmPassword) {
    errors.push(`${passwordField} and ${confirmPasswordField} must match.`);
  }
}

export function parseRegisterRequest(body: unknown): ParseResult<RegisterRequest> {
  if (!isRecord(body)) {
    return { success: false, errors: ["Request body must be an object."] };
  }

  const allowedKeys = ["full_name", "email", "password", "confirm_password"];
  const errors: string[] = [];

  if (!hasOnlyKeys(body, allowedKeys)) {
    errors.push("Request contains unsupported fields.");
  }

  const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
  const email =
    typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const password = typeof body.password === "string" ? body.password : "";
  const confirmPassword =
    typeof body.confirm_password === "string" ? body.confirm_password : "";

  if (!fullName) {
    errors.push("full_name is required.");
  } else if (fullName.length > 180) {
    errors.push("full_name must be at most 180 characters.");
  }

  if (!email || !isValidEmail(email)) {
    errors.push("email must be a valid email address.");
  }

  if (!password || [...password].length < 8) {
    errors.push("password must be at least 8 characters.");
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    errors.push("password must be at most 72 bytes.");
  }
  if (password !== confirmPassword) {
    errors.push("password and confirm_password must match.");
  }

  if (errors.length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    value: { fullName, email, password },
  };
}

export function parseEmailRequest(
  body: unknown,
): ParseResult<{ email: string }> {
  if (!isRecord(body)) {
    return { success: false, errors: ["Request body must be an object."] };
  }

  const errors: string[] = [];
  if (!hasOnlyKeys(body, ["email"])) {
    errors.push("Request contains unsupported fields.");
  }

  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  if (!email || !isValidEmail(email)) {
    errors.push("email must be a valid email address.");
  }

  return errors.length > 0
    ? { success: false, errors }
    : { success: true, value: { email } };
}

export function parseLoginRequest(body: unknown): ParseResult<LoginRequest> {
  if (!isRecord(body)) {
    return { success: false, errors: ["Request body must be an object."] };
  }

  const errors: string[] = [];
  if (!hasOnlyKeys(body, ["email", "password"])) {
    errors.push("Request contains unsupported fields.");
  }

  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !isValidEmail(email)) {
    errors.push("email must be a valid email address.");
  }
  if (password.length === 0) {
    errors.push("password is required.");
  }

  return errors.length > 0
    ? { success: false, errors }
    : { success: true, value: { email, password } };
}

export function parseVerifyEmailRequest(
  body: unknown,
): ParseResult<{ token: string }> {
  if (!isRecord(body)) {
    return { success: false, errors: ["Request body must be an object."] };
  }

  const errors: string[] = [];
  if (!hasOnlyKeys(body, ["token"])) {
    errors.push("Request contains unsupported fields.");
  }

  const token = typeof body.token === "string" ? body.token : "";
  if (!isVerificationToken(token)) {
    errors.push("token must be a valid verification token.");
  }

  return errors.length > 0
    ? { success: false, errors }
    : { success: true, value: { token } };
}

export function parsePasswordResetRequest(
  body: unknown,
): ParseResult<PasswordResetRequest> {
  if (!isRecord(body)) {
    return { success: false, errors: ["Request body must be an object."] };
  }

  const errors: string[] = [];
  if (!hasOnlyKeys(body, ["token", "password", "confirm_password"])) {
    errors.push("Request contains unsupported fields.");
  }

  const token = typeof body.token === "string" ? body.token : "";
  const password = typeof body.password === "string" ? body.password : "";
  const confirmPassword =
    typeof body.confirm_password === "string" ? body.confirm_password : "";

  if (!isVerificationToken(token)) {
    errors.push("token must be a valid password reset token.");
  }
  addNewPasswordErrors(
    errors,
    password,
    "password",
    confirmPassword,
    "confirm_password",
  );

  return errors.length > 0
    ? { success: false, errors }
    : { success: true, value: { token, password, confirmPassword } };
}

export function parseChangePasswordRequest(
  body: unknown,
): ParseResult<ChangePasswordRequest> {
  if (!isRecord(body)) {
    return { success: false, errors: ["Request body must be an object."] };
  }

  const errors: string[] = [];
  if (
    !hasOnlyKeys(body, [
      "current_password",
      "new_password",
      "confirm_password",
    ])
  ) {
    errors.push("Request contains unsupported fields.");
  }

  const currentPassword =
    typeof body.current_password === "string" ? body.current_password : "";
  const newPassword =
    typeof body.new_password === "string" ? body.new_password : "";
  const confirmPassword =
    typeof body.confirm_password === "string" ? body.confirm_password : "";

  if (!currentPassword) {
    errors.push("current_password is required.");
  }
  addNewPasswordErrors(
    errors,
    newPassword,
    "new_password",
    confirmPassword,
    "confirm_password",
  );

  return errors.length > 0
    ? { success: false, errors }
    : {
        success: true,
        value: { currentPassword, newPassword, confirmPassword },
      };
}
