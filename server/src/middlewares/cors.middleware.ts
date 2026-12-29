import cors from "cors";
import { HttpError } from "../utils/http-error.js";

export function createCorsMiddleware(allowedOrigins: readonly string[]) {
  return cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, false);
        return;
      }

      if (!allowedOrigins.includes(origin)) {
        callback(new HttpError(403, "Request origin is not allowed."));
        return;
      }

      callback(null, origin);
    },
    credentials: true,
  });
}
