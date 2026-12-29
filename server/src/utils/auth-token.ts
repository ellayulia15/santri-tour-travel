import { createHash, randomBytes } from "node:crypto";

export function createVerificationToken(): string {
  return randomBytes(32).toString("hex");
}

export function hashAuthToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isVerificationToken(token: string): boolean {
  return /^[0-9a-f]{64}$/.test(token);
}
