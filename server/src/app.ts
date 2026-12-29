import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { errorHandler } from "./middlewares/error-handler.middleware.js";
import { apiRouter } from "./routes/api.routes.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", env.trustProxyHops);
  app.use(
    cors({
      origin: env.frontendUrl ?? false,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "16kb" }));
  app.use("/api", apiRouter);
  app.use(errorHandler);

  return app;
}
