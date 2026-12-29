import "dotenv/config";
import { env } from "./config/env.js";
import { createApp } from "./app.js";

const app = createApp();

app.listen(env.port, () => {
  console.log(`Santri Tour & Travel API is running on port ${env.port}`);
});
