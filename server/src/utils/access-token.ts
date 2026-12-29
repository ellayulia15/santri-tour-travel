import jwt from "jsonwebtoken";
import type { UserRole } from "../models/user-auth.models.js";

export function signAccessToken(
  userId: string,
  role: UserRole,
  secret: string,
  expiresInSeconds: number,
): string {
  return jwt.sign({ role }, secret, {
    algorithm: "HS256",
    subject: userId,
    expiresIn: expiresInSeconds,
  });
}
