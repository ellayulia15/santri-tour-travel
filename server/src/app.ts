import express from "express";
import { env } from "./config/env.js";
import { createCorsMiddleware } from "./middlewares/cors.middleware.js";
import { errorHandler } from "./middlewares/error-handler.middleware.js";
import { apiRouter } from "./routes/api.routes.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", env.trustProxyHops);
  app.use(createCorsMiddleware(env.corsAllowedOrigins));
  app.use(express.json({ limit: "16kb" }));
  app.use("/api", apiRouter);
  app.use(errorHandler);

  return app;
}
