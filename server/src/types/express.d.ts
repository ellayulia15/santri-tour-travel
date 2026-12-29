import type { AuthenticatedUserContext } from "./authenticated-user.js";

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUserContext;
    }
  }
}

export {};
