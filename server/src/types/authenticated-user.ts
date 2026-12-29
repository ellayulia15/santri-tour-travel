import type { UserRole, UserStatus } from "../models/user-auth.models.js";

export interface AuthenticatedUserContext {
  id: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerifiedAt: Date;
}
